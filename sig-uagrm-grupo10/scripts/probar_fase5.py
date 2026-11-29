"""Contrasta rumbo y edición con PostGIS/RLS reales en una base desechable."""
import json
from pathlib import Path
import sys

from probar_etl import base_aislada, verificar_originales
from etl.cargar import cargar_plan, plan_completo

ROOT = Path(__file__).resolve().parents[1]


def main():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf8')
    verificar_originales()
    casos = []
    comprobaciones = []
    with base_aislada() as conn:
        cargar_plan(conn, plan_completo())
        origen = list(conn.execute('select st_x(geom),st_y(geom) from punto_interes order by id limit 1').fetchone())
        # Todos los datos sintéticos quedan dentro de esta transacción revertida.
        with conn.transaction(force_rollback=True):
            for codigo, azimut, metros in [('PRUEBA-NORTE', 2, 40), ('PRUEBA-OESTE', 355, 60), ('PRUEBA-SUR', 180, 20), ('PRUEBA-FUERA', 0, 120)]:
                conn.execute('''insert into punto_interes(codigo,nombre,tipo_punto_id,geom,grupo_id)
                    select %s,%s,id,st_project(st_setsrid(st_makepoint(%s,%s),4326)::geography,%s,radians(%s))::geometry,10
                    from tipo_punto where codigo='ENTRADA' ''', (codigo, codigo, *origen, metros, azimut))
            features = [r[0] for r in conn.execute("""select jsonb_build_object('type','Feature','geometry',geojson,'properties',
                (to_jsonb(p)-'geom'-'geojson')||jsonb_build_object('capa','punto_interes')) from v_punto_interes p order by codigo""")]
            for nombre, rumbo, apertura, radio in [('Cruce norte', 359, 30, 80), ('Sur', 180, 30, 80), ('Sin brújula', None, 30, 80), ('Radio cero', None, 30, 0), ('Rumbo negativo', -1, 30, 80), ('Vuelta completa', 0, 360, 80)]:
                resultado = [r[0] for r in conn.execute('select to_jsonb(p) from cercanos_en_direccion(%s,%s,%s,%s,%s) p', (*origen, rumbo, apertura, radio))]
                casos.append({'nombre': nombre, 'posicion': {'lon': origen[0], 'lat': origen[1], 'precision': 5}, 'rumbo': rumbo, 'apertura': apertura, 'radio': radio, 'resultado': resultado})
            fixture = {'origen': 'PostGIS real; fixtures PRUEBA revertidos; nunca public/', 'features': features, 'casos': casos}
        assert conn.execute("select count(*) from punto_interes where codigo like 'PRUEBA-%%'").fetchone()[0] == 0
        comprobaciones.append('Puntos sintéticos revertidos')

        with conn.transaction(force_rollback=True):
            edificio_id, codigo, geom = conn.execute('select id,codigo,st_asewkt(st_pointonsurface(geom)) from edificio where geom is not null order by id limit 1').fetchone()
            ambiente_id = conn.execute('''insert into ambiente(codigo,nombre,tipo_ambiente_id,edificio_id,geom,grupo_id)
                select 'PRUEBA-EDICION','Solo prueba',id,%s,%s::geometry,10 from tipo_ambiente order by id limit 1 returning id''', (edificio_id, geom)).fetchone()[0]
            conn.execute('set local role authenticated')
            actualizado = conn.execute("update unidad set responsable='Responsable de prueba' where codigo='FICCT-SIS' and grupo_id=10 returning actualizado_en").fetchone()[0]
            assert actualizado is not None
            assert conn.execute("update unidad set responsable='No permitido' where grupo_id=9 returning id").fetchall() == []
            comprobaciones += ['Authenticated actualiza unidad propia', 'RLS impide modificar Grupo 9']
            conn.execute('update ambiente set geom=%s::geometry,verificado_en=current_date where id=%s', (geom, ambiente_id))
            comprobaciones.append('Ambiente acepta EWKT y verificado_en')
            # El extremo desplazado desde el borde queda a 15 m del polígono.
            desplazado = conn.execute('''select st_asewkt(st_project(st_closestpoint(geom,st_translate(st_centroid(geom),1,0))::geography,15,pi()/2)::geometry)
                from edificio where id=%s''', (edificio_id,)).fetchone()[0]
            try:
                with conn.transaction():
                    conn.execute('update ambiente set geom=%s::geometry where id=%s', (desplazado, ambiente_id))
            except Exception as error:
                assert getattr(error, 'sqlstate', None) == 'P0001' and '10 m' in str(error), error
                comprobaciones.append('Mover a más de 10 m rechazado con distancia')
            else:
                raise AssertionError('Se aceptó un punto a más de 10 m')
            assert conn.execute('select st_asewkt(geom) from ambiente where id=%s', (ambiente_id,)).fetchone()[0] == geom
            comprobaciones.append('Geometría anterior conservada tras rechazo')
            grupo = conn.execute('select codigo from grupo where id=10').fetchone()[0]
            ruta = f'{grupo}/PRUEBA-EDICION/foto.png'
            conn.execute("insert into storage.objects(bucket_id,name) values('fotos',%s)", (ruta,))
            conn.execute("insert into foto(ambiente_id,ruta,tipo,principal,grupo_id) values(%s,%s,'puerta',true,10)", (ambiente_id, ruta))
            comprobaciones.append('Storage y foto aceptan ruta del dueño/grupo')
            try:
                with conn.transaction():
                    conn.execute("insert into foto(ambiente_id,ruta,tipo,principal,grupo_id) values(%s,%s,'fachada',true,10)", (ambiente_id, f'{grupo}/PRUEBA-EDICION/otra.png'))
            except Exception as error:
                assert getattr(error, 'sqlstate', None) == '23505'
                comprobaciones.append('Segunda foto principal rechazada')
            else:
                raise AssertionError('Se aceptaron dos principales')
            for vista in ['v_ambiente_fuera_de_edificio', 'v_via_desconectada', 'v_entrada_sin_via']:
                conn.execute(f'select id,codigo from {vista} limit 100').fetchall()
            comprobaciones.append('Las tres vistas de calidad son consultables')
            conn.execute('set local role anon')
            try:
                with conn.transaction():
                    conn.execute("update unidad set responsable='Sin sesión' where codigo='FICCT-SIS'")
            except Exception as error:
                assert getattr(error, 'sqlstate', None) == '42501'
                comprobaciones.append('Anon no puede escribir')
            else:
                raise AssertionError('Anon escribió')
        assert conn.execute("select count(*) from ambiente where codigo='PRUEBA-EDICION'").fetchone()[0] == 0
        comprobaciones.append('Edición y fotos de prueba revertidas')
    verificar_originales()
    (ROOT / 'web/tests/fixtures/apuntar-postgis.json').write_text(json.dumps(fixture, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    (ROOT / 'plan/verificacion-sql-fase-5.json').write_text(json.dumps({'casos_direccion': len(casos), 'comprobaciones': comprobaciones, 'cuenta_externa_modificada': False, 'originales_modificados': False}, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    print(f'{len(casos)} casos direccionales SQL y {len(comprobaciones)} comprobaciones correctas. Base aislada eliminada.')


if __name__ == '__main__':
    main()
