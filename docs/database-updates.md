# Pacchetti versionati dei controlli

## Flusso applicativo

L'app legge `/data/packages/index.v1.json`. Ogni voce dichiara ID stabile, versione, copertura, numero di record, fonte, licenza, URL, dimensione e SHA-256. Il download viene letto come byte, verificato con Web Crypto, decodificato e validato contro lo schema e la voce dell'indice. Solo dopo tutti i controlli pacchetto e metadati sostituiscono insieme la copia IndexedDB in una transazione. Un errore di rete, JSON, schema o checksum lascia quindi intatta l'ultima copia valida.

Al primo avvio viene scaricato il primo pacchetto dell'indice; successivamente l'utente può scaricare o aggiornare ogni area. Il controllo automatico settimanale aggiorna soltanto pacchetti già installati e solo quando la versione dell'indice cambia. L'indice già verificato resta disponibile offline.

## Schema

Il formato pacchetto `schemaVersion: 1` richiede metadati `id`, `label`, `coverage`, `version`, `lastUpdated`, `source`, `sourceUrl`, `license`, `attribution`, `directionConvention` e `items`. `directionConvention` deve essere `controlled_traffic`: `camera.direction` è il bearing di marcia della corsia/traffico controllato, in gradi da 0 incluso a 360 escluso, misurati in senso orario dal nord. Non è l'orientamento fisico dell'apparecchio né la direzione verso cui osserva. Ogni record richiede ID univoco, tipo, coordinate valide, strada, paese, fonte e data; direzione è `null` oppure 0–359 e limite è `null` oppure un intero 1–300.

## Import riproducibile

La sorgente congelata e il suo file di configurazione vivono in `data-sources/<area>/`. Eseguire:

```bash
npm run data:build
```

`scripts/build-camera-packages.mjs` normalizza coordinate a sei decimali, direzione modulo 360, limite numerico, provenienza e data; elimina duplicati sulla posizione arrotondata e direzione tenendo il record più recente; ordina gli ID; genera il JSON versionato e ricalcola dimensione, conteggio e SHA-256 dell'indice. Ogni configurazione di import deve dichiarare `sourceDirectionConvention`: `controlled_traffic` conserva il bearing della sorgente, mentre `observation_direction` lo ruota di 180° per ottenere la direzione di marcia del traffico osservato. L'orientamento dell'involucro dell'apparecchio non è importabile senza conoscere la sua relazione con la linea di osservazione. `generatedAt` viene dalla configurazione, quindi due esecuzioni sullo stesso snapshot producono gli stessi byte.

Per aggiungere una fonte: conservare uno snapshot autorizzato, aggiungere una configurazione e passarla allo script. La build viene bloccata se `redistributionApproved` non è `true`; quel flag va impostato solo dopo aver archiviato licenza, attribuzione, origine, data della verifica e condizioni di ridistribuzione. Non pubblicare un dump live senza uno snapshot: non sarebbe riproducibile.

## Licenza e provenienza incluse

Il solo pacchetto incluso è un **campione sintetico**, non un censimento di controlli reali. È stato creato per Korsia e dedicato con CC0-1.0: copia, modifica e ridistribuzione sono consentite senza condizioni; l'attribuzione è informativa. La verifica è registrata in `data-sources/it-sample/LICENSE.md` (29 luglio 2026). UI e indice dichiarano esplicitamente la copertura limitata e il conteggio effettivo.

Se in futuro si usa OpenStreetMap/Overpass, prima della pubblicazione bisogna applicare ODbL 1.0, attribuire OpenStreetMap contributors, offrire il database derivato alle condizioni ODbL e verificare nuovamente le linee guida correnti su https://www.openstreetmap.org/copyright. Tale fonte **non** è usata dal pacchetto incluso.
