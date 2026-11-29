"""Extrae referencias cartográficas publicadas por UAGRM; no estima coordenadas."""
import concurrent.futures, json, re, urllib.request, html, pathlib, datetime
ROOT=pathlib.Path(__file__).resolve().parents[1]
records=json.loads((ROOT/'dist/directorio.json').read_text(encoding='utf8'))
def fetch(url):
    try:
        req=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'})
        text=urllib.request.urlopen(req,timeout=25).read().decode('utf8',errors='replace')
        embeds=[html.unescape(x) for x in re.findall(r'<iframe[^>]+src=["\x27]([^"\x27]+)',text,re.I)]
        coords=[]
        for embed in embeds:
            m=re.search(r'!2d(-?\d+(?:\.\d+)?)!3d(-?\d+(?:\.\d+)?)',embed)
            if m: coords.append({'coordinates':[float(m[1]),float(m[2])],'embed':embed})
            else:
                m=re.search(r'[?&](?:q|ll)=(-?\d+\.\d+),\s*(-?\d+\.\d+)',embed)
                if m: coords.append({'coordinates':[float(m[2]),float(m[1])],'embed':embed})
        return {'url':url,'maps':coords,'status':'ok'}
    except Exception as e:return {'url':url,'maps':[],'status':str(e)}
urls=list(dict.fromkeys([r['Web'] for r in records if r.get('Web')]+['https://www.uagrm.edu.bo/facultades/'+f.lower() for f in sorted(set(r['Facultad'] for r in records))]))
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
    results=list(ex.map(fetch,urls))
(ROOT/'research').mkdir(exist_ok=True)
(ROOT/'research/official_maps.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps({'pages':len(results),'with_maps':sum(bool(x['maps']) for x in results),'errors':sum(x['status']!='ok' for x in results)}))
for x in results:
    print(x['url'],[(m['coordinates']) for m in x['maps']],x['status'][:75])
