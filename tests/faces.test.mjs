import test from 'node:test';
import assert from 'node:assert/strict';
import { MATCH, bestPerson, cropRect, decodeEmb, dist, encodeEmb, membersOf, nearScore, tidyPairs } from '../src/core/faceMath.mjs';

/* a made-up "person": one base fingerprint, and small wobbles of it (like the same face in different photos) */
const rnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const unit = (r) => { const v = Float32Array.from({ length: 128 }, () => r() - 0.5); const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)); return v.map((x) => x / n); };
const wobble = (base, r, amt) => { const v = Float32Array.from(base, (x) => x + (r() - 0.5) * amt); return v; };

test('fingerprints survive being packed to base64', () => {
  const v = unit(rnd(7));
  const back = decodeEmb(encodeEmb(v));
  assert.equal(encodeEmb(v).length, 172);
  assert.ok(dist(v, back) < 0.02, `drift ${dist(v, back)}`);
});

test('the same person is close, different people are far', () => {
  const r = rnd(42);
  const a = unit(r); const b = unit(r);
  assert.ok(dist(a, wobble(a, r, 0.12)) < MATCH);
  assert.ok(dist(a, b) > 0.9);
});

test('faces are sorted into the right people, and never mixed', () => {
  const r = rnd(99);
  const bases = [unit(r), unit(r), unit(r)];
  const faces = [];
  const people = new Set();
  let next = 0;
  const truth = [];
  for (let i = 0; i < 60; i += 1) {
    const who = i % 3;
    const v = wobble(bases[who], r, 0.07);
    const pid = bestPerson(v, membersOf(faces)) || `p${next++}`;
    people.add(pid);
    faces.push({ id: i, pid, v });
    truth.push([who, pid]);
  }
  assert.equal(people.size, 3, 'three people, three groups');
  for (const w of [0, 1, 2]) assert.equal(new Set(truth.filter(([x]) => x === w).map(([, p]) => p)).size, 1);
});

test('a face already said to be "not them" is never put back with them', () => {
  const r = rnd(5);
  const a = unit(r);
  const by = membersOf([{ pid: 'p1', v: a }]);
  assert.equal(bestPerson(wobble(a, r, 0.05), by), 'p1');
  assert.equal(bestPerson(wobble(a, r, 0.05), by, ['p1']), null);
});

test('two unnamed groups of one person are joined, named ones are left alone', () => {
  const r = rnd(11);
  const a = unit(r); const b = unit(r);
  const by = new Map([
    ['big', [wobble(a, r, 0.08), wobble(a, r, 0.08), wobble(a, r, 0.08)]],
    ['small', [wobble(a, r, 0.08)]],
    ['other', [wobble(b, r, 0.08), wobble(b, r, 0.08)]],
    ['named', [wobble(a, r, 0.08)]],
  ]);
  const pairs = tidyPairs(by, (id) => id === 'named');
  assert.deepEqual(pairs, [['small', 'big']]);
});

test('nearScore uses the closest few faces only', () => {
  const z = new Float32Array(128);
  const far = Float32Array.from({ length: 128 }, () => 1);
  assert.ok(nearScore(z, [z, z, z, far, far]) < 0.01);
  assert.equal(nearScore(z, []), Infinity);
});

test('the crop square is centred on the face with room around it', () => {
  const r = cropRect([0.4, 0.3, 0.2, 0.2], 1000, 500);
  assert.ok(Math.abs(r.x + r.side / 2 - 500) < 1e-6);
  assert.ok(Math.abs(r.y + r.side / 2 - 200) < 1e-6);
  assert.ok(r.side > 200);
});
