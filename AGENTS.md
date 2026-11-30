# Espacio compartido SIG UAGRM

El repositorio compartido es esta raíz, con remoto `origin` en `https://github.com/bmateo637coder/SigDirecciones.git` y rama `main`. El proyecto vigente está en `sig-uagrm-grupo10/`; seguir sus instrucciones y documentación. La web se publica en el proyecto Cloudflare Pages existente `sig-uagrm-grupo10`; no crear otro proyecto ni cambiar de proveedor.

El usuario pidió conservar `uagrm-mapa/` y los cuatro archivos `uagrm-deploy*.tar.gz` como respaldos. No eliminar archivos de esta carpeta sin preguntarle. No modificar originales en `sig-uagrm-grupo10/docs/` ni `sig-uagrm-grupo10/datos/`. No inventar coordenadas de oficinas.

`.env`, credenciales y bases locales de pruebas no se publican. La raíz tiene su propio `.gitignore`. Los historiales Git anteriores permanecen dentro de las dos carpetas locales; GitHub contiene sus archivos normales, no submódulos. Hacer los commits y la sincronización del repositorio compartido desde esta raíz para no confundir los repositorios locales anteriores.

MapDir ya está instalado y contiene la base compartida; nunca repetir migraciones o seed sobre él. Las pruebas positivas con oficinas ficticias deben usar fixtures o una transacción revertida, sin dejar puntos en producción. La lectura pública y los filtros no requieren iniciar sesión; las escrituras requieren la cuenta del equipo.
