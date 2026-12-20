import { expect, it } from 'vitest'
import { releaseNotes } from './release-notes'

const stable = '### Fixed\n\n- Keep the avatar visible.'
const changelog = `## Unreleased
Work in progress.

## 1.2.0
${stable}

## 1.2.0-rc.1
First candidate.`

it('keeps Markdown and stops at the next version', () => {
  expect(releaseNotes(changelog, '1.2.0')).toBe(stable)
})

it('reads a release candidate through the end of the file', () => {
  expect(releaseNotes(changelog.replaceAll('\n', '\r\n'), '1.2.0-rc.1')).toBe('First candidate.')
})

it.each([
  ['missing', '## 1.0.0-rc.1\nPreview'],
  ['empty', '## 1.0.0\n  \n## 0.9.0\nEarlier release'],
  ['duplicate', '## 1.0.0\nFirst\n## 1.0.0\nSecond'],
])('rejects %s release notes', (_, text) => {
  expect(() => releaseNotes(text, '1.0.0')).toThrow('## 1.0.0')
})
