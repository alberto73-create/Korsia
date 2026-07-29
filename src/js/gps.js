export class GPSService extends EventTarget {
  constructor() {
    super();
    this.watchId = null;
    this.last = null;
    this.sim = null;
    this.mode = 'disabled';
  }

  start() {
    if (this.watchId !== null || this.sim !== null) return false;

    if (!navigator.geolocation) {
      this.setStatus('error', { code: 'POSITION_UNAVAILABLE', apiUnavailable: true });
      return false;
    }

    this.last = null;
    this.setStatus('requesting-permission');
    this.watchId = navigator.geolocation.watchPosition(
      (position) => this.handle(position, 'gps'),
      (error) => this.handleError(error),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 12000 },
    );
    this.setStatus('searching');
    return true;
  }

  stop() {
    if (this.watchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(this.watchId);
    if (this.sim !== null) clearInterval(this.sim);
    this.watchId = null;
    this.sim = null;
    this.last = null;
    this.setStatus('disabled');
  }

  handleError(error) {
    if (this.watchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(this.watchId);
    this.watchId = null;
    this.setStatus('error', { code: gpsErrorCode(error), originalError: error });
  }

  startDemo() {
    if (this.watchId !== null || this.sim !== null) return false;

    let latitude = 45.696;
    let longitude = 10.221;
    const heading = 35;
    this.last = null;
    this.setStatus('simulation');
    this.sim = setInterval(() => {
      latitude += 0.00045;
      longitude += 0.00032;
      this.handle({
        timestamp: Date.now(),
        coords: { latitude, longitude, accuracy: 8, speed: 20, heading },
      }, 'simulation');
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
    this.dispatchEvent(new CustomEvent('position', {
      detail: {
        latitude: c.latitude,
        longitude: c.longitude,
        accuracy: c.accuracy,
        speed,
        heading,
        timestamp: pos.timestamp,
        source,
      },
    }));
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
    || error?.code
    || 'POSITION_UNAVAILABLE';
}

export function distanceMeters(a,b){const R=6371000,φ1=a.latitude*Math.PI/180,φ2=b.latitude*Math.PI/180,Δφ=(b.latitude-a.latitude)*Math.PI/180,Δλ=(b.longitude-a.longitude)*Math.PI/180;const x=Math.sin(Δφ/2)**2+Math.cos(φ1)*Math.cos(φ2)*Math.sin(Δλ/2)**2;return 2*R*Math.atan2(Math.sqrt(x),Math.sqrt(1-x))}
export function bearingDegrees(a,b){const φ1=a.latitude*Math.PI/180,φ2=b.latitude*Math.PI/180,λ1=a.longitude*Math.PI/180,λ2=b.longitude*Math.PI/180;const y=Math.sin(λ2-λ1)*Math.cos(φ2),x=Math.cos(φ1)*Math.sin(φ2)-Math.sin(φ1)*Math.cos(φ2)*Math.cos(λ2-λ1);return (Math.atan2(y,x)*180/Math.PI+360)%360}
export function angleDiff(a,b){return Math.abs((((a-b)+540)%360)-180)}
