@echo off
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 o versione successiva non è installato. Scaricalo da https://nodejs.org
  pause
  exit /b 1
)
where ffmpeg >nul 2>nul
if errorlevel 1 (
  echo ffmpeg non è installato. Installalo con: winget install Gyan.FFmpeg
  echo Chiudi questa finestra e apri di nuovo avvia.bat.
  pause
  exit /b 1
)

where yt-dlp >nul 2>nul
if errorlevel 1 echo Facoltativo: per creare sticker dai link, installa yt-dlp con: winget install yt-dlp.yt-dlp

node -e "process.exit(+process.versions.node.split('.')[0]<20?1:0)"
if errorlevel 1 (
  echo È richiesto Node.js 20 o una versione successiva. Scaricalo da https://nodejs.org
  pause
  exit /b 1
)

if defined BOT_NO_UPDATE_CHECK goto skipupdate
if not exist ".git" goto skipupdate
where git >nul 2>nul
if errorlevel 1 goto skipupdate
echo Controllo degli aggiornamenti...
git fetch -q origin <nul >nul 2>nul
if errorlevel 1 (
  echo Impossibile controllare gli aggiornamenti.
  goto skipupdate
)
set "BEHIND="
for /f %%n in ('git rev-list --count HEAD..@{u} 2^>nul') do set "BEHIND=%%n"
if not defined BEHIND goto skipupdate
if "%BEHIND%"=="0" (
  echo Il bot è aggiornato.
  goto skipupdate
)
echo.
echo È disponibile un aggiornamento del bot (%BEHIND% modifiche):
git --no-pager log --format="  - %%s" -n 10 HEAD..@{u} <nul
set "TRIES=0"
:askupdate
set /a TRIES+=1
if %TRIES% GTR 5 (
  echo Aggiornamento annullato.
  goto skipupdate
)
set "ANSWER="
set /p "ANSWER=Vuoi aggiornare adesso? Scrivi sì o no e premi Invio: "
if not defined ANSWER goto askupdate
if /i "%ANSWER:~0,1%"=="n" (
  echo Aggiornamento annullato. Lo chiederò di nuovo al prossimo avvio.
  goto skipupdate
)
if /i not "%ANSWER:~0,1%"=="y" (
  if /i not "%ANSWER:~0,1%"=="s" (
  echo Scrivi sì o no.
  goto askupdate
  )
)
for /f %%h in ('git rev-parse HEAD') do set "OLDHEAD=%%h"
(
  git pull --ff-only -q
  if errorlevel 1 (
    echo Impossibile aggiornare. Se hai modificato i file del bot, salva una copia e eliminali, oppure scarica di nuovo il bot.
    goto skipupdate
  )
  git diff --quiet %OLDHEAD% HEAD -- package.json package-lock.json || call npm install --omit=dev --no-audit --no-fund
  echo Bot aggiornato.
  set "BOT_NO_UPDATE_CHECK=1"
  call "%~f0"
  exit /b
)
:skipupdate

node -e "const d=Object.keys(require('./package.json').dependencies||{});process.exit(d.some(x=>!require('fs').existsSync('node_modules/'+x+'/package.json'))?1:0)"
if errorlevel 1 (
  echo Installazione delle dipendenze...
  call npm install --omit=dev --no-audit --no-fund
  if errorlevel 1 (
    echo Impossibile installare le dipendenze. Controlla la connessione Internet.
    pause
    exit /b 1
  )
)

:loop
node index.js
echo Il bot si è chiuso. Riavvio tra 5 s. Chiudi la finestra per uscire.
timeout /t 5 /nobreak >nul
goto loop
