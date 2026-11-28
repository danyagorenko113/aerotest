import csv, io, json, sqlite3, sys, tempfile, threading
from pathlib import Path
from urllib.request import urlopen
from urllib.error import HTTPError
sys.path.insert(0, str(Path(__file__).resolve().parent))
import app
with tempfile.TemporaryDirectory() as folder:
    database=Path(folder)/'test.sqlite'
    source=app.ROOT/'data'/'rosaviatsiya_2020.csv'
    app.load_database(source,database,2020)
    app.load_database(source,database,2020)
    with sqlite3.connect(database) as db:
        assert db.execute('select count(*) from traffic').fetchone()==(1260,)
        assert db.execute('pragma integrity_check').fetchone()==('ok',)
    app.DashboardHandler.database=database
    server=app.ThreadingHTTPServer(('127.0.0.1',0),app.DashboardHandler)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    def request(path):
        return urlopen(f'http://127.0.0.1:{server.server_port}'+path)
    def report(query=''):
        return json.load(request('/api/report'+query))
    assert request('/').status==200
    assert json.load(request('/api/years'))=={'years':[2020]}
    default=report()
    assert default['total']==116058457 and default['peak']=={'month':8,'passengers':15667050}
    assert len(default['ranking'])==105
    assert sum(row['passengers'] for row in default['ranking'])==default['total']
    aid=default['ranking'][0]['id']
    sher=report(f'?airport={aid}')
    assert sher['total']==19566402 and sher['series'][0]['passengers']==3366567
    assert report('?start=4&end=4')['total']==1305374
    assert report('?start=4&end=4')['change'] is None
    for query in ['?start=8&end=4','?year=2019','?airport=9999','?start=notnum']:
        try:
            report(query)
        except HTTPError as e:
            assert e.code==400 and json.load(e)['error']
        else:
            raise AssertionError(query)
    with request(f'/api/export?airport={aid}') as f:
        assert 'attachment' in f.headers['Content-Disposition']
        result=list(csv.reader(io.StringIO(f.read().decode('utf-8-sig')),delimiter=';'))
        assert len(result)==2 and result[1][-1]=='19566402'
    bad=Path(folder)/'bad.csv'
    bad.write_text(source.read_text().replace('152805','1',1))
    try:
        app.load_database(bad,database,2020)
    except ValueError:
        assert report()['total']==116058457
    else:
        raise AssertionError('bad sum not rejected')
    app.load_database(source,database,2021)
    assert json.load(request('/api/years'))=={'years':[2021,2020]}
    assert report('?year=2021')['total']==116058457
    server.shutdown()
print('Все проверки HTTP, SQLite, фильтров, экспорта и импорта пройдены.')
