// Production JPGs are stored in Git as base64 text (*.jpg.b64) because the
// GitHub snapshot push only carries UTF-8. This prebuild step decodes them
// back to real .jpg files so ANY deploy (Git or local folder) has images.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = 'public'
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)])
let decoded = 0
for (const file of walk(root).filter(f => f.endsWith('.jpg.b64'))) {
  const out = file.slice(0, -4)
  const bytes = Buffer.from(readFileSync(file, 'utf8').trim(), 'base64')
  if (!existsSync(out) || !readFileSync(out).equals(bytes)) {
    writeFileSync(out, bytes); decoded++
  }
  console.log(`image ${out} (${bytes.length} bytes)`)
}
console.log(`decode-images: ${decoded} written, all JPGs present`)
