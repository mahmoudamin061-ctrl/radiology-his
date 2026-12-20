// Synthetic DICOM tests — no patient data. Builds minimal Part 10 files in
// memory (Explicit VR LE, Implicit VR LE, Explicit VR BE, and a compressed
// JPEG transfer syntax) and checks parsing, metadata and pixel rendering.
import { parseDicom, renderDicomFrame, isDicomFile } from '../src/lib/dicom.js'

let passed = 0, failed = 0
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log(`  ok ${name}`) }
  else { failed++; console.log(`FAIL ${name} ${detail}`) }
}

const enc = new TextEncoder()
function padEven(bytes, pad = 0x20) {
  return bytes.length % 2 ? [...bytes, pad] : [...bytes]
}
function explicitEl(group, element, vr, valueBytes, le = true) {
  const value = padEven(valueBytes, vr === 'UI' ? 0 : 0x20)
  const long = ['OB', 'OW', 'OF', 'SQ', 'UC', 'UR', 'UT', 'UN'].includes(vr)
  const head = new DataView(new ArrayBuffer(long ? 12 : 8))
  head.setUint16(0, group, le); head.setUint16(2, element, le)
  head.setUint8(4, vr.charCodeAt(0)); head.setUint8(5, vr.charCodeAt(1))
  if (long) head.setUint32(8, value.length, le)
  else head.setUint16(6, value.length, le)
  return [...new Uint8Array(head.buffer), ...value]
}
function implicitEl(group, element, valueBytes) {
  const value = padEven(valueBytes)
  const head = new DataView(new ArrayBuffer(8))
  head.setUint16(0, group, true); head.setUint16(2, element, true)
  head.setUint32(4, value.length, true)
  return [...new Uint8Array(head.buffer), ...value]
}
const str = (s) => [...enc.encode(s)]
const us = (n, le = true) => { const b = new DataView(new ArrayBuffer(2)); b.setUint16(0, n, le); return [...new Uint8Array(b.buffer)] }

function buildDicom({ transferSyntax, dataset }) {
  const metaBody = [
    ...explicitEl(0x0002, 0x0001, 'OB', [0, 1]),
    ...explicitEl(0x0002, 0x0010, 'UI', str(transferSyntax)),
  ]
  const metaLen = explicitEl(0x0002, 0x0000, 'UL',
    (() => { const b = new DataView(new ArrayBuffer(4)); b.setUint32(0, metaBody.length, true); return [...new Uint8Array(b.buffer)] })())
  return new Uint8Array([...new Array(128).fill(0), ...str('DICM'), ...metaLen, ...metaBody, ...dataset]).buffer
}

function fakeCanvas() {
  return {
    width: 0, height: 0, image: null,
    getContext() {
      return {
        createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: (img) => { this.image = img },
      }
    },
  }
}

// --- Explicit VR Little Endian, 16-bit MONOCHROME2 with window ---------------
{
  const rows = 4, cols = 4
  const pixels = []
  for (let i = 0; i < rows * cols; i++) pixels.push(...us(i * 100))
  const ds = [
    ...explicitEl(0x0010, 0x0010, 'PN', str('Synthetic^Test')),
    ...explicitEl(0x0010, 0x0020, 'LO', str('SYNTH-001')),
    ...explicitEl(0x0008, 0x0020, 'DA', str('20261220')),
    ...explicitEl(0x0008, 0x0060, 'CS', str('CT')),
    ...explicitEl(0x0008, 0x1030, 'LO', str('Synthetic head study')),
    ...explicitEl(0x0028, 0x0002, 'US', us(1)),
    ...explicitEl(0x0028, 0x0004, 'CS', str('MONOCHROME2')),
    ...explicitEl(0x0028, 0x0010, 'US', us(rows)),
    ...explicitEl(0x0028, 0x0011, 'US', us(cols)),
    ...explicitEl(0x0028, 0x0100, 'US', us(16)),
    ...explicitEl(0x0028, 0x0101, 'US', us(16)),
    ...explicitEl(0x0028, 0x0102, 'US', us(15)),
    ...explicitEl(0x0028, 0x0103, 'US', us(0)),
    ...explicitEl(0x0028, 0x1050, 'DS', str('750')),
    ...explicitEl(0x0028, 0x1051, 'DS', str('1500')),
    ...explicitEl(0x7fe0, 0x0010, 'OW', pixels),
  ]
  const parsed = parseDicom(buildDicom({ transferSyntax: '1.2.840.10008.1.2.1', dataset: ds }))
  check('explicit LE: preview supported', parsed.previewSupported, parsed.unsupportedReason)
  check('explicit LE: patient name cleaned', parsed.meta.patientName === 'Synthetic Test', parsed.meta.patientName)
  check('explicit LE: modality/date', parsed.meta.modality === 'CT' && parsed.meta.studyDate === '2026-12-20')
  check('explicit LE: dimensions', parsed.meta.rows === 4 && parsed.meta.columns === 4)
  const canvas = fakeCanvas()
  const used = renderDicomFrame(parsed, canvas)
  check('explicit LE: canvas sized', canvas.width === 4 && canvas.height === 4)
  check('explicit LE: stored window used', used.windowCenter === 750 && used.windowWidth === 1500 && !used.autoWindow)
  const data = canvas.image.data
  check('explicit LE: darkest pixel black, brightest white',
    data[0] === 0 && data[(15) * 4] === 255, `${data[0]}..${data[60]}`)
}

