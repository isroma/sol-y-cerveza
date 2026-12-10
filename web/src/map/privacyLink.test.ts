import { describe, expect, it } from 'vitest'
import { PRIVACY_URL, privacyLink } from './privacyLink.ts'

describe('privacyLink', () => {
  it('opens the page in the same tab on the website', () => {
    expect(privacyLink(false)).toEqual({ href: './privacidad.html' })
  })

  it('opens the live page in the system browser in the apps', () => {
    expect(privacyLink(true)).toEqual({
      href: PRIVACY_URL,
      target: '_blank',
      rel: 'noreferrer',
    })
  })
})
