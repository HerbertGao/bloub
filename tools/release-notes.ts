import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import pkg from '../package.json' with { type: 'json' }

function releaseNotes(changelog: string, version: string) {
  let notes: string | undefined

  for (const section of changelog.split(/^##[ \t]+/m).slice(1)) {
    const [heading, ...body] = section.split(/\r?\n/)

    if (heading?.trim() === version) {
      assert(notes === undefined, `Duplicate "## ${version}" in CHANGELOG.md`)
      notes = body.join('\n').trim()
    }
  }

  assert(notes, `Add release notes under "## ${version}" in CHANGELOG.md`)
  return notes
}

if (import.meta.main) {
  const changelog = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8')
  console.log(releaseNotes(changelog, pkg.version))
}

export { releaseNotes }
