import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

/** Clean Architecture guard: dependencies may only point inward. */
const forbid = (files, group, message) => ({
  files,
  rules: { 'no-restricted-imports': ['error', { patterns: [{ group, message }] }] },
})

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // Checked here rather than by TypeScript, which would also reject files Next.js generates.
  { rules: { '@typescript-eslint/no-unused-vars': 'error' } },
  forbid(
    ['src/domain/**'],
    ['react', 'react-dom', 'next', 'next/*', '@supabase/*', 'mapbox-gl', '@/application/*', '@/infrastructure/*', '@/features/*', '@/components/*', '@/config/*'],
    'The domain layer must stay free of frameworks, providers and outer layers.',
  ),
  forbid(
    ['src/application/**'],
    ['react', 'react-dom', 'next', 'next/*', '@supabase/*', 'mapbox-gl', '@/infrastructure/*', '@/features/*', '@/components/*'],
    'The application layer may depend on the domain only.',
  ),
  forbid(
    ['src/infrastructure/**'],
    ['react', 'react-dom', '@/features/*', '@/components/*'],
    'Infrastructure implements application ports and must not know about the UI.',
  ),
  globalIgnores(['.next*/**', 'out/**', 'ios/**', 'android/**', 'next-env.d.ts', 'public/**', 'playwright-report/**', 'test-results/**', 'coverage/**']),
])
