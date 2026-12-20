// ============================================================================
// Minimal, dependency-free DICOM reader for RadFlow previews.
//
// Scope (honest): Part 10 files (and bare datasets) in the three
// uncompressed transfer syntaxes — Implicit VR Little Endian
// (1.2.840.10008.1.2), Explicit VR Little Endian (1.2.840.10008.1.2.1) and
// Explicit VR Big Endian (1.2.840.10008.1.2.2). Metadata is parsed for any
// transfer syntax whose dataset is explicit/implicit VR; encapsulated
// (compressed) pixel data — JPEG, JPEG-LS, JPEG 2000, RLE, deflated — is
// reported as unsupported so the UI can fall back to download. No data ever
// leaves the browser: parsing happens on the ArrayBuffer already fetched
// through the private signed URL (or the local File before upload).
// ============================================================================

export const UNCOMPRESSED_TRANSFER_SYNTAXES = {
  '1.2.840.10008.1.2': 'Implicit VR Little Endian',
  '1.2.840.10008.1.2.1': 'Explicit VR Little Endian',
  '1.2.840.10008.1.2.2': 'Explicit VR Big Endian',
}

const LONG_VRS = new Set(['OB', 'OW', 'OF', 'SQ', 'UC', 'UR', 'UT', 'UN'])

// VRs for the tags we read, needed to decode Implicit VR datasets.
const TAG_VR = {
  '00080016': 'UI', '00080018': 'UI', '00080020': 'DA', '00080021': 'DA',
  '00080030': 'TM', '00080050': 'SH', '00080060': 'CS', '00080070': 'LO',
  '00080080': 'LO', '00081030': 'LO', '0008103E': 'LO', '00081090': 'LO',
  '00100010': 'PN', '00100020': 'LO', '00100030': 'DA', '00100040': 'CS',
  '00180015': 'CS', '00180050': 'DS', '00185100': 'CS',
  '0020000D': 'UI', '0020000E': 'UI', '00200010': 'SH', '00200011': 'IS',
  '00200013': 'IS', '00200020': 'CS', '00200032': 'DS', '00200037': 'DS',
  '00200052': 'UI', '00201041': 'DS',
  '00280002': 'US', '00280004': 'CS', '00280008': 'IS', '00280010': 'US',
  '00280011': 'US', '00280030': 'DS', '00280100': 'US', '00280101': 'US',
  '00280102': 'US', '00280103': 'US', '00281050': 'DS', '00281051': 'DS',
  '00281052': 'DS', '00281053': 'DS', '00282110': 'CS',
  '7FE00010': 'OW',
}

export const DICOM_TAGS = {
  patientName: '00100010', patientId: '00100020', patientBirthDate: '00100030',
  patientSex: '00100040', studyDate: '00080020', seriesDate: '00080021',
  studyTime: '00080030', accessionNumber: '00080050', modality: '00080060',
  manufacturer: '00080070', institutionName: '00080080',
  studyDescription: '00081030', seriesDescription: '0008103E',
  manufacturerModelName: '00081090', bodyPartExamined: '00180015',
  sliceThickness: '00180050', patientPosition: '00185100',
  studyInstanceUid: '0020000D', seriesInstanceUid: '0020000E',
  studyId: '00200010', seriesNumber: '00200011', instanceNumber: '00200013',
  imagePositionPatient: '00200032', imageOrientationPatient: '00200037',
  sliceLocation: '00201041', sopClassUid: '00080016', sopInstanceUid: '00080018',
  samplesPerPixel: '00280002', photometricInterpretation: '00280004',
  numberOfFrames: '00280008', rows: '00280010', columns: '00280011',
  pixelSpacing: '00280030', bitsAllocated: '00280100', bitsStored: '00280101',
  highBit: '00280102', pixelRepresentation: '00280103',
  windowCenter: '00281050', windowWidth: '00281051',
  rescaleIntercept: '00281052', rescaleSlope: '00281053',
  planarConfiguration: '00280006', lossyImageCompression: '00282110',
}

