@echo off
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 (
    python -m venv .venv
) else (
    py -3 -m venv .venv
)
if errorlevel 1 goto fail
.venv\Scripts\python.exe -m pip install -r requirements.txt
if errorlevel 1 goto fail
echo Setup complete. Double-click Start MoneyFlow.bat.
pause
exit /b 0
:fail
echo Setup failed. Install Python 3.10 or newer and check your internet connection.
pause
exit /b 1
