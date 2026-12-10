// Copies the version in web/package.json into the iOS project's MARKETING_VERSION.
// `npm version` runs it (the "version" script); Android reads package.json itself.
// See docs/mobile.md#versions.
import { readFileSync, writeFileSync } from 'node:fs'

const pbxproj = new URL(
  '../ios/App/App.xcodeproj/project.pbxproj',
  import.meta.url,
)
const { version } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
)

const project = readFileSync(pbxproj, 'utf8')
writeFileSync(
  pbxproj,
  project.replace(
    /MARKETING_VERSION = [^;]+;/g,
    `MARKETING_VERSION = ${version};`,
  ),
)
