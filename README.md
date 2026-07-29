# Speed Guard

**Speed Guard** è un MVP di web app/PWA offline-first pensata per guidaciclisti e automobilisti. L'obiettivo è offrire un assistente leggero per velocità, limiti e avvisi preventivi su controlli fissi mappati, senza diventare un navigatore completo.

> Posizionamento del prodotto: **assistente alla guida e al rispetto dei limiti**, non app per eludere controlli.

## Funzionalità incluse nell'MVP

- Dashboard ad alto contrasto con velocità GPS, limite stimato, stato online/offline e prossimo controllo compatibile.
- Modalità guida con UI minimale, caratteri molto grandi, vibrazione e avvisi vocali.
- Pacchetti geografici versionati, verificati con schema e SHA-256, salvati in IndexedDB.
- Funzionamento offline tramite Service Worker e cache degli asset principali.
- Logica base per ridurre falsi avvisi usando distanza, direzione di marcia, bearing e direzione del controllo.
- Schermata **Mappe e download** con copertura, record, fonte, licenza e data di ogni pacchetto.
- Impostazioni per voce, vibrazione, volume e distanze di avviso.
- Configurazione pronta per Capacitor Android.

## Avvio rapido

```bash
npm install
npm run dev
```

Poi aprire l'URL mostrato da Vite. Per GPS reale in browser serve `localhost` o HTTPS. Su smartphone Android il test migliore è tramite APK Capacitor.

> Nota ambiente: in alcuni container o reti aziendali `npm install` può essere bloccato da policy registry. In quel caso installare le dipendenze in un ambiente con accesso a npm o registry mirror autorizzato.


## Deploy sito/PWA su Vercel

Non è obbligatorio creare subito un sito Vercel per l'APK, ma è consigliato per avere una demo HTTPS, una landing page e in futuro una pagina download APK o pacchetti database statici. La configurazione `vercel.json` è già inclusa: Vercel deve eseguire `npm run build` e pubblicare la cartella `dist`. Guida completa in `docs/deploy-vercel.md`.

## Pronto per develop e smartphone

La UI è ottimizzata per smartphone web/PWA e APK con safe-area, pulsanti grandi, tab scrollabili e modalità landscape compatta. Checklist completa in `docs/development-ready.md`.

## Build web

```bash
npm run build
npm run preview
```

## Build Android/APK con Capacitor

```bash
npm run build
npx cap sync android
npm run apk:debug
```

L'APK debug viene generato normalmente in:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

La cartella `android/` contiene ed è versionata come progetto Capacitor nativo: non eseguire di nuovo `cap add`, ma sincronizzarla dopo ogni build web.

## Come funziona il database autovelox/controlli

Nel MVP i dati sono dimostrativi e vivono in:

```text
public/data/packages/index.v1.json
```

Ogni elemento contiene almeno:

- `id`: identificativo stabile;
- `type`: tipo controllo, es. `speed_camera`;
- `latitude` / `longitude`: coordinate;
- `roadName`: strada o area;
- `direction`: direzione prevista in gradi;
- `speedLimit`: limite associato;
- `country`: paese;
- `source`: origine del pacchetto;
- `lastUpdated`: data aggiornamento record.

All'avvio `src/js/database.js` carica l’indice versionato e il pacchetto selezionato, lo salva in IndexedDB e lo riusa anche offline. La schermata **Mappe e download** permette di forzare il ricaricamento del pacchetto geografico verificato.

## Aggiornamenti database e mappe: flusso previsto

### MVP attuale

1. L'app prova a caricare il pacchetto locale installato.
2. Se IndexedDB contiene già una versione, usa quella per garantire continuità offline.
3. Una volta a settimana, se il dispositivo è online, l'app prova un controllo automatico e aggiorna IndexedDB.
4. Se l'utente preme **Aggiorna ora**, l'app forza l'aggiornamento manuale dei pacchetti installati.
5. Se il download/lettura fallisce, resta valida l'ultima copia locale funzionante.

### Evoluzione produzione

Per dati reali si consiglia un sistema a pacchetti statici versionati:

```text
/data/packages/index.json
/data/packages/it/speed-cameras-v2026-07-01.json
/data/packages/fr/speed-cameras-v2026-07-01.json
/data/packages/ch/speed-cameras-v2026-07-01.json
```

`index.json` dovrebbe contenere metadati scaricabili senza inviare posizione utente:

