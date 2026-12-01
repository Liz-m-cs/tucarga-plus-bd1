@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    echo Creando entorno virtual Python...
    python -m venv .venv
    ".venv\Scripts\python.exe" -m pip install -r requirements.txt
)
echo Iniciando TuCarga+ en http://127.0.0.1:8000 ...
".venv\Scripts\python.exe" run.py
pause
