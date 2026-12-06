#!/usr/bin/env node
/* Headless verification for js/color.js.
 * Run: node tools/verify.js
 * Exits non-zero if any assertion fails.
 */
'use strict';

const CL = require('../js/color.js');
require('../js/cie-data.js');
require('../js/spectral.js');
require('../js/sensor.js');
require('../js/compression.js');
const S = globalThis.CL.spectral;
const SEN = globalThis.CL.sensor;
const COMP = globalThis.CL.compression;

let pass = 0;
let fail = 0;
const failures = [];

function absMax(a, b) {
  if (a != null && b != null && typeof a.length === 'number' && typeof b.length === 'number') {
    let m = 0;
    for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]));
    return m;
  }
  return Math.abs(a - b);
}

function check(name, actual, expected, tol) {
  const err = absMax(actual, expected);
  const ok = err <= tol;
  if (ok) pass++;
  else {
    fail++;
    failures.push({ name, actual, expected, err, tol });
  }
  const fmt = v => typeof v === 'number' ? v.toFixed(6)
    : (v != null && typeof v.length === 'number' ? `[${Array.from(v).map(fmt).join(', ')}]` : String(v));
  const shown = fmt(actual);
  const exp = fmt(expected);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(44)} actual=${shown}  expected=${exp}  err=${err.toExponential(2)}`);
}

console.log('\n== Transfer function vectors (tol 1e-4) ==');
const tfVectors = [
  ['srgb', 0.18, 0.4614], ['srgb', 0.50, 0.7354], ['srgb', 1.00, 1.0000],
  ['rec709', 0.18, 0.4090], ['rec709', 1.00, 1.0000],
  ['logc3', 0.00, 0.0928], ['logc3', 0.18, 0.3910],
  ['logc4', 0.00, 0.0929], ['logc4', 0.18, 0.2784],
  ['acescct', 0.00, 0.0729], ['acescct', 0.18, 0.4136],
  ['pq', 0.01, 0.5081], ['pq', 0.10, 0.7518], ['pq', 1.00, 1.0000],
  ['hlg', 1 / 12, 0.5000], ['hlg', 0.18, 0.6724], ['hlg', 1.00, 1.0000]
];
for (const [id, x, expected] of tfVectors) {
  check(`${id} encode(${x})`, CL.tf[id].encode(x), expected, 1e-4);
}

console.log('\n== Inverse round-trips (tol 1e-5) ==');
for (const id of Object.keys(CL.tf)) {
  for (const x of [0.001, 0.18, 0.9]) {
    const y = CL.tf[id].encode(x);
    const back = CL.tf[id].decode(y);
    check(`${id} round-trip ${x}`, back, x, 1e-5);
  }
}

console.log('\n== Matrices, white points, Bradford (tol 1e-4) ==');
check('Rec.709 white -> XYZ D65', CL.mat3Apply(CL.spaces.rec709.toXYZ, [1, 1, 1]), [0.95047, 1.0, 1.08883], 1e-4);
check('ACEScg AP1 white -> XYZ D60', CL.mat3Apply(CL.spaces.ap1.toXYZ, [1, 1, 1]), [0.95265, 1.0, 1.00883], 1e-4);
check('Bradford Rec.709 white -> AP1', CL.convert([1, 1, 1], 'rec709', 'ap1'), [1, 1, 1], 1e-4);
check('AP1 red -> Rec.709 has negative channel', CL.convert([1, 0, 0], 'ap1', 'rec709').some(v => v < 0), true, 0);

console.log('\n== Full matrix chain AP0 -> XYZ -> AP1 -> Rec.709 -> AP0 (tol 1e-5) ==');
const chainIn = [0.18, 0.50, 0.80];
const chainOut = CL.convert(CL.convert(CL.convert(chainIn, 'ap0', 'ap1'), 'ap1', 'rec709'), 'rec709', 'ap0');
check('full chain round-trip', chainOut, chainIn, 1e-5);

console.log('\n== Hill RRT+ODT fit ==');
for (const v of [[0.18, 0.18, 0.18], [0.5, 0.5, 0.5]]) {
  const out = CL.hill.aces(v, true);
  // Hill's published matrices are rounded to 5 decimals, so neutrality is
  // exact only to ~1e-6. 1e-5 catches any real transpose/scale error.
  check(`neutral in -> neutral out ${v[0]}`, Math.max(...out) - Math.min(...out), 0, 1e-5);
}
for (const v of [[0.18, 0.5, 1.2], [2, 1, 0.5], [0.05, 0.02, 0.01], [0, 0, 0]]) {
  const full = CL.hill.aces(v, true);
  const direct = CL.hill.aces(v, false);
  check(`full chain == AP1 shortcut [${v.join(',')}]`, full, direct, 1e-10);
}

console.log('\n== M2: spectra, gamut mapping, container identity ==');

const ee = S.spdToXYZ(function () { return 1; });
check('equal-energy spectrum xy', CL.xyzToXy(ee), [1 / 3, 1 / 3], 1e-3);

const meta = S.metamer(ee, { sigma: 14 });
check('metamer found', !!meta.ok, true, 0);
check('metamer amplitudes positive', meta.bands.every(function (b) { return b.amp > 0; }), true, 0);
check('metamer XYZ error', meta.error, 0, 1e-6);

const ap1Red = [1, 0, 0];
const srgbRed = CL.convert(ap1Red, 'ap1', 'rec709');
const mappedRed = CL.gamutMapSRGB(srgbRed);
check('swatch gamut map min >= 0', Math.min.apply(null, mappedRed.rgb) >= 0 ? 1 : 0, 1, 0);
check('swatch gamut map max = 1', Math.max.apply(null, mappedRed.rgb), 1, 1e-9);
check('swatch gamut map reports desaturation', mappedRed.t < 1, true, 0);

// The mapping happens in linear Rec.709 after D60 -> D65 adaptation, so the
// reference line is from the *adapted* colour to D65 white.
const xyOrig = CL.xyzToXy(CL.rgbToXYZ(srgbRed, 'rec709'));
const xyMapped = CL.xyzToXy(CL.rgbToXYZ(mappedRed.rgb, 'rec709'));
const xyWhite = CL.xyzToXy(CL.white.D65);
const cross = (xyMapped[0] - xyWhite[0]) * (xyOrig[1] - xyWhite[1]) -
              (xyMapped[1] - xyWhite[1]) * (xyOrig[0] - xyWhite[0]);
check('swatch gamut map stays on the line to white', Math.abs(cross), 0, 1e-6);

const imgIn = CL.gamutMapSRGBImage([0.2, 0.3, 0.4]);
check('image gamut map preserves in-gamut color', imgIn.rgb, [0.2, 0.3, 0.4], 1e-12);
const swatchIn = CL.gamutMapSRGB([0.2, 0.3, 0.4]);
check('swatch gamut map normalises max', Math.max.apply(null, swatchIn.rgb), 1, 1e-12);
const imgRed = CL.gamutMapSRGBImage(srgbRed);
check('image gamut map AP1 red min >= 0', Math.min.apply(null, imgRed.rgb) >= 0 ? 1 : 0, 1, 0);
check('image gamut map AP1 red max <= 1', Math.max.apply(null, imgRed.rgb) <= 1 + 1e-12 ? 1 : 0, 1, 0);

const chartAP1 = [
  [0.45, 0.32, 0.27], [0.76, 0.58, 0.49],
  [0.36, 0.48, 0.61], [0.35, 0.42, 0.26]
].map(function (c) {
  return CL.convert(c.map(function (v) { return CL.srgb.decode(v); }), 'rec709', 'ap1');
});

[['linear', 'rec709'], ['linear', 'ap1'], ['logc4', 'rec709'], ['logc4', 'ap1']].forEach(function (combo) {
  const tf = combo[0] === 'linear' ? CL.linear : CL.tf[combo[0]];
  const space = combo[1];
  let maxErr = 0;
  chartAP1.forEach(function (ap1) {
    const target = CL.convert(ap1, 'ap1', space);
    const code = target.map(function (v) { return tf.encode(v); });
    const back = CL.convert(code.map(function (v) { return tf.decode(v); }), space, 'ap1');
    maxErr = Math.max(maxErr, Math.max.apply(null, ap1.map(function (v, i) { return Math.abs(v - back[i]); })));
  });
  check('container identity ' + combo[0] + ' x ' + space, maxErr, 0, 1e-5);
});

const clippedRed = srgbRed.map(function (v) { return CL.clamp(v, 0, 1); });
const backRed = CL.convert(clippedRed, 'rec709', 'ap1');
const redErr = Math.max.apply(null, backRed.map(function (v, i) { return Math.abs(v - ap1Red[i]); }));
check('AP1 red clipped through Rec.709 changes the color', redErr > 0.05, true, 0);

check('xy -> XYZ -> xy round-trip', CL.xyzToXy(CL.xyToXYZ(0.3, 0.4, 1)), [0.3, 0.4], 1e-12);

console.log('\n== M3: AgX, tone maps, CDL, AWG3 ==');

const agxNeutral = CL.agx.transform([0.18, 0.18, 0.18]);
check('AgX neutral at 0.18', Math.max.apply(null, agxNeutral) - Math.min.apply(null, agxNeutral), 0, 1e-9);
check('AgX black', CL.agx.transform([0, 0, 0]), [0, 0, 0], 1e-6);

let agxMono = 0;
let agxPrev = -1;
for (let i = 0; i <= 100; i++) {
  const x = i / 10;
  const y = CL.agx.transform([x, x, x])[1];
  if (agxPrev >= 0) agxMono = Math.max(agxMono, agxPrev - y);
  agxPrev = y;
}
check('AgX monotonic', agxMono, 0, 1e-9);

['clip', 'reinhard', 'hable', 'aces', 'agx'].forEach(function (id) {
  const out = CL.toneMap([0.18, 0.18, 0.18], id);
  // ACES uses the rounded Hill matrices; 1e-5 is the meaningful tolerance.
  check('tone map neutral ' + id, Math.max.apply(null, out) - Math.min.apply(null, out), 0, 1e-5);
});

check('Clip highlights', CL.toneMap([10, 10, 10], 'clip')[1], 1, 1e-9);
check('Reinhard highlights below 1', CL.toneMap([10, 10, 10], 'reinhard')[1] < 1, true, 0);

let acesMono = 0;
let acesPrev = -1;
for (let i = 0; i <= 100; i++) {
  const x = i / 10;
  const y = CL.toneMap([x, x, x], 'aces')[1];
  if (acesPrev >= 0) acesMono = Math.max(acesMono, acesPrev - y);
  acesPrev = y;
}
check('ACES monotonic', acesMono, 0, 1e-9);

check('CDL identity', CL.cdl([0.2, 0.4, 0.6], 1, 0, 1, 1), [0.2, 0.4, 0.6], 1e-12);

const awgIn = [0.18, 0.4, 0.6];
check('AWG3 round-trip', CL.awg3.toAp1(CL.awg3.fromAp1(awgIn)), awgIn, 1e-5);

const awgMax = CL.tf.logc3.decode(1);
const awgCodes = CL.awg3.fromAp1(awgIn).map(function (v) {
  return CL.tf.logc3.encode(CL.clamp(v, 0, awgMax));
});
const awgBack = CL.awg3.toAp1(awgCodes.map(function (v) { return CL.tf.logc3.decode(v); }));
check('LogC3/AWG3 round-trip', awgBack, awgIn, 1e-5);

console.log('\n== M4: sensors & compression ==');

check('Bayer RGGB pattern',
  [SEN.channelAt(0, 0), SEN.channelAt(1, 0), SEN.channelAt(0, 1), SEN.channelAt(1, 1)],
  [0, 1, 1, 2], 0);

const fw = 8, fh = 8;
const flat = new Float32Array(fw * fh * 3);
for (let i = 0; i < fw * fh; i++) {
  flat[i * 3] = 0.2; flat[i * 3 + 1] = 0.4; flat[i * 3 + 2] = 0.6;
}
const fmos = SEN.mosaic(flat, fw, fh);
check('flat demosaic bilinear', absMax(SEN.demosaicBilinear(fmos, fw, fh), flat), 0, 1e-9);
check('flat demosaic nearest', absMax(SEN.demosaicNearest(fmos, fw, fh), flat), 0, 1e-9);

check('ISO 100 clip', SEN.iso.clipStops(100, 0), 2.4739, 1e-3);
check('ISO 100 noise floor', SEN.iso.floorStops(100, 0), -11.1357, 1e-3);
check('ISO 100 dynamic range', SEN.iso.drStops(100), 13.6096, 1e-3);
check('ISO 6400 dynamic range', SEN.iso.drStops(6400), 7.6096, 1e-3);
check('ISO 6400 mid-gray after -6 st', SEN.iso.midGrayCode(6400, -6), 0.18, 1e-12);

const block = new Float64Array(64);
for (let i = 0; i < 64; i++) block[i] = ((i * 37) % 17) / 17;
const coef = COMP.dct2(block);
check('DCT round-trip', absMax(COMP.idct2(coef), block), 0, 1e-9);

const constBlock = new Float64Array(64).fill(0.5);
const constCoef = COMP.dct2(constBlock);
let acMax = 0;
for (let i = 1; i < 64; i++) acMax = Math.max(acMax, Math.abs(constCoef[i]));
check('DCT constant block has only DC', acMax, 0, 1e-9);

const rgbv = [0.3, 0.5, 0.7];
const ycc = COMP.rgbToYCbCr(rgbv);
check('YCbCr round-trip', COMP.yCbCrToRgb(ycc[0], ycc[1], ycc[2]), rgbv, 1e-12);

const subY = new Float32Array(8), subCb = new Float32Array(8), subCr = new Float32Array(8);
for (let i = 0; i < 8; i++) { subY[i] = 0.5; subCb[i] = 0.1; subCr[i] = -0.1; }
const s444 = COMP.subsample(subY, subCb, subCr, 4, 2, '444');
check('4:4:4 chroma unchanged',
  [absMax(s444.Y, subY), absMax(s444.Cb, subCb), absMax(s444.Cr, subCr)],
  [0, 0, 0], 1e-12);

const s420 = COMP.subsample(subY, subCb, subCr, 4, 2, '420');
check('4:2:0 flat chroma unchanged',
  [absMax(s420.Cb, subCb), absMax(s420.Cr, subCr)], [0, 0], 1e-12);

check('zigzag covers all 64 coefficients',
  new Set(COMP.zigzag).size === 64 && Math.min.apply(null, COMP.zigzag) === 0 &&
  Math.max.apply(null, COMP.zigzag) === 63 ? 1 : 0, 1, 0);
check('quantize 0.5 at 8-bit', COMP.quantize(0.5, 8), 128 / 255, 1e-12);

console.log('\n== Pipeline evaluator (Module 0) ==');
const P = CL.pipeline;
const pipeValid = P.eval(P.order, [0.18, 0.18, 0.18]);
check('canonical pipeline is healthy', !!pipeValid.healthy, true, 0);
check('canonical pipeline zero warnings', pipeValid.warnings.length, 0, 0);

const pipeHot = P.eval(P.order, [24, 19, 13]);
check('IDT recovers HDR window without clip', pipeHot.slots[4].outState.rgb[0] > 23.5, true, 0);

const pipeNoLog = P.eval(['scene', 'sensor', 'file', 'idt', 'working', 'grade', 'rrt', 'odt', 'display'], [24, 19, 13]);
check('linear file without log clips highlights', pipeNoLog.slots[2].clipped, true, 0);

P.debugPresets.forEach(function (preset) {
  const res = P.eval(preset.slots, [0.18, 0.18, 0.18]);
  check('debug preset flags warning: ' + preset.id, !res.healthy && res.warnings.length > 0, true, 0);
});

const rrtOdtDiff = Math.max.apply(null, P.eval(['rrt', 'odt'], [0.18, 0.5, 1.2]).final.rgb.map(function (v, i) {
  const ref = CL.srgb.encode(CL.clamp(CL.gamutMapSRGBImage(CL.toneMap([0.18, 0.5, 1.2], 'aces')).rgb[i], 0, 1));
  return Math.abs(v - ref);
}));
check('RRT + ODT matches Hill ACES + sRGB encode', rrtOdtDiff, 0, 1e-6);

console.log('\n== Display Output / ODT (Module 8) ==');
check('Rec.2020 white -> XYZ D65', CL.mat3Apply(CL.spaces.rec2020.toXYZ, [1, 1, 1]), [0.95047, 1.0, 1.08883], 1e-4);
const odtSrgb = CL.odt.eval([0.18, 0.5, 1.2], { rrtMode: 'aces', odtId: 'srgb' }).odt.rgb;
const odtSrgbRef = CL.gamutMapSRGBImage(CL.toneMap([0.18, 0.5, 1.2], 'aces')).rgb.map(function (v) {
  return CL.srgb.encode(CL.clamp(v, 0, 1));
});
check('ODT sRGB matches Hill ACES + sRGB encode', odtSrgb, odtSrgbRef, 1e-6);
check('ODT Missing equals raw linear RRT',
  CL.odt.eval([0.18, 0.18, 0.18], { rrtMode: 'aces', odtId: 'missing' }).odt.rgb,
  CL.rrt([0.18, 0.18, 0.18], 'aces'), 1e-12);
const r709Gray = CL.odt.eval([0.18, 0.18, 0.18], { rrtMode: 'aces', odtId: 'rec709_24' }).odt.rgb[0];
const srgbGray = CL.odt.eval([0.18, 0.18, 0.18], { rrtMode: 'aces', odtId: 'srgb' }).odt.rgb[0];
check('ODT Rec.709 has punchier shadows than sRGB', r709Gray < srgbGray, true, 0);
const d60White = CL.odt.eval([1.0, 1.0, 1.0], { rrtMode: 'aces', odtId: 'srgb_d60' }).odt.rgb;
check('ODT D60 Sim keeps warm white R > G > B', d60White[0] > d60White[1] && d60White[1] > d60White[2], true, 0);
const pqHot = CL.odt.eval([16, 12, 8], { rrtMode: 'aces', odtId: 'pq_hdr' }).odt.rgb[0];
check('ODT PQ 1,000 nit hot window in [0.74, 0.76]', pqHot > 0.74 && pqHot < 0.76, true, 0);
check('Bypass RRT clips HDR highlights at 1.0', CL.rrt([16, 12, 8], 'bypass'), [1, 1, 1], 1e-12);
check('Every ODT target exposes Nuke v2 + Bypass Viewer labels',
  CL.odt.list.every(function (t) {
    return typeof t.nukeV2 === 'string' && t.nukeV2.length > 0 &&
      typeof t.nukeV2Bypass === 'string' && t.nukeV2Bypass.length > 0 &&
      (t.id === 'missing' || (t.nukeV2.indexOf(' - Display)') !== -1 && t.nukeV2Bypass.indexOf('Un-tone-mapped (') === 0));
  }), true, 0);

console.log('\n== LUTs (1D, 3D & Shaper Sandwich) ==');
check('1D S-contrast cube anchors 18% gray cleanly',
  CL.lut.eval([0.18, 0.18, 0.18], { presetId: 'oned_contrast', wrapMode: 'shaper' }).compOut,
  [0.18, 0.18, 0.18], 1e-3);
const onedCol = CL.lut.sample('oned_contrast', [0.25, 0.65, 0.25]);
check('1D LUT has zero channel crosstalk', Math.abs(onedCol[0] - onedCol[2]) < 1e-6, true, 0);
const showSh = CL.lut.sample('lmt_show', [0.22, 0.22, 0.22]);
check('3D Show Look cools shadows (B > R)', showSh[2] > showSh[0], true, 0);
const lmtWrap = CL.lut.eval([16, 12, 8], { presetId: 'lmt_show', wrapMode: 'shaper' });
const lmtClip = CL.lut.eval([16, 12, 8], { presetId: 'lmt_show', wrapMode: 'clip' });
check('Log Shaper Sandwich keeps HDR > 1.0 intact without clip', !lmtWrap.clipped && lmtWrap.compOut[0] > 8.0, true, 0);
check('Raw Linear Direct clips HDR highlights at DOMAIN_MAX 1.0', lmtClip.clipped && lmtClip.lutIn[0] === 1.0, true, 0);
check('3D 17^3 cube stores exact 14739 floats', CL.lut.table('kodak_2383').data.length, 17 * 17 * 17 * 3, 0);

console.log('\n== Summary ==');
console.log(`PASS ${pass}   FAIL ${fail}`);
if (fail) {
  console.log('\nFailures:');
  for (const f of failures) console.log(JSON.stringify(f));
  process.exit(1);
}
