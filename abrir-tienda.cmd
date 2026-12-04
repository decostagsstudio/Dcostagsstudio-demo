@echo off
setlocal
cd /d "%~dp0"

where node.exe >nul 2>nul
if errorlevel 1 (
  echo No se encontro Node.js en este equipo.
  echo Instala Node.js o abre el proyecto desde una terminal con Node disponible.
  pause
  exit /b 1
)

echo Iniciando la tienda DeCosta...
echo La pagina se abrira automaticamente en el navegador.
echo Mantener esta ventana abierta mientras se revisa la tienda.
echo Panel de administracion: http://127.0.0.1:4173/admin/index.html
echo Para cerrar el servidor, pulsar Ctrl+C.
echo.

if /i "%DCOSTA_SKIP_OPEN%"=="1" goto serve
start "" /b powershell.exe -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Milliseconds 1200; Start-Process 'http://127.0.0.1:4173/index.html'"

:serve
node.exe scripts\dev-static-server.mjs . 4173

echo.
echo El servidor local se ha cerrado.
pause
