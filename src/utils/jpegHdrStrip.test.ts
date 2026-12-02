import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { inspectJpegHdrMetadata, stripJpegHdrGainMap } from './jpegHdrStrip';

function makeSegment(marker: number, payload: Uint8Array): Uint8Array {
  const len = payload.length + 2;
  const out = new Uint8Array(2 + len);
  out[0] = 0xff;
  out[1] = marker;
  out[2] = (len >> 8) & 0xff;
  out[3] = len & 0xff;
  out.set(payload, 4);
  return out;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

test('stripJpegHdrGainMap removes MPF, ISO 21496-1, AMPF, HDR XMP, and trailing gain map while preserving EXIF & ICC', () => {
  const encoder = new TextEncoder();
  const jfifAmpfPayload = new Uint8Array([
    0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x48, 0x00, 0x48,
    0x00, 0x00, 0x41, 0x4d, 0x50, 0x46, // AMPF
  ]);
  const exifSeg = makeSegment(0xe1, encoder.encode('Exif\0\0MM\0*'));
  const hdrXmpSeg = makeSegment(
    0xe1,
    encoder.encode('http://ns.adobe.com/xap/1.0/\0<HDRGainMap:HDRGainMapHeadroom>8</HDRGainMap:HDRGainMapHeadroom>')
  );
  const mpfSeg = makeSegment(0xe2, encoder.encode('MPF\0MM\0*'));
  const isoSeg = makeSegment(
    0xe2,
    encoder.encode('urn:iso:std:iso:ts:21496:-1\0\0\0')
  );
  const iccSeg = makeSegment(0xe2, encoder.encode('ICC_PROFILE\0\x01\x01data'));
  const sosAndEntropy = new Uint8Array([0xff, 0xda, 0x00, 0x04, 0x01, 0x02, 0x11, 0x22, 0xff, 0x00, 0x33]);
  const eoi = new Uint8Array([0xff, 0xd9]);
  const trailingGainMap = concatBytes(
    new Uint8Array([0xff, 0xd8]),
    makeSegment(0xe1, encoder.encode('http://ns.adobe.com/xap/1.0/\0urn:com:apple:photo:2020:aux:hdrgainmap')),
    new Uint8Array([0xff, 0xd9])
  );

  const syntheticHdrJpeg = concatBytes(
    new Uint8Array([0xff, 0xd8]),
    makeSegment(0xe0, jfifAmpfPayload),
    exifSeg,
    hdrXmpSeg,
    mpfSeg,
    isoSeg,
    iccSeg,
    sosAndEntropy,
    eoi,
    trailingGainMap
  );

  const before = inspectJpegHdrMetadata(syntheticHdrJpeg);
  assert.equal(before.isValidJpeg, true);
  assert.equal(before.hasAmpfInJfif, true);
  assert.equal(before.hasMpfMarker, true);
  assert.equal(before.hasIso21496Marker, true);
  assert.equal(before.hasHdrXmp, true);
  assert.ok(before.trailingBytes > 0);

  const cleaned = stripJpegHdrGainMap(syntheticHdrJpeg);
  const after = inspectJpegHdrMetadata(cleaned);
  assert.equal(after.isValidJpeg, true);
  assert.equal(after.hasAmpfInJfif, false);
  assert.equal(after.hasMpfMarker, false);
  assert.equal(after.hasIso21496Marker, false);
  assert.equal(after.hasHdrXmp, false);
  assert.equal(after.trailingBytes, 0);
  assert.equal(after.hasExif, true);
  assert.equal(after.hasIccProfile, true);
});

test('all public/photos/*.jpeg files are valid SDR JPEGs free of HDR Gain Maps', () => {
  const photosDir = path.resolve(process.cwd(), 'public/photos');
  const files = fs
    .readdirSync(photosDir)
    .filter((f) => /\.jpe?g$/i.test(f))
    .sort();

  assert.ok(files.length >= 8, `Expected at least 8 story photos, found ${files.length}`);

  for (const file of files) {
    const buf = fs.readFileSync(path.join(photosDir, file));
    const info = inspectJpegHdrMetadata(buf);
    assert.equal(info.isValidJpeg, true, `${file} must be a valid JPEG`);
    assert.equal(info.trailingBytes, 0, `${file} must not contain trailing gain map bytes`);
    assert.equal(info.hasMpfMarker, false, `${file} must not contain MPF marker`);
    assert.equal(info.hasIso21496Marker, false, `${file} must not contain ISO 21496-1 marker`);
    assert.equal(info.hasAmpfInJfif, false, `${file} must not contain AMPF marker`);
    assert.equal(info.hasHdrXmp, false, `${file} must not contain HDR gain map XMP`);
    assert.equal(info.hasExif, true, `${file} should preserve EXIF orientation metadata`);
  }
});
