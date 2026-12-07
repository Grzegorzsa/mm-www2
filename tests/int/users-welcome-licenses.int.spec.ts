import { describe, expect, it, vi } from 'vitest'
import type { Payload, PayloadRequest } from 'payload'
import { Users } from '@/collections/Users'
import { createWelcomeLicenses } from '@/lib/licenseHelper'

function createPayloadMock() {
  return {
    find: vi.fn().mockResolvedValue({
      docs: [
        {
          product: { id: 10 },
          productVariants: [{ id: 20 }],
          maxInstallations: 2,
          versionFrom: 1,
          versionTo: 2,
        },
      ],
    }),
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
})
