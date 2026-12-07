/**
 * License helper functions.
 *
 * Handles welcome license creation and sending the welcome email on email verification.
 */
import type { Payload, PayloadRequest } from 'payload'

type PurchaseWelcomeEmailArgs = {
  email: string
  generatedPassword?: string | null
  externalOrderId: string
  applicationName: string
  variantName?: string | null
}

const PURCHASE_DOWNLOADS_URL = 'https://mxbeats.com/downloads'
const PURCHASE_USER_PANEL_URL = 'https://mxbeats.com/user-panel/'
const PURCHASE_SIGN_IN_URL = 'https://mxbeats.com/sign-in'

function renderTemplate(template: string, variables: Record<string, string>) {
  return Object.entries(variables).reduce((result, [key, value]) => {
    return result.replaceAll(`{{${key}}}`, value)
  }, template)
}

function cleanupRenderedPurchaseEmail(template: string) {
  return template
    .replace(/^Purchased variant:\s*$/gm, '')
    .replace(/<p>\s*Purchased variant:\s*<strong>\s*<\/strong>\s*<\/p>/g, '')
    .replace(/\n{3,}/g, '\n\n')
}

/**
 * Get all licenses for a user (for the user panel).
 */
async function getUserLicenses(payload: Payload, userId: number) {
  const { docs } = await payload.find({
    collection: 'licenses',
    where: { user: { equals: userId } },
    depth: 2,
    limit: 999,
    overrideAccess: true,
    select: {
      product: true,
      productVariants: true,
      validTill: true,
      versionFrom: true,
      versionTo: true,
      active: true,
      trial: true,
      createdAt: true,
      info: true,
    },
  })
  return docs
}

/**
 * Create welcome licenses for a newly verified user and send the welcome email.
 *
 * Creates licenses only when no match exists for the product and exact set of
 * variants. Inactive and expired matches also prevent creation.
 */
async function createWelcomeLicenses(
  payload: Payload,
  user: { id: number; email: string },
  req?: PayloadRequest,
) {
  // 1. Fetch welcome license templates
  const { docs: welcomeLicenses } = await payload.find({
    collection: 'welcome-licenses',
    depth: 0,
    limit: 999,
    overrideAccess: true,
    req,
  })

  if (welcomeLicenses.length === 0) return

  // 2. Create a license for each template
  for (const wl of welcomeLicenses) {
    const productId = typeof wl.product === 'number' ? wl.product : wl.product.id
    const variantIds = (wl.productVariants ?? []).map((variant) =>
      typeof variant === 'number' ? variant : variant.id,
    )
    const templateVariants = new Set(variantIds)

    const { docs: existingLicenses } = await payload.find({
      collection: 'licenses',
      where: {
        and: [{ user: { equals: user.id } }, { product: { equals: productId } }],
      },
      depth: 0,
      pagination: false,
      overrideAccess: true,
      select: { productVariants: true },
      req,
    })

    const alreadyExists = existingLicenses.some((license) => {
      const existingVariants = new Set(
        (license.productVariants ?? []).map((variant) =>
          typeof variant === 'number' ? variant : variant.id,
        ),
      )
      return (
        existingVariants.size === templateVariants.size &&
        [...existingVariants].every((id) => templateVariants.has(id))
      )
    })
    if (alreadyExists) continue

    let validTill: string | undefined
    if (wl.daysValid && wl.daysValid > 0) {
      const date = new Date()
      date.setDate(date.getDate() + wl.daysValid)
      validTill = date.toISOString()
    }

    await payload.create({
      collection: 'licenses',
      data: {
        user: user.id,
        product: productId,
        info: wl.info ?? undefined,
        validTill: validTill ?? null,
        maxInstallations: wl.maxInstallations,
        versionFrom: wl.versionFrom,
        versionTo: wl.versionTo,
        active: true,
        productVariants: variantIds,
      },
      overrideAccess: true,
      req,
    })
  }

  // 3. Send welcome email
  const welcomeEmail = await payload.findGlobal({
    slug: 'register-welcome-email',
    overrideAccess: true,
    req,
  })

  if (welcomeEmail) {
    try {
      await payload.sendEmail({
        to: user.email,
        subject: welcomeEmail.subject,
        text: welcomeEmail.text,
        html: welcomeEmail.html,
      })
    } catch (err) {
      console.error('Failed to send welcome email:', err)
    }
  }
}

async function sendPurchaseWelcomeEmail(payload: Payload, args: PurchaseWelcomeEmailArgs) {
  try {
    const purchaseWelcomeEmail = await payload.findGlobal({
      slug: 'purchase-welcome-email',
      overrideAccess: true,
    })

    if (!purchaseWelcomeEmail) {
      console.warn('Purchase welcome email global (purchase-welcome-email) not found in database.')
      return
    }

    const variables = {
      applicationName: args.applicationName,
      variantName: args.variantName || '',
      loginEmail: args.email,
      loginPassword:
        args.generatedPassword ||
        'Use your existing MXbeats password (no new password was generated).',
      externalOrderId: args.externalOrderId,
      downloadsUrl: PURCHASE_DOWNLOADS_URL,
      userPanelUrl: PURCHASE_USER_PANEL_URL,
      signInUrl: PURCHASE_SIGN_IN_URL,
      accountSecurityNotice: `Open ${PURCHASE_USER_PANEL_URL} and change your password in My Account as soon as possible.`,
    }

    await payload.sendEmail({
      to: args.email,
      subject: cleanupRenderedPurchaseEmail(
        renderTemplate(purchaseWelcomeEmail.subject, variables),
      ),
      text: cleanupRenderedPurchaseEmail(renderTemplate(purchaseWelcomeEmail.text, variables)),
      html: cleanupRenderedPurchaseEmail(renderTemplate(purchaseWelcomeEmail.html, variables)),
    })
  } catch (err) {
    console.error('Failed to send purchase welcome email:', err)
  }
}

export { getUserLicenses, createWelcomeLicenses, sendPurchaseWelcomeEmail }
