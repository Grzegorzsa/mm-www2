import { describe, expect, it, vi } from 'vitest'
import type { Payload, PayloadRequest } from 'payload'
import { Users } from '@/collections/Users'
import { createWelcomeLicenses } from '@/lib/licenseHelper'

type MockLicense = {
  product?: number
  productVariants?: number[] | null
  maxInstallations?: number
  versionFrom?: number
  versionTo?: number
  active?: boolean
}

function createPayloadMock() {
  return {
    find: vi.fn(async ({ collection }: { collection: string }): Promise<{ docs: MockLicense[] }> => ({
      docs:
        collection === 'welcome-licenses'
          ? [
              {
                product: 10,
                productVariants: [20],
                maxInstallations: 2,
                versionFrom: 1,
                versionTo: 2,
              },
            ]
          : [],
    })),
    create: vi.fn().mockResolvedValue({}),
    findGlobal: vi.fn().mockResolvedValue({
      subject: 'Welcome',
      text: 'Welcome',
      html: '<p>Welcome</p>',
    }),
    sendEmail: vi.fn().mockResolvedValue({}),
  }
}

describe('welcome licenses on user verification', () => {
  it.each(['create', 'update'] as const)(
    'uses the user transaction for nested database operations on %s',
    async (operation) => {
      const mock = createPayloadMock()
      const payload = mock as unknown as Payload
      const req = { payload, context: {}, transactionID: 'test-transaction' } as PayloadRequest
      const hook = Users.hooks?.afterChange?.[0]
      if (!hook) throw new Error('Users afterChange hook is missing')

      await hook({
        doc: { id: 47, email: 'user@example.com', _verified: true },
        previousDoc: { _verified: false },
        operation,
        req,
      } as Parameters<typeof hook>[0])

      expect(mock.find).toHaveBeenCalledWith(
        expect.objectContaining({ collection: 'welcome-licenses', req }),
      )
      expect(mock.find).toHaveBeenCalledWith(
        expect.objectContaining({
          collection: 'licenses',
          where: { and: [{ user: { equals: 47 } }, { product: { equals: 10 } }] },
          pagination: false,
          req,
        }),
      )
      expect(mock.create).toHaveBeenCalledWith(
        expect.objectContaining({
          collection: 'licenses',
          data: expect.objectContaining({ user: 47, product: 10, productVariants: [20] }),
          req,
        }),
      )
      expect(mock.findGlobal).toHaveBeenCalledWith(
        expect.objectContaining({ slug: 'register-welcome-email', req }),
      )
    },
  )

  it('propagates license creation failures so the user update can roll back', async () => {
    const mock = createPayloadMock()
    mock.create.mockRejectedValue(new Error('License creation failed'))
    const payload = mock as unknown as Payload
    const req = { payload, context: {} } as PayloadRequest
    const hook = Users.hooks?.afterChange?.[0]
    if (!hook) throw new Error('Users afterChange hook is missing')

    await expect(
      hook({
        doc: { id: 47, email: 'user@example.com', _verified: true },
        previousDoc: { _verified: false },
        operation: 'update',
        req,
      } as Parameters<typeof hook>[0]),
    ).rejects.toThrow('License creation failed')
    expect(mock.sendEmail).not.toHaveBeenCalled()
  })

  it('propagates welcome email template database failures', async () => {
    const mock = createPayloadMock()
    mock.findGlobal.mockRejectedValue(new Error('Template lookup failed'))
    const payload = mock as unknown as Payload
    const req = { payload, context: {} } as PayloadRequest

    await expect(
      createWelcomeLicenses(payload, { id: 47, email: 'user@example.com' }, req),
    ).rejects.toThrow('Template lookup failed')
    expect(mock.sendEmail).not.toHaveBeenCalled()
  })

  it('does not create welcome licenses for an already verified user or a purchase', async () => {
    const mock = createPayloadMock()
    const payload = mock as unknown as Payload
    const hook = Users.hooks?.afterChange?.[0]
    if (!hook) throw new Error('Users afterChange hook is missing')

    for (const { previousVerified, context } of [
      { previousVerified: true, context: {} },
      { previousVerified: false, context: { preventWelcomeLicenses: true } },
    ]) {
      await hook({
        doc: { id: 47, email: 'user@example.com', _verified: true },
        previousDoc: { _verified: previousVerified },
        operation: 'update',
        req: { payload, context } as PayloadRequest,
      } as Parameters<typeof hook>[0])
    }

    expect(mock.find).not.toHaveBeenCalled()
    expect(mock.create).not.toHaveBeenCalled()
  })

  it('still supports verification outside a user hook', async () => {
    const mock = createPayloadMock()
    await createWelcomeLicenses(mock as unknown as Payload, {
      id: 47,
      email: 'user@example.com',
    })

    expect(mock.create).toHaveBeenCalledOnce()
    expect(mock.sendEmail).toHaveBeenCalledOnce()
  })

  it('does not duplicate a license on repeated verification, including inactive licenses', async () => {
    const mock = createPayloadMock()
    const existingLicenses: Array<{ productVariants: number[]; active: boolean }> = []
    const findTemplates = mock.find.getMockImplementation()
    if (!findTemplates) throw new Error('Find mock is missing')
    mock.find.mockImplementation(async (args) => {
      if (args.collection === 'licenses') return { docs: existingLicenses }
      return findTemplates(args)
    })
    mock.create.mockImplementation(async () => {
      existingLicenses.push({ productVariants: [20], active: false })
      return {}
    })
    const payload = mock as unknown as Payload
    const user = { id: 47, email: 'user@example.com' }

    await createWelcomeLicenses(payload, user)
    await createWelcomeLicenses(payload, user)

    expect(mock.create).toHaveBeenCalledOnce()
  })

  it.each([
    { existing: [20], expectedCreates: 0 },
    { existing: [20, 21], expectedCreates: 1 },
    { existing: [21], expectedCreates: 1 },
    { existing: [], expectedCreates: 1 },
  ])('compares the complete variant set: $existing', async ({ existing, expectedCreates }) => {
    const mock = createPayloadMock()
    const findTemplates = mock.find.getMockImplementation()
    if (!findTemplates) throw new Error('Find mock is missing')
    mock.find.mockImplementation(async (args) => {
      if (args.collection === 'licenses') {
        return { docs: [{ productVariants: existing }] }
      }
      return findTemplates(args)
    })

    await createWelcomeLicenses(mock as unknown as Payload, {
      id: 47,
      email: 'user@example.com',
    })

    expect(mock.create).toHaveBeenCalledTimes(expectedCreates)
  })

  it('matches empty variant sets and ignores variant order', async () => {
    const mock = createPayloadMock()
    mock.find.mockImplementation(async ({ collection }) => {
      if (collection === 'welcome-licenses') {
        return {
          docs: [
            { product: 10, productVariants: [20, 21], versionFrom: 1, versionTo: 2 },
            { product: 11, productVariants: [], versionFrom: 1, versionTo: 2 },
          ],
        }
      }
      return { docs: [{ productVariants: [21, 20] }, { productVariants: null }] }
    })

    await createWelcomeLicenses(mock as unknown as Payload, {
      id: 47,
      email: 'user@example.com',
    })

    expect(mock.create).not.toHaveBeenCalled()
  })
})
