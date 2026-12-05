import { useId, useState, type FormEvent } from 'react'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

// Must match the list in supabase/functions/contact/index.ts.
const SUBJECTS = ['Project Inquiry', 'Collaboration', 'Job Opportunity', 'General Question', 'Other']
const LIMITS = { name: 100, email: 254, message: 2000 } as const
const MIN_MESSAGE = 10
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const EMPTY = { name: '', email: '', subject: '', message: '', website: '' }
type Values = typeof EMPTY
type Field = 'name' | 'email' | 'subject' | 'message'
type Errors = Partial<Record<Field, string>>
type Status =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'sent' }
  | { kind: 'error'; text: string }

const ORDER: Field[] = ['name', 'email', 'subject', 'message']

function validate(v: Values): Errors {
  const errors: Errors = {}
  const name = v.name.trim()
  const email = v.email.trim()
  const message = v.message.trim()

  if (!name) errors.name = 'Enter your name.'
  else if (name.length > LIMITS.name) errors.name = `Must be ${LIMITS.name} characters or fewer.`

  if (!EMAIL_RE.test(email)) errors.email = 'Enter a valid email address.'
  else if (email.length > LIMITS.email) errors.email = 'That email address is too long.'

  if (!SUBJECTS.includes(v.subject)) errors.subject = 'Choose a subject.'

  if (message.length < MIN_MESSAGE) errors.message = `Write at least ${MIN_MESSAGE} characters.`
  else if (message.length > LIMITS.message) {
    errors.message = `Must be ${LIMITS.message} characters or fewer.`
  }
  return errors
}

async function errorMessage(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      const body: unknown = await error.context.json()
      if (typeof body === 'object' && body !== null && 'error' in body) {
        const text = (body as { error: unknown }).error
        if (typeof text === 'string') return text
      }
    } catch {
      // Fall through to the general message.
    }
  }
  return 'Could not send your message. Please try again, or email me directly.'
}

export default function ContactForm() {
  const uid = useId()
  const [values, setValues] = useState<Values>(EMPTY)
  const [errors, setErrors] = useState<Errors>({})
  const [status, setStatus] = useState<Status>({ kind: 'idle' })

  const set = (key: keyof Values, value: string) => setValues((cur) => ({ ...cur, [key]: value }))
  const sending = status.kind === 'sending'

  // Without Supabase configured there is nothing to send to, so the email link above is the way in.
  if (!supabase) return null
  const client = supabase

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending) return

    const found = validate(values)
    setErrors(found)
    const first = ORDER.find((key) => found[key])
    if (first) {
      document.getElementById(`${uid}-${first}`)?.focus()
      return
    }

    setStatus({ kind: 'sending' })
    try {
      const { error } = await client.functions.invoke('contact', {
        body: {
          name: values.name.trim(),
          email: values.email.trim(),
          subject: values.subject,
          message: values.message.trim(),
          website: values.website,
        },
      })
      if (error) {
        setStatus({ kind: 'error', text: await errorMessage(error) })
        return
      }
      setValues(EMPTY)
      setStatus({ kind: 'sent' })
    } catch {
      setStatus({
        kind: 'error',
        text: 'Could not reach the server. Check your connection and try again.',
      })
    }
  }

  const describe = (key: Field) => (errors[key] ? `${uid}-${key}-error` : undefined)

  return (
    <form className="contactform" onSubmit={onSubmit} noValidate>
      <header className="contactform__head">
        <p className="eyebrow">Establish connection</p>
        <h3 className="contactform__title">Let’s build something meaningful.</h3>
      </header>

      <div className="contactform__field">
        <label className="contactform__label" htmlFor={`${uid}-name`}>
          Your name
        </label>
        <input
          id={`${uid}-name`}
          className="contactform__input"
          type="text"
          autoComplete="name"
          placeholder="Your name"
          value={values.name}
          maxLength={LIMITS.name}
          disabled={sending}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={describe('name')}
          onChange={(e) => set('name', e.target.value)}
        />
        {errors.name && (
          <p id={`${uid}-name-error`} className="contactform__error">
            {errors.name}
          </p>
        )}
      </div>

      <div className="contactform__field">
        <label className="contactform__label" htmlFor={`${uid}-email`}>
          Email address
        </label>
        <input
          id={`${uid}-email`}
          className="contactform__input"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          value={values.email}
          maxLength={LIMITS.email}
          disabled={sending}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={describe('email')}
          onChange={(e) => set('email', e.target.value)}
        />
        {errors.email && (
          <p id={`${uid}-email-error`} className="contactform__error">
            {errors.email}
          </p>
        )}
      </div>

      <div className="contactform__field">
        <label className="contactform__label" htmlFor={`${uid}-subject`}>
          Subject
        </label>
        <select
          id={`${uid}-subject`}
          className="contactform__input contactform__select"
          value={values.subject}
          disabled={sending}
          aria-invalid={errors.subject ? true : undefined}
          aria-describedby={describe('subject')}
          onChange={(e) => set('subject', e.target.value)}
        >
          <option value="" disabled>
            Select a subject
          </option>
          {SUBJECTS.map((subject) => (
            <option key={subject} value={subject}>
              {subject}
            </option>
          ))}
        </select>
        {errors.subject && (
          <p id={`${uid}-subject-error`} className="contactform__error">
            {errors.subject}
          </p>
        )}
      </div>

      <div className="contactform__field">
        <label className="contactform__label" htmlFor={`${uid}-message`}>
          Message
        </label>
        <textarea
          id={`${uid}-message`}
          className="contactform__input contactform__area"
          rows={6}
          placeholder="Tell me about your project…"
          value={values.message}
          maxLength={LIMITS.message}
          disabled={sending}
          aria-invalid={errors.message ? true : undefined}
          aria-describedby={describe('message')}
          onChange={(e) => set('message', e.target.value)}
        />
        <p className="contactform__counter">
          {values.message.length} / {LIMITS.message}
        </p>
        {errors.message && (
          <p id={`${uid}-message-error`} className="contactform__error">
            {errors.message}
          </p>
        )}
      </div>

      {/* Honeypot: hidden from people and screen readers. Bots tend to fill it in. */}
      <div className="contactform__trap" aria-hidden="true">
        <label htmlFor={`${uid}-website`}>Website</label>
        <input
          id={`${uid}-website`}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={values.website}
          onChange={(e) => set('website', e.target.value)}
        />
      </div>

      <button type="submit" className="btn btn--primary contactform__submit" disabled={sending}>
        {sending ? (
          'Transmitting…'
        ) : (
          <>
            Send Message <span aria-hidden="true">→</span>
          </>
        )}
      </button>

      <p
        className={`contactform__status${status.kind === 'error' ? ' contactform__status--error' : ''}`}
        role="status"
      >
        {status.kind === 'sent' && 'MESSAGE TRANSMITTED SUCCESSFULLY'}
        {status.kind === 'error' && status.text}
      </p>
    </form>
  )
}