const textDecoder = typeof TextDecoder !== 'undefined'
  ? new TextDecoder('utf-8', { fatal: false }) : null

function decodeText(bytes) {
  let s = ''
  if (textDecoder) s = textDecoder.decode(bytes)
  else for (const b of bytes) s += String.fromCharCode(b)
  // DICOM pads strings with spaces (UI with NUL); PN components use ^ and =.
  return s.replace(/\0+$/g, '').trim()
}

function tagKey(group, element) {
  return ((group << 16) >>> 0 | element).toString(16).toUpperCase().padStart(8, '0')
}

/**
 * Parse a DICOM file/dataset from an ArrayBuffer.
 * Returns { meta, transferSyntaxUid, transferSyntaxName, elements, pixelData,
 *           previewSupported, unsupportedReason }
 * elements: Map<tagHex, { vr, value }> for top-level tags we recognise
 * (plus any explicit-VR tag, decoded when it is a simple scalar/string).
 * Throws Error with a user-readable message for non-DICOM input.
 */
export function parseDicom(arrayBuffer) {
  if (!arrayBuffer || arrayBuffer.byteLength < 8) {
    throw new Error('This file is too small to be a DICOM file.')
  }
  const bytes = new Uint8Array(arrayBuffer)
  const view = new DataView(arrayBuffer)
  let offset = 0
  const hasPreamble = bytes.byteLength > 132 &&
    bytes[128] === 0x44 && bytes[129] === 0x49 && bytes[130] === 0x43 && bytes[131] === 0x4d // DICM
  if (hasPreamble) offset = 132

  const elements = new Map()
  let transferSyntaxUid = null

  // --- File Meta Information (group 0002, always Explicit VR Little Endian)
  if (hasPreamble) {
    let metaEnd = bytes.byteLength
    while (offset + 8 <= metaEnd) {
      const group = view.getUint16(offset, true)
      if (group !== 0x0002) break
      const el = readExplicitElement(view, bytes, offset, true)
      if (!el) break
      if (el.tag === '00020010') transferSyntaxUid = String(el.value ?? '').trim()
      if (el.tag === '00020000' && typeof el.value === 'number') {
        metaEnd = Math.min(bytes.byteLength, el.valueOffset + el.value)
      }
      offset = el.nextOffset
    }
  }

  const ts = transferSyntaxUid || '1.2.840.10008.1.2.1'
  const implicit = ts === '1.2.840.10008.1.2'
  const littleEndian = ts !== '1.2.840.10008.1.2.2'
  const uncompressed = Object.prototype.hasOwnProperty.call(UNCOMPRESSED_TRANSFER_SYNTAXES, ts)
  // Deflated Explicit VR LE datasets cannot even be walked for metadata.
  const deflated = ts === '1.2.840.10008.1.2.1.99'

  let pixelData = null
  if (!deflated) {
    while (offset + 8 <= bytes.byteLength) {
      const el = implicit
        ? readImplicitElement(view, bytes, offset)
        : readExplicitElement(view, bytes, offset, littleEndian)
      if (!el) break
      if (el.tag === '7FE00010') {
        pixelData = {
          offset: el.valueOffset,
          length: el.length, // 0xFFFFFFFF => encapsulated (compressed)
          encapsulated: el.length === 0xffffffff,
        }
        break // pixel data is the last thing we need
      }
      if (el.tag !== 'FFFEE00D' && el.tag !== 'FFFEE0DD') {
        if (!elements.has(el.tag)) elements.set(el.tag, { vr: el.vr, value: el.value })
      }
      offset = el.nextOffset
      if (offset <= 0 || offset > bytes.byteLength) break
    }
  }

  if (!hasPreamble && elements.size === 0 && !pixelData) {
    throw new Error('This does not look like a DICOM file (no DICM header or readable dataset).')
  }

  const get = (name) => elements.get(DICOM_TAGS[name])?.value
  const meta = {
    patientName: cleanName(get('patientName')),
    patientId: str(get('patientId')),
    patientBirthDate: formatDicomDate(str(get('patientBirthDate'))),
    patientSex: str(get('patientSex')),
    studyDate: formatDicomDate(str(get('studyDate'))),
    seriesDate: formatDicomDate(str(get('seriesDate'))),
    studyTime: formatDicomTime(str(get('studyTime'))),
    accessionNumber: str(get('accessionNumber')),
    modality: str(get('modality')),
    manufacturer: str(get('manufacturer')),
    manufacturerModelName: str(get('manufacturerModelName')),
    institutionName: str(get('institutionName')),
    studyDescription: str(get('studyDescription')),
    seriesDescription: str(get('seriesDescription')),
    bodyPartExamined: str(get('bodyPartExamined')),
    sliceThickness: num(get('sliceThickness')),
    patientPosition: str(get('patientPosition')),
    studyInstanceUid: str(get('studyInstanceUid')),
    seriesInstanceUid: str(get('seriesInstanceUid')),
    sopInstanceUid: str(get('sopInstanceUid')),
    studyId: str(get('studyId')),
    seriesNumber: num(get('seriesNumber')),
    instanceNumber: num(get('instanceNumber')),
    rows: num(get('rows')),
    columns: num(get('columns')),
    samplesPerPixel: num(get('samplesPerPixel')) ?? 1,
    photometricInterpretation: str(get('photometricInterpretation')) || 'MONOCHROME2',
    numberOfFrames: num(get('numberOfFrames')) ?? 1,
    bitsAllocated: num(get('bitsAllocated')),
    bitsStored: num(get('bitsStored')),
    highBit: num(get('highBit')),
    pixelRepresentation: num(get('pixelRepresentation')) ?? 0,
    planarConfiguration: num(get('planarConfiguration')) ?? 0,
    windowCenter: firstNum(get('windowCenter')),
    windowWidth: firstNum(get('windowWidth')),
    rescaleIntercept: firstNum(get('rescaleIntercept')) ?? 0,
    rescaleSlope: firstNum(get('rescaleSlope')) ?? 1,
    pixelSpacing: str(get('pixelSpacing')),
    sliceLocation: num(get('sliceLocation')),
    lossyImageCompression: str(get('lossyImageCompression')),
  }

  let unsupportedReason = null
  if (deflated) unsupportedReason = 'Deflated Explicit VR Little Endian is not previewed in the browser.'
  else if (!uncompressed) unsupportedReason = `Compressed transfer syntax (${transferSyntaxName(ts)}) is not decoded in the browser.`
  else if (!pixelData) unsupportedReason = 'This DICOM file has no pixel data (it may be a report or structured document).'
  else if (pixelData.encapsulated) unsupportedReason = 'Encapsulated (compressed) pixel data is not decoded in the browser.'
  else if (!meta.rows || !meta.columns || !meta.bitsAllocated) {
    unsupportedReason = 'Image dimensions or bit depth are missing, so no preview can be drawn.'
  } else if (![1, 8, 16].includes(meta.bitsAllocated)) {
    unsupportedReason = `${meta.bitsAllocated}-bit pixel data is not previewed in the browser.`
  } else if (![1, 3].includes(meta.samplesPerPixel)) {
    unsupportedReason = `${meta.samplesPerPixel} samples per pixel is not previewed in the browser.`
  } else if (meta.samplesPerPixel === 3 &&
    !['RGB', 'YBR_FULL', 'YBR_FULL_422'].includes(meta.photometricInterpretation)) {
    unsupportedReason = `${meta.photometricInterpretation} colour is not previewed in the browser.`
  }

  return {
    meta,
    elements,
    transferSyntaxUid: ts,
    transferSyntaxName: transferSyntaxName(ts),
    pixelData,
    previewSupported: !unsupportedReason,
    unsupportedReason,
    bytes,
  }
}

