import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function number(value) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(String(value).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

export function normalizeDirection(value, sourceConvention = 'controlled_traffic') {
  const parsed = number(value);
  if (parsed === null) return null;
  if (!['controlled_traffic', 'observation_direction'].includes(sourceConvention)) {
    throw new Error(`Convenzione direzione sorgente non supportata: ${sourceConvention}`);
  }
  const offset = sourceConvention === 'observation_direction' ? 180 : 0;
  return ((Math.round(parsed + offset) % 360) + 360) % 360;
}

export function normalizeSpeedLimit(value) {
  const match = String(value ?? '').match(/\d+/);
  const parsed = match ? Number(match[0]) : null;
  return parsed && parsed <= 300 ? parsed : null;
}

export function normalizeRecords(raw, config) {
  const seen = new Map();
  for (const element of raw.elements || []) {
    const latitude = number(element.lat ?? element.center?.lat);
    const longitude = number(element.lon ?? element.center?.lon);
    if (latitude === null || longitude === null || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) continue;
    const tags = element.tags || {};
    const id = `${config.country.toLowerCase()}-${config.sourceSlug}-${element.type}-${element.id}`;
    const record = {
      id,
      type: 'speed_camera',
      latitude: Number(latitude.toFixed(6)),
      longitude: Number(longitude.toFixed(6)),
      roadName: String(tags.name || tags.ref || tags['addr:street'] || 'Strada non specificata').trim(),
      direction: normalizeDirection(tags.direction, config.sourceDirectionConvention),
      speedLimit: normalizeSpeedLimit(tags.maxspeed),
      country: config.country,
      source: config.source,
      sourceId: `${element.type}/${element.id}`,
      lastUpdated: (element.timestamp || config.dataUpdatedAt).slice(0, 10),
    };
    const locationKey = `${record.latitude.toFixed(5)}:${record.longitude.toFixed(5)}:${record.direction ?? ''}`;
    const previous = seen.get(locationKey);
    if (!previous || record.lastUpdated > previous.lastUpdated) seen.set(locationKey, record);
  }
  return [...seen.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export async function build(configPath) {
  const config = JSON.parse(await readFile(configPath, 'utf8'));
  if (!ISO_DATE.test(config.dataUpdatedAt) || !config.redistributionApproved) throw new Error('Metadati licenza/data incompleti: pubblicazione bloccata');
  if (!['controlled_traffic', 'observation_direction'].includes(config.sourceDirectionConvention)) throw new Error('Convenzione direzione sorgente mancante o non supportata');
  const raw = JSON.parse(await readFile(path.resolve(path.dirname(configPath), config.input), 'utf8'));
  const items = normalizeRecords(raw, config);
  const pkg = {
    schemaVersion: 1,
    id: config.id,
    label: config.label,
    coverage: config.coverage,
    version: config.version,
    lastUpdated: config.dataUpdatedAt,
    source: config.source,
    sourceUrl: config.sourceUrl,
    license: config.license,
    attribution: config.attribution,
    directionConvention: 'controlled_traffic',
    items,
  };
  const body = `${JSON.stringify(pkg, null, 2)}\n`;
  const checksumSha256 = createHash('sha256').update(body).digest('hex');
  const directory = path.resolve('public/data/packages', config.id);
  await mkdir(directory, { recursive: true });
  const filename = `${config.version}.json`;
  await writeFile(path.join(directory, filename), body);
  return {
    id: config.id, label: config.label, coverage: config.coverage, version: config.version,
    lastUpdated: config.dataUpdatedAt, source: config.source, sourceUrl: config.sourceUrl,
    license: config.license, recordCount: items.length, sizeBytes: Buffer.byteLength(body),
    checksumSha256, url: `/data/packages/${config.id}/${filename}`, generatedAt: config.generatedAt,
  };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const configs = process.argv.slice(2);
  if (!configs.length) throw new Error('Uso: node scripts/build-camera-packages.mjs <config.json> [...]');
  const packages = [];
  for (const config of configs) packages.push(await build(path.resolve(config)));
  const generatedAt = packages.map((item) => item.generatedAt).sort().at(-1);
  packages.forEach((item) => delete item.generatedAt);
  const index = { schemaVersion: 1, generatedAt, packages };
  await mkdir('public/data/packages', { recursive: true });
  await writeFile('public/data/packages/index.v1.json', `${JSON.stringify(index, null, 2)}\n`);
  process.stdout.write(`Creati ${packages.length} pacchetti, ${packages.reduce((sum, item) => sum + item.recordCount, 0)} record.\n`);
}
