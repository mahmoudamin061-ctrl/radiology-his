// Deploy safeguard: production JPGs live in public/images/ but are NOT in
// Git (the GitHub connector pushes UTF-8 only), so a Git-only deploy loses
// them (404). Run before/after build; fails loudly if any image is missing.
// Usage: node scripts/check-images.mjs [root]   (default: public)
//        node scripts/check-images.mjs dist     (checks dist/images/…)
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = process.argv[2] || 'public'
const required = [
  'images/hero-ct.jpg', 'images/mri-room.jpg', 'images/ultrasound.jpg',
  'images/xray-room.jpg', 'images/doctor-reading.jpg',
  'images/ct-room.jpg', 'images/mri-suite.jpg',
  'images/ultrasound-room.jpg', 'images/xray-suite.jpg',
  'images/team/mahmoud.jpg', 'images/team/omar.jpg',
  'images/team/abdelrahman.jpg',
]
let bad = 0
for (const rel of required) {
  const file = join(root, rel)
  if (!existsSync(file)) { console.error(`MISSING ${file}`); bad++; continue }
  const head = readFileSync(file).subarray(0, 3)
  const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff
  if (!isJpeg || statSync(file).size === 0) {
    console.error(`NOT A JPEG ${file}`); bad++
  } else console.log(`OK ${file} (${statSync(file).size} bytes)`)
}
if (bad) {
  console.error(`\ncheck-images: ${bad} image(s) missing/invalid under ${root}/ — ` +
    'deploy from the local folder including public/images/, NOT Git alone.')
  process.exit(1)
}
console.log(`\ncheck-images: all ${required.length} production JPGs present under ${root}/`)