export function transferSyntaxName(uid) {
  const known = {
    ...UNCOMPRESSED_TRANSFER_SYNTAXES,
    '1.2.840.10008.1.2.1.99': 'Deflated Explicit VR Little Endian',
    '1.2.840.10008.1.2.4.50': 'JPEG Baseline (Process 1)',
    '1.2.840.10008.1.2.4.51': 'JPEG Extended (Process 2 & 4)',
    '1.2.840.10008.1.2.4.57': 'JPEG Lossless, Non-Hierarchical (Process 14)',
    '1.2.840.10008.1.2.4.70': 'JPEG Lossless, Non-Hierarchical, First-Order Prediction',
    '1.2.840.10008.1.2.4.80': 'JPEG-LS Lossless',
    '1.2.840.10008.1.2.4.81': 'JPEG-LS Lossy (Near-Lossless)',
    '1.2.840.10008.1.2.4.90': 'JPEG 2000 Lossless',
    '1.2.840.10008.1.2.4.91': 'JPEG 2000 Lossy',
    '1.2.840.10008.1.2.5': 'RLE Lossless',
    '1.2.840.10008.1.2.4.201': 'High Throughput JPEG 2000 Lossless',
    '1.2.840.10008.1.2.4.202': 'High Throughput JPEG 2000 Lossy',
    '1.2.840.10008.1.2.4.203': 'High Throughput JPEG 2000 Lossy (JPIP)',
  }
  return known[uid] || `Transfer syntax ${uid}`
}

