// ============================================================================
// DICOM preview — parses the file in the browser (src/lib/dicom.js) from the
// private signed URL or the local File queued for upload. Uncompressed
// transfer syntaxes render to a canvas with window/level controls;
// compressed or otherwise unsupported files degrade to a metadata card with
// a download link. Nothing is sent anywhere new: the bytes come from the
// same private Storage object the signed URL already authorised.
// ============================================================================
import { useEffect, useRef, useState } from 'react'
import { parseDicom, renderDicomFrame, type ParsedDicom } from '../lib/dicom'
import { Badge, isDisplayableImage, isDicomImage } from './ui'

type Props = {
  /** images row (file_path, file_format, signed_url / data_url) */
  img?: any
  /** local file queued for upload (technician preview before storing) */
  file?: File
  fileName?: string
  /** staff see identifiers from the header; patients see exam-level facts */
  audience?: 'staff' | 'patient'
  compact?: boolean
}

function MetaRows({ parsed, audience }: { parsed: ParsedDicom; audience: 'staff' | 'patient' }) {
  const m = parsed.meta
  const rows: [string, any][] = []
  const add = (label: string, value: any) => {
    if (value !== '' && value != null) rows.push([label, value])
  }
  if (audience === 'staff') {
    add('Patient', m.patientName)
    add('Patient ID', m.patientId)
    add('Birth date', m.patientBirthDate)
    add('Sex', m.patientSex)
    add('Accession', m.accessionNumber)
  }
  add('Modality', m.modality)
  add('Study', m.studyDescription)
  add('Series', m.seriesDescription)
  add('Body part', m.bodyPartExamined)
  add('Study date', [m.studyDate, m.studyTime].filter(Boolean).join(' '))
  if (audience === 'staff') {
    add('Series / instance', [m.seriesNumber, m.instanceNumber]
      .filter((v: any) => v != null).join(' / '))
    add('Manufacturer', [m.manufacturer, m.manufacturerModelName].filter(Boolean).join(' '))
    add('Institution', m.institutionName)
    add('Slice thickness', m.sliceThickness != null ? `${m.sliceThickness} mm` : '')
    add('Pixel spacing', m.pixelSpacing ? `${String(m.pixelSpacing).replace('\\', ' × ')} mm` : '')
    add('Transfer syntax', parsed.transferSyntaxName)
  }
  add('Image', m.rows && m.columns
    ? `${m.columns} × ${m.rows}${m.numberOfFrames > 1 ? ` · ${m.numberOfFrames} frames` : ''}` : '')
  if (!rows.length) return null
  return (
    <dl className="mt-2 space-y-1 text-xs">
      {rows.map(([label, value]) => (
        <div key={label} className="flex gap-2">
          <dt className="w-28 shrink-0 font-semibold text-slate-400">{label}</dt>
          <dd className="min-w-0 break-words text-slate-700">{String(value)}</dd>
        </div>
      ))}
    </dl>
  )
}

