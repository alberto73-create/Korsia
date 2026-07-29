import test from 'node:test';
import assert from 'node:assert/strict';
import { findRelevantCamera } from '../src/js/alerts.js';

const settings = {
  maxCameraRadius: 2_000,
  frontAngle: 45,
  directionTolerance: 20,
  maxDirectionAccuracy: 30,
  minDirectionSpeed: 5,
};

const camera = (overrides = {}) => ({
  id: 'camera',
  latitude: 0.01,
  longitude: 0,
  direction: 0,
  ...overrides,
});

const position = (overrides = {}) => ({
  latitude: 0,
  longitude: 0,
  heading: 0,
  accuracy: 5,
  speed: 50,
  ...overrides,
});

test('seleziona un controllo davanti nella direzione del traffico controllato', () => {
  const result = findRelevantCamera(position(), [camera()], settings);
  assert.equal(result?.id, 'camera');
  assert.ok(result.frontAngle < 0.01);
  assert.equal(result.directionDelta, 0);
});

test('esclude un controllo quando il veicolo si sta allontanando', () => {
  assert.equal(findRelevantCamera(position({ heading: 180 }), [camera({ direction: 180 })], settings), null);
});

test('esclude la corsia opposta anche quando il controllo si trova davanti', () => {
  assert.equal(findRelevantCamera(position(), [camera({ direction: 180 })], settings), null);
});

test('confronta circolarmente gli angoli attraverso zero gradi', () => {
  const result = findRelevantCamera(position({ heading: 1 }), [camera({ direction: 359 })], settings);
  assert.equal(result?.directionDelta, 2);
});

test('non applica filtri direzionali quando heading è assente', () => {
  const result = findRelevantCamera(position({ heading: null }), [camera({ direction: 180 })], settings);
  assert.equal(result?.id, 'camera');
  assert.equal(result.frontAngle, null);
  assert.equal(result.directionDelta, null);
});

test('non applica filtri direzionali con accuratezza o velocità insufficienti', () => {
  assert.equal(findRelevantCamera(position({ heading: 180, accuracy: 100 }), [camera()], settings)?.id, 'camera');
  assert.equal(findRelevantCamera(position({ heading: 180, speed: 2 }), [camera()], settings)?.id, 'camera');
});

test('accetta coordinate con latitudine o longitudine pari a zero', () => {
  assert.equal(findRelevantCamera(position({ latitude: 0 }), [camera()], settings)?.id, 'camera');
  const onEquator = camera({ latitude: 0, longitude: 0.01, direction: 90 });
  assert.equal(findRelevantCamera(position({ longitude: 0, heading: 90 }), [onEquator], settings)?.id, 'camera');
});