function str(v) {
  if (v == null) return ''
  return String(v).trim()
}
function cleanName(v) {
  // PN: Family^Given^Middle^Prefix^Suffix, optionally =ideographic=phonetic.
  const s = str(v).split('=')[0]
  return s.split('^').filter(Boolean).join(' ').trim()
}
function num(v) {
  if (v == null || v === '') return null
  const n = Number(Array.isArray(v) ? v[0] : v)
  return Number.isFinite(n) ? n : null
}
function firstNum(v) {
  if (v == null || v === '') return null
  const first = String(Array.isArray(v) ? v[0] : v).split('\\')[0]
  const n = Number(first)
  return Number.isFinite(n) ? n : null
}
export function formatDicomDate(s) {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(s || '')
  return m ? `${m[1]}-${m[2]}-${m[3]}` : (s || '')
}
export function formatDicomTime(s) {
  const m = /^(\d{2})(\d{2})(\d{2})/.exec(s || '')
  return m ? `${m[1]}:${m[2]}:${m[3]}` : (s || '')
}

// --- element readers -------------------------------------------------------

function readExplicitElement(view, bytes, offset, littleEndian) {
  if (offset + 8 > bytes.byteLength) return null
  const group = view.getUint16(offset, littleEndian)
  const element = view.getUint16(offset + 2, littleEndian)
  const tag = tagKey(group, element)
  // Item / delimiter tags carry a 32-bit length with no VR.
  if (group === 0xfffe) {
    const length = view.getUint32(offset + 4, littleEndian)
    return finishElement(view, bytes, tag, 'UN', offset + 8, length, littleEndian)
  }
  const vr = String.fromCharCode(bytes[offset + 4], bytes[offset + 5])
  if (!/^[A-Z][A-Z]$/.test(vr)) return null
  let length
  let valueOffset
  if (LONG_VRS.has(vr)) {
    if (offset + 12 > bytes.byteLength) return null
    length = view.getUint32(offset + 8, littleEndian)
    valueOffset = offset + 12
  } else {
    length = view.getUint16(offset + 6, littleEndian)
    valueOffset = offset + 8
  }
  return finishElement(view, bytes, tag, vr, valueOffset, length, littleEndian)
}

function readImplicitElement(view, bytes, offset) {
  if (offset + 8 > bytes.byteLength) return null
  const group = view.getUint16(offset, true)
  const element = view.getUint16(offset + 2, true)
  const tag = tagKey(group, element)
  const length = view.getUint32(offset + 4, true)
  const vr = TAG_VR[tag] || 'UN'
  return finishElement(view, bytes, tag, vr, offset + 8, length, true)
}