export function DicomViewer({ img, file, fileName, audience = 'staff', compact = false }: Props) {
  const name = fileName || file?.name || img?.file_path || 'DICOM file'
  const downloadUrl = img?.signed_url || ''
  const [parsed, setParsed] = useState<ParsedDicom | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [frame, setFrame] = useState(0)
  const [win, setWin] = useState<{ center: number; width: number } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let live = true
    setLoading(true); setError(''); setParsed(null); setFrame(0); setWin(null)
    const load = async () => {
      let buffer: ArrayBuffer
      if (file) buffer = await file.arrayBuffer()
      else if (downloadUrl) {
        const res = await fetch(downloadUrl)
        if (!res.ok) throw new Error(`Could not load the DICOM file (${res.status}).`)
        buffer = await res.arrayBuffer()
      } else {
        // Seeded/demo rows name a DICOM file that was never uploaded:
        // show the record without pretending a preview exists.
        return null
      }
      return parseDicom(buffer)
    }
    load()
      .then(p => { if (live) { setParsed(p); setLoading(false) } })
      .catch((e: any) => { if (live) { setError(e?.message ?? 'Could not read this DICOM file.'); setLoading(false) } })
    return () => { live = false }
  }, [file, downloadUrl])

  useEffect(() => {
    if (!parsed?.previewSupported || !canvasRef.current) return
    try {
      const used = renderDicomFrame(parsed, canvasRef.current, {
        frameIndex: frame,
        windowCenter: win?.center,
        windowWidth: win?.width,
      })
      if (!win && parsed.meta.samplesPerPixel === 1) {
        setWin({ center: Math.round(used.windowCenter), width: Math.max(1, Math.round(used.windowWidth)) })
      }
    } catch (e: any) {
      setError(e?.message ?? 'Could not draw this DICOM image.')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed, frame, win?.center, win?.width])

  const frames = parsed?.meta.numberOfFrames ?? 1
  const grayscale = parsed?.meta.samplesPerPixel === 1

  return (
    <figure className={`${compact ? 'w-64' : 'w-full max-w-md flex-1 basis-64'} rounded-2xl border border-slate-200 bg-white p-3`}>
      <div className="flex items-center gap-2">
        <Badge tone="teal">DICOM</Badge>
        <span className="min-w-0 truncate text-xs font-medium text-slate-600" title={name}>{name}</span>
        {downloadUrl && (
          <a href={downloadUrl} download={name.split('/').pop()}
            className="ml-auto shrink-0 text-xs font-semibold text-[#1d4ed8] hover:underline">
            Download
          </a>
        )}
      </div>

      {loading && <p className="mt-3 text-sm text-slate-500">Reading DICOM header…</p>}

      {!loading && !error && !parsed && (
        <p className="mt-3 text-xs text-slate-500">
          DICOM record only — no file was uploaded for this entry, so there is
          no header or preview to show.
        </p>
      )}

      {!loading && error && (
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {error}{downloadUrl ? ' You can still download the original file.' : ''}
        </p>
      )}

      {!loading && parsed && (
        <>
          {parsed.previewSupported ? (
            <canvas ref={canvasRef} role="img"
              aria-label={`DICOM preview of ${name}`}
              className="mt-3 max-h-80 w-full rounded-xl bg-black object-contain" />
          ) : (
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Preview not available: {parsed.unsupportedReason}
              {downloadUrl ? ' Download the original to open it in a DICOM viewer.' : ''}
            </p>
          )}

          {parsed.previewSupported && frames > 1 && (
            <label className="mt-2 block text-xs font-medium text-slate-600">
              Frame {frame + 1} / {frames}
              <input type="range" min={0} max={frames - 1} value={frame}
                className="w-full" aria-label="DICOM frame"
                onChange={e => setFrame(Number(e.target.value))} />
            </label>
          )}

          {parsed.previewSupported && grayscale && win && (
            <div className="mt-2 grid grid-cols-2 gap-3 text-xs font-medium text-slate-600">
              <label>
                Window centre {win.center}
                <input type="range" className="w-full" aria-label="Window centre"
                  min={win.center - Math.max(100, win.width)} max={win.center + Math.max(100, win.width)}
                  value={win.center}
                  onChange={e => setWin(w => w && { ...w, center: Number(e.target.value) })} />
              </label>
              <label>
                Window width {win.width}
                <input type="range" className="w-full" aria-label="Window width"
                  min={1} max={Math.max(200, win.width * 3)} value={win.width}
                  onChange={e => setWin(w => w && { ...w, width: Math.max(1, Number(e.target.value)) })} />
              </label>
            </div>
          )}

          <MetaRows parsed={parsed} audience={audience} />
          <p className="mt-2 text-[11px] italic text-slate-400">
            Preview only — not for diagnosis. The signed doctor report is the medical result.
          </p>
        </>
      )}
    </figure>
  )
}

/**
 * One study image in any gallery: raster uploads render inline, DICOM files
 * get the viewer above, anything else stays a labelled chip.
 */
export function StudyImage({ img, audience = 'staff' }: { img: any; audience?: 'staff' | 'patient' }) {
  if (isDicomImage(img)) return <DicomViewer img={img} audience={audience} />
  if (isDisplayableImage(img) && (img.signed_url || img.data_url)) {
    return (
      <figure className="w-36">
        <img src={img.data_url || img.signed_url} alt={img.file_path}
          className="h-28 w-36 rounded-xl border border-slate-200 object-cover" />
        <figcaption className="mt-1 truncate text-xs text-slate-500" title={img.file_path}>
          {img.file_path}
        </figcaption>
      </figure>
    )
  }
  return (
    <span className="inline-flex h-fit items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
      <Badge tone="teal">{img.file_format || 'IMG'}</Badge>
      <span className="break-all">{img.file_path}</span>
      {img.signed_url && (
        <a href={img.signed_url} download={String(img.file_path).split('/').pop()}
          className="shrink-0 font-semibold text-[#1d4ed8] hover:underline">Download</a>
      )}
    </span>
  )
}