```json
{
  "version": "2026-07-01",
  "packages": [
    {
      "id": "it",
      "label": "Italia",
      "url": "/data/packages/it/speed-cameras-v2026-07-01.json",
      "sizeBytes": 2500000,
      "lastUpdated": "2026-07-01",
      "checksum": "sha256-demo"
    }
  ]
}
```

Flusso consigliato:

1. una volta a settimana, se online, scaricare solo `index.json`;
2. confrontare `version`, `lastUpdated` e `checksum` con i metadati locali;
3. proporre o avviare download del pacchetto selezionato dall'utente;
4. validare JSON e checksum prima di sovrascrivere IndexedDB;
5. salvare il nuovo pacchetto in una transazione;
6. mantenere sempre l'ultima versione valida se il download fallisce;
7. non inviare mai coordinate, account o telemetria obbligatoria.

## Come funziona la logica avvisi

Quando arriva una posizione GPS:

1. l'app calcola velocità e heading;
2. confronta i controlli nel raggio massimo configurato;
3. scarta quelli dietro l'utente o con direzione incompatibile;
4. seleziona il controllo più vicino compatibile;
5. genera avvisi progressivi a distanza configurabile;
6. genera un avviso separato se la velocità supera il limite noto con tolleranza.

Questa logica è volutamente semplice per l'MVP. La versione finale dovrebbe aggiungere map matching offline su dati OpenStreetMap per distinguere meglio strade parallele, rampe e carreggiate opposte.

## Struttura progetto

```text
src/
  css/styles.css
  js/app.js
  js/gps.js
  js/alerts.js
  js/database.js
  js/settings.js
  js/speech.js
  js/vibration.js
  js/offline.js
public/
  data/packages/index.v1.json
  assets/icon.svg
  manifest.json
  service-worker.js
capacitor.config.json
android/
docs/
```

## Privacy

Speed Guard elabora la posizione localmente sul dispositivo. Non richiede account e non invia la posizione a server esterni. Internet serve solo per aggiornamenti app o pacchetti dati statici.

## Installare APK su Android

1. Generare l'APK con `npm run apk:debug` o una release firmata da Android Studio.
2. Copiare il file `.apk` sul telefono, oppure caricarlo in `public/downloads/speed-guard.apk` per farlo scaricare direttamente dal sito.
3. Su Android aprire il file e autorizzare l'installazione da origini sconosciute per il browser/file manager usato.
4. Installare l'app, aprirla e concedere il permesso posizione.
5. Nell'APK Capacitor la modalità guida avvia un Foreground Service Android, visibile tramite notifica persistente, per mantenere la richiesta GPS a schermo spento.

## Visionare mappe, controlli e segnalazioni

La schermata **Mappe e download** ora mostra una sola vista mappa: OpenStreetMap quando online e la mappa locale scaricata quando offline. Il download delle aree resta nella lista Stati/aree sotto, così non ci sono riquadri duplicati.

La schermata **Segnalazioni locali** permette di salvare promemoria personali per lavori, controlli fissi, possibili code, pericoli e note. Di default i dati restano solo sul dispositivo; opzionalmente puoi collegare un Google Sheet tramite una API Vercel server-side, senza mostrare l'URL del foglio nel codice frontend e senza creare una rete live di pattuglie o controlli mobili. Guida in `docs/google-sheet-reports.md`.

## Traffico e code offline: cosa è legale e realistico

Una vera analisi traffico live non può funzionare completamente offline senza dati aggiornati esterni. Per restare gratuita, privacy-first e legale al 100%, l'MVP supporta solo promemoria locali e in futuro potrà usare dati ufficiali/open data scaricabili, statistiche storiche anonime o rilevamento locale di rallentamento basato sul GPS del dispositivo. Non verranno inviate posizioni utente né create segnalazioni live di pattuglie o controlli mobili.

## Risparmio batteria

La modalità guida include un risparmio batteria UI: quando non ci sono eventi entro la distanza configurata, l'interfaccia viene oscurata; torna luminosa quando un evento entra nel raggio, di default 2 km. Una PWA non può spegnere fisicamente lo schermo o cambiare la luminosità di sistema: per farlo davvero su Android serve un plugin Capacitor/native Foreground Service.

## Limiti noti dell'MVP

- Gli avvisi vocali/UI dipendono dal runtime WebView: il Foreground Service mantiene il GPS a schermo spento, ma Android può sospendere il JavaScript.
- Il pacchetto incluso è un campione sintetico CC0 a copertura limitata, non un censimento di postazioni reali.
- La logica anti falsi avvisi non sostituisce il map matching.
- La build APK richiede ambiente Android completo e dipendenze npm installabili.