function finishElement(view, bytes, tag, vr, valueOffset, length, littleEndian) {
  if (length === 0xffffffff) {
    // Undefined length: sequence or encapsulated pixel data. Skip to the
    // matching delimitation item so top-level parsing can continue.
    const nextOffset = tag === '7FE00010'
      ? bytes.byteLength
      : skipUndefinedLength(view, bytes, valueOffset, littleEndian)
    return { tag, vr, length, valueOffset, value: null, nextOffset }
  }
  const end = valueOffset + length
  if (end > bytes.byteLength) return null
  return {
    tag, vr, length, valueOffset,
    value: decodeValue(view, bytes, vr, valueOffset, length, littleEndian),
    nextOffset: end,
  }
}

function skipUndefinedLength(view, bytes, offset, littleEndian) {
  // Walk items; nested undefined-length items are skipped by scanning for
  // their delimitation. Good enough to step over sequences we do not read.
  let pos = offset
  let depth = 1
  while (pos + 8 <= bytes.byteLength) {
    const group = view.getUint16(pos, littleEndian)
    const element = view.getUint16(pos + 2, littleEndian)
    const length = view.getUint32(pos + 4, littleEndian)
    if (group === 0xfffe && element === 0xe0dd) { // sequence delimitation
      depth--
      pos += 8
      if (depth === 0) return pos
      continue
    }
    if (group === 0xfffe && element === 0xe00d) { pos += 8; continue } // item delimitation
    if (group === 0xfffe && element === 0xe000) { // item
      if (length === 0xffffffff) { depth++; pos += 8; continue }
      pos += 8 + length
      continue
    }
    // Unexpected content inside a sequence: stop rather than loop forever.
    return bytes.byteLength
  }
  return bytes.byteLength
}

function decodeValue(view, bytes, vr, offset, length, littleEndian) {
  if (length === 0) return ''
  switch (vr) {
    case 'US': return length >= 2 ? view.getUint16(offset, littleEndian) : null
    case 'SS': return length >= 2 ? view.getInt16(offset, littleEndian) : null
    case 'UL': return length >= 4 ? view.getUint32(offset, littleEndian) : null
    case 'SL': return length >= 4 ? view.getInt32(offset, littleEndian) : null
    case 'FL': return length >= 4 ? view.getFloat32(offset, littleEndian) : null
    case 'FD': return length >= 8 ? view.getFloat64(offset, littleEndian) : null
    case 'AT': return length >= 4
      ? tagKey(view.getUint16(offset, littleEndian), view.getUint16(offset + 2, littleEndian)) : null
    case 'OB': case 'OW': case 'OF': case 'UN': case 'SQ':
      return null // binary / sequence: not decoded as metadata
    default:
      return decodeText(bytes.subarray(offset, offset + length))
  }
}

// --- pixel rendering -------------------------------------------------------

/**
 * Draw the first frame into a canvas (scaled by CSS, canvas keeps native
 * resolution, capped for memory). Applies rescale slope/intercept and the
 * stored window center/width when present; otherwise auto-windows from the
 * frame's own min/max. MONOCHROME1 is inverted. Returns { width, height,
 * windowCenter, windowWidth, autoWindow } actually used.
 */
