# Guida build e APK Android

## 1. Installare dipendenze

```bash
npm install
```

Servono anche Android Studio, Android SDK, JDK compatibile e Gradle 8.11.1 installato nel sistema. Il wrapper Gradle non è versionato perché il relativo JAR è binario.

## 2. Avviare la web app

```bash
npm run dev
```

Aprire l'indirizzo mostrato da Vite. Il GPS reale richiede HTTPS o `localhost`; su telefono conviene usare build APK o tunnel HTTPS.

## 3. Testare GPS e avvisi

1. Aprire la Dashboard.
2. Premere **Avvia modalità guida**.
3. Concedere permesso posizione.
4. Se il browser non espone il GPS, `gps.js` usa un percorso demo vicino al controllo `SS 42`.
5. Verificare distanza prossimo controllo, voce e vibrazione.

## 4. Sincronizzare il progetto Android Capacitor

```bash
npm run build
npx cap sync android
```

La cartella `android/` è già generata e versionata. `cap sync` copia gli asset web e aggiorna i plugin; aprirla con Android Studio per configurare la firma.

## 5. Generare APK debug

```bash
npm run apk:debug
```

APK atteso: `android/app/build/outputs/apk/debug/app-debug.apk`.

## 5.1 Installare APK su Android

1. Trasferire l'APK sul telefono via USB, cloud o download dal sito. Per abilitarlo dal sito, copiare l'APK in `public/downloads/speed-guard.apk` e redeployare.
2. Toccare il file `.apk`.
3. Se Android lo richiede, abilitare **Installa app sconosciute** per il browser o file manager usato.
4. Completare l'installazione.
5. Aprire Speed Guard e concedere i permessi di posizione e notifica. Su Android 12+ è accettata anche la posizione approssimativa, con precisione inferiore.
6. Per test a schermo spento usare la build Capacitor e verificare la notifica persistente **Speed Guard è attivo**.

## 5.2 Posizione e ciclo di vita

- **Browser/PWA in primo piano:** usa esclusivamente `navigator.geolocation`; quando la pagina viene sospesa gli aggiornamenti non sono garantiti.
- **APK in primo piano:** usa `@capacitor/geolocation`, dopo `checkPermissions()` e `requestPermissions()`, e inoltra i campioni allo stesso evento `position` usato dalla UI.
- **APK a schermo spento o WebView sospesa:** il Foreground Service nativo continua a richiedere posizioni e resta visibile con una notifica. Il JavaScript può essere sospeso, quindi UI, voce e avvisi implementati nella WebView non sono garantiti finché essa non riprende.
- **App rimossa dalle attività recenti:** il servizio è `START_STICKY` e `stopWithTask=false`, quindi Android può mantenerlo o ricrearlo. Il sistema, il riavvio, **Forza arresto**, la revoca dei permessi o i criteri energetici del produttore possono comunque terminarlo.
- **Arresto esplicito:** il pulsante dell'app chiama `stop()`, cancella anche l'ID asincrono di Capacitor e ferma il servizio; l'azione **Interrompi** nella notifica rimuove gli aggiornamenti e termina il servizio.

Il manifest richiede posizione precisa/coarse per Android 6+, `FOREGROUND_SERVICE` per Android 9+, `POST_NOTIFICATIONS` per Android 13+ e `FOREGROUND_SERVICE_LOCATION` per Android 14+. Su Android 13+ il bridge richiede esplicitamente anche il consenso alle notifiche prima di avviare il servizio, così la notifica di tracciamento resta visibile. Il servizio viene avviato solo dall'app visibile dopo il consenso alla posizione; non viene richiesto `ACCESS_BACKGROUND_LOCATION`, non necessario per una sessione di guida avviata in primo piano tramite location foreground service.

## 6. Aggiornare database demo

Il database demo è in `public/data/cameras-it-demo.json`. Per modificarlo, aggiornare i record e incrementare `lastUpdated`. Ogni record deve avere `id`, coordinate, `roadName`, `direction`, `speedLimit`, `country`, `source` e `lastUpdated`. Poi eseguire:

```bash
npm run build
npx cap sync android
```

Nell'app, la schermata **Mappe e download** permette di ricaricare il pacchetto demo in IndexedDB. Il flusso produzione previsto è descritto in `docs/database-updates.md`: manifest pacchetti, download area, validazione checksum, salvataggio atomico e mantenimento dell'ultima copia valida in caso di errore.

## 7. Evoluzioni successive

- Ottimizzazioni batteria basate su velocità e stato fermo/in movimento.
- Pacchetti dati reali verificati e processo di aggiornamento firmato.
- Map matching offline per ridurre ulteriormente falsi avvisi.
- Test su strada e revisione legale/UX per presentazione come assistente sicurezza.
