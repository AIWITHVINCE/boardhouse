import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const isolatedEnvDir = await mkdtemp(path.join(os.tmpdir(), 'boardly-build-empty-env-'))
const allowedViteVariables = ['VITE_BOARDLY_MODE', 'VITE_API_BASE_URL']
const configuredViteVariables = Object.fromEntries(
  allowedViteVariables
    .filter((name) => Object.hasOwn(process.env, name))
    .map((name) => [name, process.env[name]]),
)

for (const key of Object.keys(process.env)) {
  if (key.startsWith('VITE_')) delete process.env[key]
}
Object.assign(process.env, configuredViteVariables)

try {
  const { build } = await import('vite')
  const { default: react } = await import('@vitejs/plugin-react')
  await build({
    configFile: false,
    root: process.cwd(),
    envDir: isolatedEnvDir,
    plugins: [react()],
    define: Object.fromEntries(
      Object.entries(configuredViteVariables)
        .filter(([, value]) => value !== undefined)
        .map(([name, value]) => [`import.meta.env.${name}`, JSON.stringify(value)]),
    ),
    build: { outDir: 'dist', emptyOutDir: true },
  })
} finally {
  await rm(isolatedEnvDir, { recursive: true, force: true })
}
