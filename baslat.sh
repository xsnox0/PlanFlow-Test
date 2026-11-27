#!/bin/sh
cd "$(dirname "$0")/test-sunucu" && (sleep 2; xdg-open http://localhost:8080 2>/dev/null || open http://localhost:8080) & node test-sunucu.js
