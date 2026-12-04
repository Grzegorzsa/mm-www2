import { describe, expect, it, vi } from 'vitest'
import type { Payload } from 'payload'
import { getMaxInstallations } from '@/lib/installationsHelper'

function asPayload(find: ReturnType<typeof vi.fn>): Payload {
  return { find } as unknown as Payload
}

describe('getMaxInstallations', () => {
  it('uses the highest maxInstallations value from valid licenses', async () => {
    const find = vi.fn().mockResolvedValue({
      docs: [{ maxInstallations: 2 }, { maxInstallations: 5 }],
    })

    await expect(getMaxInstallations(asPayload(find), 42, 'product-uid', 1)).resolves.toBe(5)
  })

  it('returns null when the user has no valid licenses for the requested version', async () => {
    const find = vi.fn().mockResolvedValue({ docs: [] })

    await expect(getMaxInstallations(asPayload(find), 42, 'product-uid', 1)).resolves.toBeNull()
  })

  it('defaults missing license limits to 2', async () => {
    const find = vi.fn().mockResolvedValue({
      docs: [{ maxInstallations: null }],
    })

    await expect(getMaxInstallations(asPayload(find), 42, 'product-uid', 1)).resolves.toBe(2)
  })
})
