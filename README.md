# botstickers con audio

Bot per WhatsApp che crea sticker. Funziona su Termux e Windows.

<details>
<summary><b>Questo bot è sicuro? (tocca per leggere)</b></summary>

Sì, non è un virus. Tutto ciò che è incluso è testo e codice sorgente,
quindi puoi aprirlo e leggere cosa fa.

#### Cosa fa

- Si collega al tuo WhatsApp come dispositivo collegato, proprio come
  WhatsApp Web.
- Risponde solo quando qualcuno invia un comando (#adesivo, #adesivo+audio, #aimmagine,
  #avideo, #ritaglia, #nomeadesivo o comandi del proprietario). Non invia mai
  messaggi in autonomia né pubblica stati.
- I comandi del proprietario (#gruppi, #privato, #listagruppi, #consenti e
  #rimuovi) funzionano solo con il tuo numero personale. Se li invia un'altra
  persona, il bot non risponde.
- Converte foto e video ricevuti in sticker e cancella solo i file temporanei.

#### Cosa non fa

- Non invia i tuoi dati, le tue foto o i tuoi messaggi ad altri server.
- Non legge i tuoi contatti né i file del telefono.
- Non richiede password o dati di pagamento.

#### A cosa si collega

- Durante l'installazione, scarica ciò che serve da Termux (pkg) e npm,
  fonti ufficiali dei pacchetti.
- All'avvio verifica su GitHub la versione aggiornata di WhatsApp Web.
  Poi comunica solo con WhatsApp.
- All'avvio verifica su GitHub una nuova versione del bot. Scarica
  l'aggiornamento solo se lo accetti.
- Se qualcuno usa `#adesivo <link>`, il bot scarica il video dal sito
  (TikTok, Facebook o X) usando yt-dlp.

#### Dove restano i tuoi dati

La tua sessione WhatsApp è salvata nella cartella `baileys_auth_info` dentro
la cartella del bot e non viene mai caricata da nessuna parte.

Per cancellarla su Android, ferma il bot e inserisci questo in Termux:

```bash
rm -rf ~/botstickers/baileys_auth_info
```

La cartella si trova nell'archivio privato di Termux, quindi non è visibile
nel gestore file e non può essere eliminata da lì. Se disinstalli Termux,
viene eliminata anche quella.

Su Windows, chiudi il bot ed elimina la cartella `baileys_auth_info`
all'interno della cartella del bot.

Puoi anche terminare la sessione da WhatsApp in Dispositivi collegati.

Il tuo numero da proprietario è salvato in `config/owners.json`; le scelte
effettuate con #gruppi, #privato e #consenti sono salvate in
`config/settings.json`. Entrambi i file restano sul telefono o PC.

#### Cose da considerare

- WhatsApp non permette ufficialmente i bot negli account normali, quindi
  esiste un piccolo rischio che il numero venga bloccato. Se sei preoccupato,
  usa un numero diverso da quello principale.
- È meglio usare il bot solo per te o per un piccolo gruppo. Meno persone
  inviano comandi, minore è il rischio. Con `#privato off`, il bot smette di
  rispondere nelle chat private e con `#consenti` puoi limitarlo ai gruppi scelti.
- Inserisci correttamente il tuo numero da proprietario. Chi possiede quel
  numero può usare il bot senza limiti e gestirne i comandi.
- Pubblicare il numero del bot è rischioso. Se molte persone lo contattano,
  il bot invia molti messaggi consecutivi e WhatsApp potrebbe considerarli
  spam e bloccare il numero. Le segnalazioni aumentano la probabilità di blocco.
  Se lo pubblichi, usa un numero separato che sei disposto a perdere.
- Scarica il bot solo dal suo creatore. Se qualcuno ti dà una copia modificata,
  non puoi sapere se è identica.
- Non condividere mai la cartella `baileys_auth_info`: qualcuno potrebbe usarla
  per accedere al tuo account WhatsApp.

</details>

## Comandi

| Comando | Cosa fa |
| --- | --- |
| `#adesivo` | Converte una foto o un video in sticker |
| `#adesivo "ciao"` | Sticker con il testo "ciao" in basso |
| `#adesivo <link>` | Sticker da un link (TikTok, Facebook o X), ritagliato e centrato |
| `#adesivo <link> full` | Uguale, ma mantiene tutto il video centrato (senza ritaglio) |
| `#adesivo+audio` | Sticker da un video con audio |
| `#adesivo+audio <link>` | Sticker con audio da un link |
| `#aimmagine` | Converte uno sticker in immagine |
| `#avideo` | Converte uno sticker animato in video |
| `#ritaglia` | Ritaglia un video in 1:1 |
| `#nomeadesivo` | Imposta a ㅤ il nome e l'autore dello sticker |

Invia il comando insieme alla foto o al video, oppure rispondi a un messaggio.

### Comandi del proprietario

Il proprietario è il tuo numero personale. Al primo avvio il bot lo richiede
dopo che scegli come collegarlo e lo salva in `config/owners.json`. Solo quel
numero può usare questi comandi. Se li invia un'altra persona, il bot non risponde.

Il bot funziona sempre per il proprietario, anche se è disattivato nei gruppi
o nelle chat private.

| Comando | Cosa fa |
| --- | --- |
| `#gruppi attiva` / `#gruppi disattiva` | Attiva o disattiva il bot nei gruppi |
| `#privato attiva` / `#privato disattiva` | Attiva o disattiva il bot nelle chat private |
| `#listagruppi` | Mostra i gruppi in cui è presente il bot |
| `#consenti <numero>` | Limita il bot ai gruppi selezionati |
| `#rimuovi <numero>` | Rimuove un gruppo dall'elenco consentito |

Il numero usato con `#consenti` e `#rimuovi` è quello mostrato da
`#listagruppi`. Puoi anche inviare `#consenti` o `#rimuovi` dentro il gruppo,
senza numero. Se non è consentito nessun gruppo, il bot funziona in ogni gruppo.

### Sticker dai link

Invia `#adesivo` o `#adesivo+audio` seguito da un link video, per esempio
`#adesivo https://vm.tiktok.com/...`. Il bot scarica il video, elimina i bordi neri
e lo ritaglia in quadrato. Se aggiungi `full`, non ritaglia il video e lo
mantiene completo. Con `#adesivo+audio`, lo sticker include l'audio del video.

Accetta solo link di TikTok, Facebook e X (Twitter). Con qualsiasi altro sito
risponde che il sito non è consentito.

Il video può avere dimensioni fino a 50 MB e una durata di 2 minuti.
Lo sticker usa i primi 12 secondi.

**Link:** `#adesivo <link>` richiede [yt-dlp](https://github.com/yt-dlp/yt-dlp).
È facoltativo: senza, tutto il resto funziona normalmente.

- Termux: `pkg install -y yt-dlp`
- Windows: `winget install yt-dlp.yt-dlp`
- Linux: installa il pacchetto `yt-dlp` oppure inserisci l'eseguibile in
  `bin/yt-dlp` (puoi anche impostare la variabile `YTDLP_PATH`).

## Prestazioni

<details>
<summary><b>Velocità del bot (tocca per leggere)</b></summary>

Il bot crea gli sticker sullo stesso telefono o PC dove è installato,
quindi la velocità dipende da quel dispositivo. Su un telefono poco potente,
gli sticker richiedono più tempo che su uno potente o su PC.

Le foto sono veloci su quasi tutti i dispositivi. I video richiedono più tempo
perché il bot li converte più volte, riducendo la qualità finché lo sticker
non rientra nel limite di dimensione di WhatsApp. `#adesivo+audio` impiega un po' di
tempo in più perché estrae anche l'audio. Con un link scarica prima il video,
quindi conta anche la velocità della connessione.

Il bot converte fino a 3 video alla volta. Gli altri lavori aspettano il turno.
Se sono in attesa più di 30 lavori, reagisce con 🕐 e salta quello sticker.
I video del proprietario non entrano nella coda: passano per primi quando si
libera uno spazio e non ricevono mai 🕐.

Su Termux puoi cambiare il numero di video convertiti contemporaneamente
all'avvio del bot. Su un telefono potente puoi portarlo a 5:

```bash
cd ~/botstickers && FFMPEG_MAX_CONCURRENT=5 bash avvia.sh
```

Se il tuo telefono è poco potente e Termux si chiude durante la creazione
degli sticker, imposta 1 con `FFMPEG_MAX_CONCURRENT=1`.

Per migliorare le prestazioni:

- Disattiva il risparmio energetico per Termux. Se è attivo, Android può
  rallentare o chiudere il bot.

</details>

# IL NUMERO DEVE INCLUDERE IL PREFISSO INTERNAZIONALE E NON DEVE CONTENERE SPAZI. ESEMPIO:
+502 1234 5678 : (contiene spazi)
+50212345678 : (formato corretto)

## Termux

### Installazione

Installa Termux da [F-Droid](https://f-droid.org/packages/com.termux/),
[GitHub](https://github.com/termux/termux-app/releases) o dal
[Play Store](https://play.google.com/store/apps/details?id=com.termux),
poi inserisci:

```bash
pkg update -y && pkg upgrade -y && pkg install -y git && git clone https://github.com/gimmywashere/StickerAudioWhatsapp ~/botstickers && cd ~/botstickers && bash avvia.sh  
```

La prima volta installa tutto il necessario e chiede come collegare il bot:
`1` con codice oppure `2` con QR.

### Ferma il bot

Premi `CTRL` + `C` (il tasto `CTRL` si trova nella riga superiore della tastiera).
Se appare "Riavvio tra 5 s", premi di nuovo `CTRL` + `C` prima che riparta.

Per chiudere completamente Termux, inserisci `exit` oppure tocca "Esci"
nella notifica di Termux.

### Avvia di nuovo il bot

```bash
cd ~/botstickers && bash avvia.sh
```

Non devi collegarlo di nuovo: la sessione resta salvata in
`baileys_auth_info`.

### Aggiorna il bot

Quando è disponibile una nuova versione, ferma il bot e inserisci:

```bash
cd ~/botstickers && git pull && npm install --omit=dev --no-audit --no-fund && bash avvia.sh
```

Non perdi la sessione né le impostazioni: `baileys_auth_info`,
`config/owners.json` e `config/settings.json` non vengono modificati
dall'aggiornamento.

### Problemi di connessione o nuovo collegamento

Se il bot non riesce a connettersi, si disconnette ripetutamente oppure hai
chiuso la sessione in WhatsApp, elimina la sessione e collegalo di nuovo:

```bash
rm -rf ~/botstickers/baileys_auth_info && cd ~/botstickers && bash avvia.sh
```

### Rimuovi completamente il bot

1. Ferma il bot.
2. Chiudi la sessione in WhatsApp (i passaggi sono sotto).
3. Elimina la cartella del bot:

   ```bash
   rm -rf ~/botstickers
   ```

4. Facoltativo: se non usi Node.js o ffmpeg per altro, rimuovili:

   ```bash
   pkg uninstall -y nodejs-lts ffmpeg
   ```

## Windows

### Installazione

1. Installa [Node.js](https://nodejs.org) (versione 20 o successiva).
2. Installa ffmpeg. In PowerShell o CMD:

   ```
   winget install Gyan.FFmpeg
   ```

3. Scarica il bot tramite Code > Download ZIP ed estrailo.
4. Apri `avvia.bat`. La prima volta installa le dipendenze e chiede
   come collegare il bot, come su Termux.

### Ferma il bot

Chiudi la finestra di `avvia.bat`. Puoi anche premere `Ctrl` + `C` e,
quando viene chiesto "Terminare il processo batch?", inserisci `S` e premi Invio.

### Avvia di nuovo il bot

Apri di nuovo `avvia.bat`. Non devi collegarlo di nuovo.

### Aggiorna il bot

Ferma il bot, scarica di nuovo lo ZIP ed estrailo. Copia la cartella
`baileys_auth_info` e i file `config/owners.json` e `config/settings.json`
dalla vecchia cartella nella nuova, poi apri `avvia.bat`. Se
`config/settings.json` non esiste, non hai mai usato i comandi del proprietario.

### Problemi di connessione o nuovo collegamento

Se il bot non riesce a connettersi, si disconnette ripetutamente oppure hai
chiuso la sessione in WhatsApp, fermalo, elimina la cartella
`baileys_auth_info` e apri di nuovo `avvia.bat`.

### Rimuovi completamente il bot

1. Ferma il bot.
2. Chiudi la sessione in WhatsApp (i passaggi sono sotto).
3. Elimina la cartella in cui hai estratto il bot.
4. Facoltativo: se non usi Node.js o ffmpeg per altro,
   disinstalla Node.js da Impostazioni > App e disinstalla ffmpeg con:

   ```
   winget uninstall Gyan.FFmpeg
   ```

## Chiudi la sessione del dispositivo collegato

Questo disconnette il bot dal tuo WhatsApp. Usalo se non vuoi più usare il
bot, se pensi che qualcun altro abbia la tua sessione oppure se vuoi collegare
un altro numero.

1. Apri WhatsApp sul telefono.
2. Su Android tocca i tre puntini (⋮) in alto a destra. Su iPhone
   vai su Impostazioni.
3. Apri Dispositivi collegati.
4. Tocca il dispositivo del bot e poi Esci.

Dopo questa operazione il bot non può connettersi. Se lo avvii, mostrerà
"Sessione chiusa da WhatsApp". Per usarlo di nuovo, segui i passaggi
"Problemi di connessione o nuovo collegamento" per Termux o Windows.

Se cambi telefono o ricolleghi il bot, rimuovi anche il vecchio dispositivo
da Dispositivi collegati.
