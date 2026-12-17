#!/usr/bin/env node
// `pnpm dev:local`: corre contra el Supabase LOCAL levantado en `tremenda-app`
// (`pnpm db:start`), aunque `.env.local` apunte a producción.

import { execSync, spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const supabaseWorkdir =
  process.env.SUPABASE_WORKDIR ?? path.resolve(__dirname, '../../tremenda-app')

let status
try {
  const raw = execSync('pnpm exec supabase status -o json', {
    cwd: supabaseWorkdir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  status = JSON.parse(raw)
} catch {
  console.error(
    `No hay Supabase local corriendo en ${supabaseWorkdir}. Levantalo con \`pnpm db:start\` ahí.`,
  )
  process.exit(1)
}

const env = {
  ...process.env,
  VITE_SUPABASE_URL: status.API_URL,
  VITE_SUPABASE_ANON_KEY: status.ANON_KEY,
}

if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(env.VITE_SUPABASE_URL ?? '')) {
  console.error(`La URL de Supabase no es local (${env.VITE_SUPABASE_URL}). No arranco.`)
  process.exit(1)
}

console.log(`Barra contra Supabase local: ${env.VITE_SUPABASE_URL}`)
const child = spawn('pnpm', ['exec', 'vite', ...process.argv.slice(2)], {
  env,
  stdio: 'inherit',
})
child.on('exit', (code) => process.exit(code ?? 0))
