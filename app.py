"""MoneyFlow: localhost-only finance ledger backed by SQLite."""
import json
import os
import re
import sqlite3
from contextlib import closing
from datetime import date
from decimal import Decimal, InvalidOperation
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

ROOT = Path(__file__).resolve().parent
DB = Path(os.environ.get('MONEYFLOW_DB', str(ROOT / 'data' / 'moneyflow.db')))
TYPES = {'income', 'recurring', 'other', 'family', 'invest', 'withdraw', 'lend', 'repay'}
PLAN_KEYS = TYPES - {'withdraw', 'repay'}
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=['localhost', '127.0.0.1'])


def connect():
    DB.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(DB, timeout=10)
    con.row_factory = sqlite3.Row
    con.executescript('''
    CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY, date TEXT NOT NULL, type TEXT NOT NULL,
        category TEXT NOT NULL, amount_paise INTEGER NOT NULL CHECK(amount_paise>0),
        person TEXT NOT NULL, note TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS budgets (
        month TEXT NOT NULL, type TEXT NOT NULL, amount_paise INTEGER NOT NULL CHECK(amount_paise>=0),
        PRIMARY KEY(month,type));
    CREATE TABLE IF NOT EXISTS metadata (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS opening_balances (month TEXT PRIMARY KEY, amount_paise INTEGER NOT NULL);
    INSERT OR IGNORE INTO metadata VALUES (1,0);
    ''')
    return con


def paise(value, positive=False, *, minimum=0):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError('Amount must be numeric')
    try:
        n = Decimal(str(value)) * 100
        if not n.is_finite() or n != n.to_integral_value() or n > 10**13 or n < (1 if positive else minimum):
            raise ValueError('Invalid amount; use up to two decimal places')
        return int(n)
    except InvalidOperation as exc:
        raise ValueError('Invalid amount') from exc


def string(v, limit, required=False):
    if not isinstance(v, str) or len(v) > limit or (required and not v.strip()):
        raise ValueError('Invalid text field')
    return v


def validate(payload):
    if not isinstance(payload, dict):
        raise ValueError('Invalid backup')
    rows, plans = payload.get('transactions'), payload.get('plans')
    if not isinstance(rows, list) or not isinstance(plans, dict) or len(rows) > 100000:
        raise ValueError('Invalid ledger structure')
    out, budget, seen = [], [], set()
    for t in rows:
        if not isinstance(t, dict):
            raise ValueError('Invalid transaction')
        ident = string(t.get('id'), 150, True)
        if ident in seen:
            raise ValueError('Duplicate transaction ID')
        seen.add(ident)
        day = string(t.get('date'), 10, True)
        if date.fromisoformat(day).isoformat() != day:
            raise ValueError('Invalid date')
        typ = string(t.get('type'), 20, True)
        if typ not in TYPES:
            raise ValueError('Unknown transaction type')
        category = string(t.get('category'), 100, True)
        person = string(t.get('person'), 100, typ in {'lend', 'repay'})
        note = string(t.get('note'), 250)
        out.append((ident, day, typ, category, paise(t.get('amount'), True), person, note))
    for month, values in plans.items():
        if not re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])', month) or not isinstance(values, dict):
            raise ValueError('Invalid budget month')
        for typ, amount in values.items():
            if typ not in PLAN_KEYS:
                raise ValueError('Unknown budget category')
            if amount is not None:
                budget.append((month, typ, paise(amount)))
    balances = payload.get('openingBalances', {})
    if not isinstance(balances, dict):
        raise ValueError('Invalid opening balances')
    opening_balances = []
    for month, amount in balances.items():
        if not re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])', month):
            raise ValueError('Invalid opening balance month')
        opening_balances.append((month, paise(amount, minimum=-(10**13))))
    return out, budget, opening_balances


@app.middleware('http')
async def private_requests(request: Request, call_next):
    if request.client and request.client.host not in {'127.0.0.1', '::1', 'testclient'}:
        return JSONResponse({'detail': 'Local access only'}, status_code=403)
    if request.method not in {'GET', 'HEAD'}:
        # No login, but reject cross-origin browser writes and simple form posts.
        origin = request.headers.get('origin')
        if (origin and origin != str(request.base_url).rstrip('/')) or request.headers.get('x-moneyflow-local') != '1':
            return JSONResponse({'detail': 'Local application requests only'}, status_code=403)
    response = await call_next(request)
    response.headers['Cache-Control'] = 'no-store'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['X-Frame-Options'] = 'DENY'
    response.headers['Referrer-Policy'] = 'no-referrer'
    response.headers['Content-Security-Policy'] = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    return response


@app.get('/')
def index():
    return FileResponse(ROOT / 'static' / 'index.html')


@app.get('/app.js')
def javascript():
    return FileResponse(ROOT / 'static' / 'app.js', media_type='application/javascript')


@app.get('/api/state')
def read_state():
    with closing(connect()) as con:
        con.execute('BEGIN')
        rev = con.execute('SELECT revision FROM metadata WHERE id=1').fetchone()[0]
        rows = [dict(r) for r in con.execute('SELECT id,date,type,category,amount_paise,person,note FROM transactions ORDER BY date,id')]
        for row in rows:
            row['amount'] = row.pop('amount_paise') / 100
        plans = {}
        for month, typ, amount in con.execute('SELECT month,type,amount_paise FROM budgets'):
            plans.setdefault(month, {})[typ] = amount / 100
        balances = {month: amount / 100 for month, amount in con.execute('SELECT month,amount_paise FROM opening_balances')}
        return {'transactions': rows, 'plans': plans, 'openingBalances': balances, 'revision': rev}


@app.put('/api/state')
async def write_state(request: Request):
    raw = await request.body()
    if len(raw) > 30_000_000:
        raise HTTPException(413, 'Ledger too large')
    try:
        payload = json.loads(raw)
        rows, budget, opening_balances = validate(payload)
        revision = payload.get('revision')
        if type(revision) is not int or revision < 0:
            raise ValueError('Missing revision')
    except (ValueError, TypeError, OverflowError) as exc:
        raise HTTPException(422, str(exc)) from exc
    with closing(connect()) as con, con:
        con.execute('BEGIN IMMEDIATE')
        current = con.execute('SELECT revision FROM metadata WHERE id=1').fetchone()[0]
        if current != revision:
            raise HTTPException(409, 'Another tab changed your ledger. Reload before editing again.')
        con.execute('DELETE FROM transactions')
        con.executemany('INSERT INTO transactions VALUES (?,?,?,?,?,?,?)', rows)
        con.execute('DELETE FROM budgets')
        con.executemany('INSERT INTO budgets VALUES (?,?,?)', budget)
        if 'openingBalances' in payload:
            con.execute('DELETE FROM opening_balances')
            con.executemany('INSERT INTO opening_balances VALUES (?,?)', opening_balances)
        con.execute('UPDATE metadata SET revision=revision+1 WHERE id=1')
    return {'revision': revision + 1}


if __name__ == '__main__':
    import uvicorn
    uvicorn.run(app, host='127.0.0.1', port=8000)
