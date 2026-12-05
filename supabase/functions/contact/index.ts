// Receives the portfolio contact form and emails it to the site owner through Resend.

// Only these sites may call this function. Add your real address when you deploy.
const ALLOWED_ORIGINS = new Set(['http://localhost:5173', 'http://127.0.0.1:5173'])

// Must match the list in src/components/ContactForm.tsx.
const SUBJECTS = ['Project Inquiry', 'Collaboration', 'Job Opportunity', 'General Question', 'Other']
const LIMITS = { name: 100, email: 254, message: 2000 }
const MIN_MESSAGE = 10
const MAX_BODY_CHARS = 10_000
const RATE_WINDOW_MS = 10 * 60 * 1000
const RATE_MAX = 3 // messages per visitor address per window
const FROM = 'Portfolio Contact <onboarding@resend.dev>'
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Best-effort limit kept in memory. It resets when the function restarts.
const recent = new Map<string, number[]>()

function tooMany(ip: string): boolean {
  const now = Date.now()
  const times = (recent.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS)
  const blocked = times.length >= RATE_MAX
  if (!blocked) times.push(now)
  recent.set(ip, times)
  if (recent.size > 500) {
    for (const [key, list] of recent) {
      if (list.every((t) => now - t >= RATE_WINDOW_MS)) recent.delete(key)
    }
  }
  return blocked
}

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max + 1) : '')
const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ')
const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') ?? ''
  if (!ALLOWED_ORIGINS.has(origin)) return new Response('Forbidden', { status: 403 })

  const cors = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
  const reply = (status: number, body: Record<string, unknown>) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json' },
    })

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (req.method !== 'POST') return reply(405, { error: 'Method not allowed.' })

  let data: Record<string, unknown>
  try {
    const raw = await req.text()
    if (raw.length > MAX_BODY_CHARS) return reply(413, { error: 'Request too large.' })
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) throw new Error('bad body')
    data = parsed as Record<string, unknown>
  } catch {
    return reply(400, { error: 'Invalid request.' })
  }

  // Honeypot: real visitors never see this field. Bots fill it, so pretend it worked.
  if (typeof data.website === 'string' && data.website.trim() !== '') {
    return reply(200, { ok: true })
  }

  const name = text(data.name, LIMITS.name)
  const email = text(data.email, LIMITS.email)
  const subject = text(data.subject, 40)
  const message = text(data.message, LIMITS.message)

  if (!name || name.length > LIMITS.name) return reply(400, { error: 'Please enter your name.' })
  if (!EMAIL_RE.test(email) || email.length > LIMITS.email) {
    return reply(400, { error: 'Please enter a valid email address.' })
  }
  if (!SUBJECTS.includes(subject)) return reply(400, { error: 'Please choose a subject.' })
  if (message.length < MIN_MESSAGE) return reply(400, { error: 'Your message is too short.' })
  if (message.length > LIMITS.message) {
    return reply(400, { error: `Your message must be ${LIMITS.message} characters or fewer.` })
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'
  if (tooMany(ip)) {
    return reply(429, { error: 'Too many messages. Please try again in a few minutes.' })
  }

  const apiKey = Deno.env.get('RESEND_API_KEY')
  const to = Deno.env.get('CONTACT_TO_EMAIL')
  if (!apiKey || !to) {
    console.error('Missing RESEND_API_KEY or CONTACT_TO_EMAIL secret.')
    return reply(500, { error: 'The contact service is not set up yet.' })
  }

  const cleanName = oneLine(name)
  const body = `From: ${cleanName} <${email}>\nSubject: ${subject}\n\n${message}`
  const html =
    `<p><strong>From:</strong> ${escapeHtml(cleanName)} &lt;${escapeHtml(email)}&gt;<br>` +
    `<strong>Subject:</strong> ${escapeHtml(subject)}</p>` +
    `<p style="white-space:pre-wrap">${escapeHtml(message)}</p>`

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM,
        to: [to],
        reply_to: email,
        subject: `[Portfolio] ${subject} from ${cleanName}`.slice(0, 200),
        text: body,
        html,
      }),
    })
    if (!res.ok) {
      console.error('Resend error', res.status, await res.text())
      return reply(502, { error: 'Could not send your message. Please try again later.' })
    }
  } catch (e) {
    console.error('Resend request failed', e)
    return reply(502, { error: 'Could not send your message. Please try again later.' })
  }

  return reply(200, { ok: true })
})