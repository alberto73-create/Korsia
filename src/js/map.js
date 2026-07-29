import { distanceMeters } from './gps.js';

const LEAFLET_VERSION = '1.9.4';
const LEAFLET_JS = `https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/leaflet.js`;
const LEAFLET_CSS = `https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/leaflet.css`;

let leafletPromise;

function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;

  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = LEAFLET_CSS;
  stylesheet.crossOrigin = '';
  document.head.append(stylesheet);

  leafletPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = LEAFLET_JS;
    script.crossOrigin = '';
    script.onload = () => resolve(window.L);
    script.onerror = () => {
      leafletPromise = undefined;
      reject(new Error('Leaflet non disponibile'));
    };
    document.head.append(script);
  });
  return leafletPromise;
}

const host = document.createElement('div');
host.className = 'map-module';
host.innerHTML = `
  <div class="map-online-panel">
    <div class="leaflet-map" aria-label="Mappa OpenStreetMap con posizione e controlli"></div>
    <button class="secondary map-recenter" type="button">Riposiziona sulla posizione corrente</button>
    <p class="warn map-load-error" hidden></p>
    <p class="muted">Cartografia © OpenStreetMap contributors. In modalità online le tile vengono richieste ai server OpenStreetMap.</p>
  </div>
  <div class="map-offline-panel" role="region" aria-label="Elenco schematico dei controlli offline">
    <h3>Elenco schematico</h3>
    <p class="warn">Non è una mappa stradale. Nessun pacchetto cartografico locale PMTiles/MBTiles è ancora disponibile.</p>
    <div class="camera-list map-camera-list"></div>
  </div>`;

const mapElement = host.querySelector('.leaflet-map');
const onlinePanel = host.querySelector('.map-online-panel');
const offlinePanel = host.querySelector('.map-offline-panel');
const cameraList = host.querySelector('.map-camera-list');
const recenterButton = host.querySelector('.map-recenter');
const mapLoadError = host.querySelector('.map-load-error');

let map;
let tileLayer;
let positionMarker;
let cameras = [];
let position = null;
let cameraMarkers = new Map();
let online = true;
let loadFailed = false;

function escapeHtml(value) {
  const element = document.createElement('span');
  element.textContent = String(value ?? '—');
  return element.innerHTML;
}

function direction(camera) {
  return camera.direction == null ? 'non disponibile' : `${Math.round(camera.direction)}°`;
}

function distance(camera) {
  if (!position) return 'non disponibile';
  const metres = distanceMeters(position, camera);
  return metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(1)} km`;
}

function popup(camera) {
  return `<b>${escapeHtml(camera.roadName || 'Strada non disponibile')}</b><br>
    Limite: ${escapeHtml(camera.speedLimit)} km/h<br>
    Direzione: ${escapeHtml(direction(camera))}<br>
    Distanza: ${escapeHtml(distance(camera))}`;
}

function renderOfflineList() {
  cameraList.innerHTML = cameras.length ? cameras.map((camera) => `
    <div>
      <b>${escapeHtml(camera.roadName || 'Strada non disponibile')}</b>
      <span class="muted">limite ${escapeHtml(camera.speedLimit)} km/h · direzione ${escapeHtml(direction(camera))} · distanza ${escapeHtml(distance(camera))}</span>
    </div>`).join('') : '<p class="muted">Nessun controllo nel pacchetto locale.</p>';
}

function updateCameraMarkers() {
  if (!map) return;
  const ids = new Set(cameras.map((camera) => camera.id));
  cameraMarkers.forEach((marker, id) => {
    if (!ids.has(id)) {
      marker.remove();
      cameraMarkers.delete(id);
    }
  });

  cameras.forEach((camera) => {
    let marker = cameraMarkers.get(camera.id);
    if (!marker) {
      marker = window.L.marker([camera.latitude, camera.longitude], {
        icon: window.L.divIcon({
          className: 'camera-map-icon',
          html: `<span>${escapeHtml(camera.speedLimit)}</span>`,
          iconSize: [38, 38],
          iconAnchor: [19, 19],
        }),
      }).addTo(map);
      cameraMarkers.set(camera.id, marker);
    } else {
      marker.setLatLng([camera.latitude, camera.longitude]);
    }
    marker.bindPopup(popup(camera));
  });
}

function updatePositionMarker() {
  recenterButton.disabled = !position;
  renderOfflineList();
  if (!map || !position) return;

  if (!positionMarker) {
    positionMarker = window.L.circleMarker([position.latitude, position.longitude], {
      radius: 9,
      color: '#fff',
      weight: 3,
      fillColor: '#1677ff',
      fillOpacity: 1,
    }).addTo(map).bindPopup('Posizione corrente');
  } else {
    positionMarker.setLatLng([position.latitude, position.longitude]);
  }
  updateCameraMarkers();
}

async function ensureMap() {
  if (map || !online || loadFailed) return;
  try {
    mapLoadError.hidden = true;
    const L = await loadLeaflet();
    if (!online || map) return;
    map = L.map(mapElement, { zoomControl: true });
    tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    if (position) map.setView([position.latitude, position.longitude], 14);
    else if (cameras.length) map.fitBounds(cameras.map((camera) => [camera.latitude, camera.longitude]), { padding: [30, 30] });
    else map.setView([42.5, 12.5], 5);
    updateCameraMarkers();
    updatePositionMarker();
    setTimeout(() => map.invalidateSize(), 0);
  } catch (error) {
    loadFailed = true;
    mapLoadError.textContent = 'La libreria mappa non è disponibile. Controlla la connessione e riprova.';
    mapLoadError.hidden = false;
  }
}

recenterButton.addEventListener('click', () => {
  if (map && position) map.setView([position.latitude, position.longitude], Math.max(map.getZoom(), 15));
});

export function detachMap() {
  host.remove();
}

export function mountMap(slot, data) {
  if (!slot) return;
  slot.append(host);
  updateMap(data);
  if (map && online) setTimeout(() => map.invalidateSize(), 0);
}

export function updateMap(data) {
  const returnedOnline = !online && data.online;
  cameras = data.cameras || [];
  position = data.pos || null;
  online = data.online;
  if (returnedOnline) loadFailed = false;
  onlinePanel.hidden = !online;
  offlinePanel.hidden = online;
  renderOfflineList();

  if (online) ensureMap();
  updateCameraMarkers();
  updatePositionMarker();
}
