import { Capacitor, registerPlugin } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

const BackgroundLocation = registerPlugin('BackgroundLocation');
const WATCH_OPTIONS = { enableHighAccuracy: true, maximumAge: 1000, timeout: 12000 };

export class GPSService extends EventTarget {
  constructor() {
    super();
    this.watchId = null;
    this.last = null;
    this.sim = null;
    this.mode = 'disabled';
    this.run = 0;
    this.native = Capacitor.isNativePlatform();
  }

  start() {
    if (this.watchId !== null || this.sim !== null || this.mode === 'requesting-permission') return false;
    const run = ++this.run;
    this.last = null;
    this.setStatus('requesting-permission');
    if (this.native) this.startNative(run);
    else this.startWeb(run);
    return true;
  }

  async configureBackground(cameras, settings) {
    if (!this.native) return;
    await BackgroundLocation.configure({
      cameras: (cameras || []).map(({ id, latitude, longitude, roadName, speedLimit }) => ({
        id, latitude, longitude, roadName, speedLimit,
      })),
      alertDistance: settings?.finalDistance ?? 250,
    });
  }

  async startNative(run) {
    try {
      let permission = await Geolocation.checkPermissions();
      if (!hasLocationPermission(permission)) {
        permission = await Geolocation.requestPermissions({ permissions: ['location'] });
      }
      if (run !== this.run) return;
      if (!hasLocationPermission(permission)) throw { code: 'PERMISSION_DENIED' };

      await BackgroundLocation.start();
      if (run !== this.run) {
        await BackgroundLocation.stop();
        return;
      }
      this.setStatus('searching');
      const watchId = await Geolocation.watchPosition(WATCH_OPTIONS, (position, error) => {
        if (run !== this.run) return;
        if (error) this.handleError(error);
        else if (position) this.handle(position, 'gps');
      });
      if (run !== this.run) await Geolocation.clearWatch({ id: watchId });
      else this.watchId = watchId;
    } catch (error) {
      if (run === this.run) this.handleError(error);
    }
  }

  startWeb(run) {
    if (!navigator.geolocation) {
      this.setStatus('error', { code: 'POSITION_UNAVAILABLE', apiUnavailable: true });
      return;
    }
    this.watchId = navigator.geolocation.watchPosition(
      (position) => run === this.run && this.handle(position, 'gps'),
      (error) => run === this.run && this.handleError(error),
      WATCH_OPTIONS,
    );
    this.setStatus('searching');
  }

  async stop() {
    ++this.run;
    const watchId = this.watchId;
    this.watchId = null;
    if (watchId !== null) {
      if (this.native) await Geolocation.clearWatch({ id: watchId }).catch(() => {});
      else navigator.geolocation?.clearWatch(watchId);
    }
    if (this.native) await BackgroundLocation.stop().catch(() => {});
    if (this.sim !== null) clearInterval(this.sim);
    this.sim = null;
    this.last = null;
    this.setStatus('disabled');
  }

  handleError(error) {
    const watchId = this.watchId;
    this.watchId = null;
    if (watchId !== null) {
      if (this.native) Geolocation.clearWatch({ id: watchId }).catch(() => {});
      else navigator.geolocation?.clearWatch(watchId);
    }
    if (this.native) BackgroundLocation.stop().catch(() => {});
    this.setStatus('error', { code: gpsErrorCode(error), originalError: error });
  }

  startDemo() {
    if (this.watchId !== null || this.sim !== null) return false;
    ++this.run;
    let latitude = 45.696;
    let longitude = 10.221;
    const heading = 35;
    this.last = null;
    this.setStatus('simulation');
    this.sim = setInterval(() => {
      latitude += 0.00045;
      longitude += 0.00032;
      this.handle({ timestamp: Date.now(), coords: { latitude, longitude, accuracy: 8, speed: 20, heading } }, 'simulation');
    }, 2000);
    return true;
  }

  setStatus(status, detail = {}) {
    this.mode = status;
    this.dispatchEvent(new CustomEvent('status', { detail: { status, ...detail } }));
  }

  handle(pos, source) {
    const c = pos.coords;
    const speed = c.speed != null ? Math.max(0, c.speed * 3.6) : this.estimate(c);
    const heading = c.heading ?? this.bearing(this.last, c);
    this.last = { latitude: c.latitude, longitude: c.longitude, time: pos.timestamp };
    if (source === 'gps' && this.mode !== 'active') this.setStatus('active');
    this.dispatchEvent(new CustomEvent('position', { detail: {
      latitude: c.latitude, longitude: c.longitude, accuracy: c.accuracy,
      speed, heading, timestamp: pos.timestamp, source,
    } }));
  }

  estimate(c) {
    if (!this.last) return 0;
    const d = distanceMeters(this.last, { latitude: c.latitude, longitude: c.longitude });
    const h = (Date.now() - this.last.time) / 3600000;
    return h > 0 ? d / 1000 / h : 0;
  }

  bearing(a, b) {
    if (!a || !b) return null;
    return bearingDegrees(a, { latitude: b.latitude, longitude: b.longitude });
  }
}

function gpsErrorCode(error) {
  return ({ 1: 'PERMISSION_DENIED', 2: 'POSITION_UNAVAILABLE', 3: 'TIMEOUT' })[error?.code]
    || (error?.code === 'NOTIFICATION_PERMISSION_DENIED' ? error.code : null)
    || (String(error?.code).includes('DENIED') ? 'PERMISSION_DENIED' : error?.code)
    || 'POSITION_UNAVAILABLE';
}

function hasLocationPermission(permission) {
  return permission.location === 'granted' || permission.coarseLocation === 'granted';
}

export function distanceMeters(a,b){const R=6371000,φ1=a.latitude*Math.PI/180,φ2=b.latitude*Math.PI/180,Δφ=(b.latitude-a.latitude)*Math.PI/180,Δλ=(b.longitude-a.longitude)*Math.PI/180;const x=Math.sin(Δφ/2)**2+Math.cos(φ1)*Math.cos(φ2)*Math.sin(Δλ/2)**2;return 2*R*Math.atan2(Math.sqrt(x),Math.sqrt(1-x))}
export function bearingDegrees(a,b){const φ1=a.latitude*Math.PI/180,φ2=b.latitude*Math.PI/180,λ1=a.longitude*Math.PI/180,λ2=b.longitude*Math.PI/180;const y=Math.sin(λ2-λ1)*Math.cos(φ2),x=Math.cos(φ1)*Math.sin(φ2)-Math.sin(φ1)*Math.cos(φ2)*Math.cos(λ2-λ1);return (Math.atan2(y,x)*180/Math.PI+360)%360}
export function angleDiff(a,b){return Math.abs((((a-b)+540)%360)-180)}
