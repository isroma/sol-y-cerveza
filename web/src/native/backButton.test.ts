import { describe, expect, it, vi } from 'vitest'
import { handleBack, pushBack } from './backButton.ts'

describe('the back button stack', () => {
  it('closes the most recently opened first, and reports when nothing is open', () => {
    const closeCard = vi.fn()
    const closeBack = vi.fn()
    const removeCard = pushBack(closeCard)
    const removeBack = pushBack(closeBack)

    expect(handleBack()).toBe(true)
    expect(closeBack).toHaveBeenCalledOnce()
    expect(closeCard).not.toHaveBeenCalled()

    removeBack()
    expect(handleBack()).toBe(true)
    expect(closeCard).toHaveBeenCalledOnce()

    removeCard()
    expect(handleBack()).toBe(false)
  })

  it('removes only its own handler', () => {
    const first = vi.fn()
    const second = vi.fn()
    const removeFirst = pushBack(first)
    const removeSecond = pushBack(second)
    removeFirst()
    handleBack()
    expect(second).toHaveBeenCalledOnce()
    expect(first).not.toHaveBeenCalled()
    removeSecond()
  })
})
