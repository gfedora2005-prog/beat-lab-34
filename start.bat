@echo off
taskkill /F /IM python.exe >nul 2>&1
start "BeatLab-API" cmd /k "cd /d C:\Users\User\Desktop\ВЕБ ПРИЛОЖЕНИЕ\server && C:\Users\User\AppData\Local\Python\bin\python.exe -u -m uvicorn gemini-code-1798135177413:app --host 127.0.0.1 --port 8765"
start "BeatLab-UI" cmd /k "cd /d C:\Users\User\Desktop\ВЕБ ПРИЛОЖЕНИЕ && C:\Users\User\AppData\Local\Python\bin\python.exe -u -m http.server 5500"
timeout /t 2 >nul
start "" "http://127.0.0.1:5500/index.html"