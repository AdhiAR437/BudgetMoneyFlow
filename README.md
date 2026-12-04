# MoneyFlow — local personal finance manager

A single-user INR ledger, adapted from the original MoneyFlow dashboard. FastAPI serves a dependency-free HTML/CSS/JavaScript frontend; SQLite stores transactions and monthly budgets. No login, no cloud, no telemetry, no external assets. The server binds to 127.0.0.1 only. No Node.js or Docker needed.

## Windows setup

1. Install Python 3.10 or later (and Git if cloning).
2. Double-click `Setup MoneyFlow.bat` once (internet needed for dependency installation).
3. Double-click `Start MoneyFlow.bat` to start the server and open your browser. Keep its terminal open while using it. Close it or press Ctrl+C to stop.

Alternatively, from Command Prompt in this folder:

```bat
py -3 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe launcher.py
```

Open http://127.0.0.1:8000/ if the browser does not open automatically.

## Features

- Monthly income, recurring and other expenses, family support, investments, lending and repayments.
- Cash movement dashboard, allocation donut, category bars, six-month trend, budget targets vs actual.
- Transaction editing/deletion and monthly filter; investment contributions and withdrawals by type; outstanding loans grouped by borrower.
- JSON backup/restore and Excel-compatible CSV; light/dark mode.
- Data saved in `data/moneyflow.db`, with rupees stored as integer paise. SQLite transactions and revision checks protect against partial writes and conflicting tabs.

## Data and privacy

The database is created automatically on first use. There is no login: other programs or users with access to the PC may access your data. Keep your Windows account secure, consider BitLocker/device encryption, and do not expose the port on the LAN or internet. Database files and backups are NOT encrypted by this application. Export backups to a private, preferably encrypted folder outside the repo; stop the server before manually copying the SQLite file. The `.gitignore` excludes local data, common backup files and the virtual environment. Never commit actual financial records. No live market data or bank integrations. Net investment contributions are not investment returns or market values. Enter the selected month's opening bank balance on Overview to estimate your balance before the first recorded Salary date. Before salary is recorded, the estimate uses transactions through today. Opening balances are included in JSON backups. Recurring expenses are tagged manually rather than generated automatically. Net worth, individual investment maturity dates, loan due dates, financial goals and full annual reporting are not yet implemented. This version uses the existing frontend rather than React/Tailwind to reduce setup complexity.

## Tests

After installing requirements, install `httpx` for tests: `.venv\Scripts\python.exe -m pip install httpx`, then run `.venv\Scripts\python.exe -m unittest discover -s tests -v`.