export function renderDicomFrame(parsed, canvas, options = {}) {
  const { meta, pixelData, bytes } = parsed
  if (!parsed.previewSupported) throw new Error(parsed.unsupportedReason || 'Preview unsupported.')
  const rows = meta.rows
  const cols = meta.columns
  if (rows > 8192 || cols > 8192 || rows * cols > 64 * 1024 * 1024) {
    throw new Error('This image is too large to preview safely in the browser.')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const littleEndian = parsed.transferSyntaxUid !== '1.2.840.10008.1.2.2'
  const samples = meta.samplesPerPixel
  const bitsAllocated = meta.bitsAllocated
  const bitsStored = meta.bitsStored || bitsAllocated
  const highBit = meta.highBit ?? (bitsStored - 1)
  const shift = Math.max(0, highBit - bitsStored + 1)
  const mask = bitsStored >= 32 ? 0xffffffff : (1 << bitsStored) - 1
  const signed = meta.pixelRepresentation === 1
  const frameIndex = Math.min(Math.max(0, options.frameIndex || 0),
    Math.max(0, (meta.numberOfFrames || 1) - 1))
  const pixelsPerFrame = rows * cols
  const valuesPerFrame = pixelsPerFrame * samples

  const readSample = (valueIndex) => {
    if (bitsAllocated === 1) {
      const byte = bytes[pixelData.offset + (valueIndex >> 3)]
      return (byte >> (valueIndex & 7)) & 1
    }
    const byteOffset = pixelData.offset + valueIndex * (bitsAllocated / 8)
    let raw = bitsAllocated === 8
      ? bytes[byteOffset]
      : view.getUint16(byteOffset, littleEndian)
    raw = (raw >> shift) & mask
    if (signed && bitsStored > 0 && (raw & (1 << (bitsStored - 1)))) {
      raw -= 1 << bitsStored
    }
    return raw
  }

  // First pass (grayscale): find the value range for auto-windowing.
  let min = Infinity
  let max = -Infinity
  const base = frameIndex * valuesPerFrame
  if (samples === 1) {
    for (let i = 0; i < pixelsPerFrame; i++) {
      const v = readSample(base + i) * meta.rescaleSlope + meta.rescaleIntercept
      if (v < min) min = v
      if (v > max) max = v
    }
  }
  let center = options.windowCenter ?? meta.windowCenter
  let width = options.windowWidth ?? meta.windowWidth
  let autoWindow = false
  if (samples === 1 && (center == null || width == null || width <= 0)) {
    center = (min + max) / 2
    width = Math.max(1, max - min)
    autoWindow = true
  }

  canvas.width = cols
  canvas.height = rows
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(cols, rows)
  const out = image.data
  const invert = meta.photometricInterpretation === 'MONOCHROME1'
  const planar = meta.planarConfiguration === 1 && samples === 3

  for (let i = 0; i < pixelsPerFrame; i++) {
    const o = i * 4
    if (samples === 1) {
      const v = readSample(base + i) * meta.rescaleSlope + meta.rescaleIntercept
      let g = Math.round(((v - (center - width / 2)) / width) * 255)
      g = g < 0 ? 0 : g > 255 ? 255 : g
      if (invert) g = 255 - g
      out[o] = g; out[o + 1] = g; out[o + 2] = g; out[o + 3] = 255
    } else {
      const idx = planar
        ? [base + i, base + pixelsPerFrame + i, base + 2 * pixelsPerFrame + i]
        : [base + i * 3, base + i * 3 + 1, base + i * 3 + 2]
      let [r, g, b] = idx.map(readSample)
      const scale = bitsStored > 8 ? 255 / mask : 1
      r *= scale; g *= scale; b *= scale
      if (meta.photometricInterpretation.startsWith('YBR')) {
        const y = r, cb = g - 128, cr = b - 128
        r = y + 1.402 * cr
        g = y - 0.34414 * cb - 0.71414 * cr
        b = y + 1.772 * cb
      }
      out[o] = clamp255(r); out[o + 1] = clamp255(g); out[o + 2] = clamp255(b); out[o + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return { width: cols, height: rows, windowCenter: center, windowWidth: width, autoWindow, frameIndex }
}

function clamp255(v) { return v < 0 ? 0 : v > 255 ? 255 : Math.round(v) }

/** True for files we should try to parse as DICOM (name or MIME type). */
export function isDicomFile(file) {
  if (!file) return false
  if (/\.(dcm|dicom)$/i.test(file.name || '')) return true
  return file.type === 'application/dicom'
}
