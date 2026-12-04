import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import DownloadsPage from '@/app/(frontend)/downloads/DownloadsPage'

const { findGlobal, getSessionUser } = vi.hoisted(() => ({
  findGlobal: vi.fn(),
  getSessionUser: vi.fn(),
}))

vi.mock('payload', () => ({ getPayload: vi.fn(async () => ({ findGlobal })) }))
vi.mock('@/payload.config', () => ({ default: {} }))
vi.mock('@/lib/session', () => ({ getSessionUser }))

const publicFile = {
  description: 'Public download',
  fileName: 'public.zip',
  size: '1 MB',
  url: '/public.zip',
}
const restrictedFile = {
  description: 'Restricted download',
  fileName: 'restricted.zip',
  size: '1 MB',
  url: '/restricted.zip',
  loggedUser: true,
}

describe('Downloads page', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    getSessionUser.mockResolvedValue(null)
  })

  it('informs visitors when downloads are hidden and links to sign-in and registration', async () => {
    findGlobal.mockResolvedValue({
      downloads: [{ title: 'Downloads', files: [publicFile, restrictedFile] }],
    })

    const html = renderToStaticMarkup(await DownloadsPage())

    expect(html).toContain('Some downloads are available to registered users only.')
    expect(html).toContain('href="/sign-in"')
    expect(html).toContain('href="/sign-up"')
    expect(html).toContain('Public download')
    expect(html).not.toContain('Restricted download')
  })

  it('shows restricted downloads without the notice to signed-in users', async () => {
    getSessionUser.mockResolvedValue({ id: 1 })
    findGlobal.mockResolvedValue({
      downloads: [{ title: 'Downloads', files: [restrictedFile] }],
    })

    const html = renderToStaticMarkup(await DownloadsPage())

    expect(html).toContain('Restricted download')
    expect(html).not.toContain('Some downloads are available to registered users only.')
  })

  it('does not show the notice when no downloads are restricted', async () => {
    findGlobal.mockResolvedValue({
      downloads: [{ title: 'Downloads', files: [publicFile] }],
    })

    const html = renderToStaticMarkup(await DownloadsPage())

    expect(html).not.toContain('Some downloads are available to registered users only.')
  })
})
