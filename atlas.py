"""Coverage and map data for the dashboard's fixed airport sample."""
import csv
import json
from pathlib import Path

DATA = Path(__file__).resolve().parent / 'data'
AIRPORTS = json.loads((DATA / 'atlas_airports.json').read_text(encoding='utf-8'))
NAMES = {a['name'] for a in AIRPORTS}


def atlas_data(db):
    monthly = {name: {} for name in NAMES}
    for name, year, month, value, precision, url in db.execute(
        'SELECT airport,year,start,passengers,precision,url FROM observation WHERE start=end ORDER BY start'
    ):
        if name in NAMES:
            monthly[name].setdefault(year, {})[month] = dict(value=value, precision=precision, url=url)
    full_years = sorted(set.intersection(*(
        {year for year, values in series.items() if len(values) == 12}
        for series in monthly.values()
    )))
    with (DATA / 'departures.csv').open(encoding='utf-8') as stream:
        flights = list(csv.DictReader(stream, delimiter=';'))
    return dict(airports=AIRPORTS, years=full_years, flights=flights,
                monthly={name: {year: values[year] for year in full_years}
                         for name, values in monthly.items()})
