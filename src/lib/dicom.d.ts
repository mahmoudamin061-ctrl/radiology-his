export const UNCOMPRESSED_TRANSFER_SYNTAXES: Record<string, string>
export const DICOM_TAGS: Record<string, string>
export type DicomMeta = Record<string, any>
export type ParsedDicom = {
  meta: DicomMeta
  elements: Map<string, { vr: string; value: any }>
  transferSyntaxUid: string
  transferSyntaxName: string
  pixelData: { offset: number; length: number; encapsulated: boolean } | null
  previewSupported: boolean
  unsupportedReason: string | null
  bytes: Uint8Array
}
export function parseDicom(arrayBuffer: ArrayBuffer): ParsedDicom
export function transferSyntaxName(uid: string): string
export function formatDicomDate(s: string): string
export function formatDicomTime(s: string): string
export function renderDicomFrame(
  parsed: ParsedDicom,
  canvas: HTMLCanvasElement,
  options?: { frameIndex?: number; windowCenter?: number; windowWidth?: number },
): { width: number; height: number; windowCenter: number; windowWidth: number; autoWindow: boolean; frameIndex: number }
export function isDicomFile(file: File | { name?: string; type?: string }): boolean