// --- Implicit VR Little Endian, 8-bit MONOCHROME1 (inverted) -----------------
{
  const ds = [
    ...implicitEl(0x0008, 0x0060, str('CR')),
    ...implicitEl(0x0028, 0x0002, us(1)),
    ...implicitEl(0x0028, 0x0004, str('MONOCHROME1')),
    ...implicitEl(0x0028, 0x0010, us(2)),
    ...implicitEl(0x0028, 0x0011, us(2)),
    ...implicitEl(0x0028, 0x0100, us(8)),
    ...implicitEl(0x0028, 0x0101, us(8)),
    ...implicitEl(0x0028, 0x0102, us(7)),
    ...implicitEl(0x0028, 0x0103, us(0)),
    ...implicitEl(0x7fe0, 0x0010, [0, 85, 170, 255]),
  ]
  const parsed = parseDicom(buildDicom({ transferSyntax: '1.2.840.10008.1.2', dataset: ds }))
  check('implicit LE: preview supported', parsed.previewSupported, parsed.unsupportedReason)
  check('implicit LE: modality', parsed.meta.modality === 'CR')
  const canvas = fakeCanvas()
  const used = renderDicomFrame(parsed, canvas)
  check('implicit LE: auto window', used.autoWindow === true)
  check('implicit LE: MONOCHROME1 inverted', canvas.image.data[0] === 255 && canvas.image.data[12] === 0)
}

// --- Explicit VR Big Endian, signed 16-bit with rescale ----------------------
{
  const be = false
  const pixels = []
  for (const v of [-1000, 0, 1000, 2000]) {
    const b = new DataView(new ArrayBuffer(2)); b.setInt16(0, v, be); pixels.push(...new Uint8Array(b.buffer))
  }
  const ds = [
    ...explicitEl(0x0008, 0x0060, 'CS', str('MR'), be),
    ...explicitEl(0x0028, 0x0002, 'US', us(1, be), be),
    ...explicitEl(0x0028, 0x0004, 'CS', str('MONOCHROME2'), be),
    ...explicitEl(0x0028, 0x0010, 'US', us(2, be), be),
    ...explicitEl(0x0028, 0x0011, 'US', us(2, be), be),
    ...explicitEl(0x0028, 0x0100, 'US', us(16, be), be),
    ...explicitEl(0x0028, 0x0101, 'US', us(16, be), be),
    ...explicitEl(0x0028, 0x0102, 'US', us(15, be), be),
    ...explicitEl(0x0028, 0x0103, 'US', us(1, be), be),
    ...explicitEl(0x0028, 0x1052, 'DS', str('1000'), be),
    ...explicitEl(0x7fe0, 0x0010, 'OW', pixels, be),
  ]
  const parsed = parseDicom(buildDicom({ transferSyntax: '1.2.840.10008.1.2.2', dataset: ds }))
  check('explicit BE: preview supported', parsed.previewSupported, parsed.unsupportedReason)
  const canvas = fakeCanvas()
  renderDicomFrame(parsed, canvas)
  check('explicit BE: signed+rescale range', canvas.image.data[0] === 0 && canvas.image.data[12] === 255)
}

// --- Compressed (JPEG Baseline): metadata yes, preview no --------------------
{
  const ds = [
    ...explicitEl(0x0010, 0x0010, 'PN', str('Synthetic^Compressed')),
    ...explicitEl(0x0008, 0x0060, 'CS', str('US')),
    ...explicitEl(0x0028, 0x0010, 'US', us(2)),
    ...explicitEl(0x0028, 0x0011, 'US', us(2)),
    ...explicitEl(0x0028, 0x0100, 'US', us(8)),
    // Encapsulated pixel data: undefined length + one fragment + delimitation.
    ...(() => {
      const head = new DataView(new ArrayBuffer(12))
      head.setUint16(0, 0x7fe0, true); head.setUint16(2, 0x0010, true)
      head.setUint8(4, 0x4f); head.setUint8(5, 0x42) // OB
      head.setUint32(8, 0xffffffff, true)
      const item = new DataView(new ArrayBuffer(8))
      item.setUint16(0, 0xfffe, true); item.setUint16(2, 0xe000, true); item.setUint32(4, 0, true)
      const frag = new DataView(new ArrayBuffer(8))
      frag.setUint16(0, 0xfffe, true); frag.setUint16(2, 0xe000, true); frag.setUint32(4, 4, true)
      const delim = new DataView(new ArrayBuffer(8))
      delim.setUint16(0, 0xfffe, true); delim.setUint16(2, 0xe0dd, true); delim.setUint32(4, 0, true)
      return [...new Uint8Array(head.buffer), ...new Uint8Array(item.buffer),
        ...new Uint8Array(frag.buffer), 0xff, 0xd8, 0xff, 0xd9, ...new Uint8Array(delim.buffer)]
    })(),
  ]
  const parsed = parseDicom(buildDicom({ transferSyntax: '1.2.840.10008.1.2.4.50', dataset: ds }))
  check('jpeg: metadata still parsed', parsed.meta.modality === 'US' && parsed.meta.patientName === 'Synthetic Compressed')
  check('jpeg: preview honestly unsupported', !parsed.previewSupported && /JPEG Baseline/.test(parsed.unsupportedReason), parsed.unsupportedReason)
  check('jpeg: syntax named', parsed.transferSyntaxName.includes('JPEG Baseline'))
}

// --- Invalid input + file detection ------------------------------------------
{
  let threw = false
  try { parseDicom(new TextEncoder().encode('not a dicom file at all, just text').buffer) } catch { threw = true }
  check('invalid file rejected', threw)
  check('isDicomFile by extension', isDicomFile({ name: 'scan.DCM', type: '' }) && isDicomFile({ name: 'scan.dicom', type: '' }))
  check('isDicomFile by mime', isDicomFile({ name: 'scan', type: 'application/dicom' }))
  check('isDicomFile rejects png', !isDicomFile({ name: 'scan.png', type: 'image/png' }))
}

console.log(`\nDICOM tests: ${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
