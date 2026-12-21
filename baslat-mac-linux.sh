#!/bin/sh
# Caretta LightLab – yerel sunucuyla başlatma
cd "$(dirname "$0")"
echo "Caretta LightLab: http://localhost:8000 (kapatmak için Ctrl+C)"
( sleep 1; (open http://localhost:8000/index.html 2>/dev/null || xdg-open http://localhost:8000/index.html) ) &
python3 -m http.server 8000
