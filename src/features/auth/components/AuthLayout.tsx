import type { ReactNode } from 'react'
import { Logo } from '../../../components/Logo'

/** The centred card shared by log in, sign up, email confirmation and password reset. */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 py-12">
      <div className="mb-8">
        <Logo />
      </div>

      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-zinc-900/60 p-8 shadow-2xl">
        <h1 className="text-2xl font-bold text-white">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-zinc-400">{subtitle}</p>}
        {children}
      </div>
    </main>
  )
}

/** An error (announced straight away) or a success message (announced politely) under a form. */
export function FormMessage({ tone, children }: { tone: 'error' | 'success'; children: ReactNode }) {
  return tone === 'error' ? (
    <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">
      {children}
    </p>
  ) : (
    <p role="status" className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
      {children}
    </p>
  )
}
