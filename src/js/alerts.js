import { distanceMeters, bearingDegrees, angleDiff } from './gps.js';
import { speak } from './speech.js';
import { vibrate, cameraPattern } from './vibration.js';

const DEFAULT_MAX_DIRECTION_ACCURACY = 30;
const DEFAULT_MIN_DIRECTION_SPEED = 5;

function validCoordinates(position) {
  return Number.isFinite(position?.latitude)
    && position.latitude >= -90
    && position.latitude <= 90
    && Number.isFinite(position?.longitude)
    && position.longitude >= -180
    && position.longitude <= 180;
}

function hasReliableDirection(position, settings) {
  const maxAccuracy = settings.maxDirectionAccuracy ?? DEFAULT_MAX_DIRECTION_ACCURACY;
  const minSpeed = settings.minDirectionSpeed ?? DEFAULT_MIN_DIRECTION_SPEED;
  return Number.isFinite(position.heading)
    && Number.isFinite(position.accuracy)
    && position.accuracy <= maxAccuracy
    && Number.isFinite(position.speed)
    && position.speed >= minSpeed;
}

export function findRelevantCamera(pos, cameras, settings) {
  if (!validCoordinates(pos) || !cameras?.length) return null;

  const useDirection = hasReliableDirection(pos, settings);
  return cameras
    .map((camera) => {
      const distance = distanceMeters(pos, camera);
      const bearing = bearingDegrees(pos, camera);
      return {
        ...camera,
        distance,
        bearing,
        // frontAngle confronta il moto con la posizione del controllo.
        frontAngle: useDirection ? angleDiff(pos.heading, bearing) : null,
        // directionDelta confronta il moto con la direzione del traffico controllato.
        directionDelta: useDirection && camera.direction != null
          ? angleDiff(pos.heading, camera.direction)
          : null,
      };
    })
    .filter((camera) => camera.distance <= settings.maxCameraRadius)
    .filter((camera) => !useDirection || camera.frontAngle <= settings.frontAngle)
    .filter((camera) => !useDirection || camera.directionDelta == null || camera.directionDelta <= settings.directionTolerance)
    .sort((a, b) => a.distance - b.distance)[0] || null;
}

export class AlertEngine {
  constructor(settings) { this.settings = settings; this.sent = new Set(); this.overspeed = false; }
  reset() { this.sent.clear(); this.overspeed = false; }
  process(pos, camera) {
    if (!camera) return;
    const checks = [
      ['first', this.settings.firstDistance, 'Controllo velocità tra un chilometro.'],
      ['second', this.settings.secondDistance, 'Controllo velocità tra cinquecento metri.'],
      ['final', this.settings.finalDistance, 'Controllo velocità vicino. Rallenta in sicurezza.'],
    ];
    for (const [level, threshold, text] of checks) {
      const key = `${camera.id}-${level}`;
      if (camera.distance <= threshold && !this.sent.has(key)) { this.sent.add(key); this.emit(text, level); }
    }
    const limit = camera.speedLimit;
    if (limit && pos.speed > limit + this.settings.overspeedTolerance && !this.overspeed) {
      this.overspeed = true;
      this.emit(`Attenzione, limite superato. Rallenta, limite ${limit}.`, 'overspeed');
    }
    if (limit && pos.speed <= limit) this.overspeed = false;
  }
  emit(text, level) {
    if (this.settings.alertMode === 'off') return;
    if (this.settings.voice && this.settings.alertMode !== 'vibration') speak(text, this.settings);
    if (this.settings.vibration && this.settings.alertMode !== 'voice') vibrate(level === 'overspeed' ? [100, 80, 100] : cameraPattern(level));
  }
}

export function formatDistance(m) {
  return m == null ? '—' : m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(m)} m`;
}
