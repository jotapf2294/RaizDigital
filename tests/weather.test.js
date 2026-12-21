import test from 'node:test';
import assert from 'node:assert/strict';
import { weatherAdvice } from '../js/weather.js';

test('aconselha a reavaliar regas quando há chuva relevante', () => {
  const advice = weatherAdvice({ precipitationMm: 5, precipitationProbability: 80, maxTemperatureC: 20 });
  assert.equal(advice.kind, 'rain');
});

test('destaca calor forte sem chuva', () => {
  const advice = weatherAdvice({ precipitationMm: 0, precipitationProbability: 0, maxTemperatureC: 33 });
  assert.equal(advice.kind, 'heat');
});

test('assume previsão incompleta quando faltam valores', () => {
  const advice = weatherAdvice({ precipitationMm: 0 });
  assert.equal(advice.kind, 'neutral');
  assert.match(advice.title, /incompleta/i);
});
