import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BarApp } from './components/BarApp'
import { LoginScreen } from './components/LoginScreen'
import { useAuth } from './hooks/useAuth'
import { isSupabaseConfigured } from './lib/supabase'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: true,
      retry: 1,
    },
  },
})

function AppContent() {
  const { session, isAuthorized, loading, signIn, signOut } = useAuth()

  if (!isSupabaseConfigured) {
    return (
      <main className="mx-auto flex h-dvh w-full max-w-[480px] flex-col items-center justify-center bg-[var(--paper)] px-5 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-center sm:shadow-2xl">
        <div className="w-full max-w-sm rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6">
          <h1 className="text-lg font-bold text-[var(--ink)]">Falta configuración</h1>
          <p className="mt-2 text-sm text-[var(--ink-muted)]">
            Definí <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code> para
            conectar con Supabase.
          </p>
        </div>
      </main>
    )
  }

  if (loading) {
    return (
      <main className="mx-auto flex h-dvh w-full max-w-[480px] flex-col items-center justify-center bg-[var(--paper)] px-5 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:shadow-2xl">
        <p className="text-sm text-[var(--ink-muted)]">Cargando…</p>
      </main>
    )
  }

  if (!session) {
    return <LoginScreen onSignIn={signIn} />
  }

  if (!isAuthorized) {
    return (
      <main className="mx-auto flex h-dvh w-full max-w-[480px] flex-col items-center justify-center bg-[var(--paper)] px-5 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-center sm:shadow-2xl">
        <div className="w-full max-w-sm rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6">
          <h1 className="text-lg font-bold text-[var(--ink)]">Sin acceso a la barra</h1>
          <p className="mt-2 text-sm text-[var(--ink-muted)]">
            Tu cuenta no tiene un rol habilitado para operar la barra.
          </p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-4 h-12 w-full rounded-xl bg-[var(--brand-ink)] px-4 text-base font-semibold text-white"
          >
            Cerrar sesión
          </button>
        </div>
      </main>
    )
  }

  return <BarApp onSignOut={signOut} />
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppContent />
    </QueryClientProvider>
  )
}
