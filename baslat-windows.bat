@echo off
chcp 65001 >nul
echo Caretta LightLab baslatiliyor... Tarayicida http://localhost:8000 acilacak.
echo Kapatmak icin bu pencereyi kapatin.
cd /d "%~dp0"
start "" http://localhost:8000/index.html
python -m http.server 8000 || py -m http.server 8000
pause
