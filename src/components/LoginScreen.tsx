import { useState, type FormEvent } from 'react'

const GENERIC_ERROR = 'No pudimos iniciar sesión. Revisá el mail y la contraseña.'

export interface LoginScreenProps {
  onSignIn: (email: string, password: string) => Promise<{ error: Error | null }>
}

export function LoginScreen({ onSignIn }: LoginScreenProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSubmitting(true)

    try {
      const result = await onSignIn(email.trim(), password)
      if (result.error) {
        setError(GENERIC_ERROR)
      }
    } catch {
      setError(GENERIC_ERROR)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="mx-auto flex h-dvh w-full max-w-[480px] flex-col overflow-y-auto overscroll-y-contain bg-[var(--paper)] px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:shadow-2xl">
      <div className="m-auto w-full max-w-sm rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-sm">
        <div className="mb-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--ink-muted)]">
            Tremenda Feria
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[var(--brand-ink)]">
            Tremenda Barra
          </h1>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className="text-sm font-medium text-[var(--ink)]">
              Mail
            </label>
            <input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-12 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3.5 text-base text-[var(--ink)] outline-none focus:border-[var(--brand-blue)] focus:bg-[var(--surface)]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className="text-sm font-medium text-[var(--ink)]">
              Contraseña
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-12 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3.5 text-base text-[var(--ink)] outline-none focus:border-[var(--brand-blue)] focus:bg-[var(--surface)]"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-[var(--bad-soft)] px-3 py-2 text-sm font-medium text-[var(--bad)]"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 h-12 w-full rounded-xl bg-[var(--brand-blue)] px-4 text-base font-semibold text-white transition-opacity active:opacity-90 disabled:opacity-60"
          >
            {submitting ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
      </div>
    </main>
  )
}
