import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  ArrowRight,
  Building2,
  Droplet,
  HeartHandshake,
  ShieldCheck,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../../services/appContext'
import { requireSupabase } from '../../lib/supabase'
import type { UserRole } from '../../types'

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(4, 'Password must be at least 4 characters'),
  role: z.enum(['hospital', 'blood_bank', 'donor', 'admin']),
})

type LoginFormValues = z.infer<typeof loginSchema>

const DEMO_ROLES: {
  role: UserRole
  title: string
  org: string
  email: string
  icon: typeof Building2
  path: string
}[] = [
  {
    role: 'hospital',
    title: 'Hospital',
    org: 'Aster City Medical Centre',
    email: 'hospital@redpulse.demo',
    icon: Building2,
    path: '/hospital/dashboard',
  },
  {
    role: 'blood_bank',
    title: 'Blood Bank',
    org: 'Karnataka State Blood Bank',
    email: 'bloodbank@redpulse.demo',
    icon: Droplet,
    path: '/blood-bank/dashboard',
  },
  {
    role: 'donor',
    title: 'Donor',
    org: 'Rohan Sharma (O+)',
    email: 'donor@redpulse.demo',
    icon: HeartHandshake,
    path: '/donor/dashboard',
  },
  {
    role: 'admin',
    title: 'Admin',
    org: 'REDPULSE Operations Desk',
    email: 'admin@redpulse.demo',
    icon: ShieldCheck,
    path: '/admin/dashboard',
  },
]

export function LoginPage() {
  const { demoLogin } = useApp()
  const navigate = useNavigate()

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: 'hospital@redpulse.demo',
      password: 'demo-password',
      role: 'hospital',
    },
  })

  const goToWorkspace = (role: UserRole) =>
    navigate(role === 'blood_bank' ? '/blood-bank/dashboard' : `/${role}/dashboard`)

  const onSubmit = async (data: LoginFormValues) => {
    // Try Supabase sign in if configured
    const supabase = requireSupabase()
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: data.email,
        password: data.password,
      })
      if (error) {
        throw new Error(error.message || 'Sign in failed.')
      }
      // Success: set authMode to supabase and hydrate context
      setAuthMode('supabase')
      goToWorkspace(data.role)
      return
    } catch (err) {
      // Supabase sign in failed - do NOT fall back to demo silently
      // Re-throw to show error on form
      throw err
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="text-center max-w-2xl mx-auto">
        <p className="font-heading text-xs font-bold tracking-widest text-[#c62828] uppercase">
          Demo Access
        </p>
        <h1 className="mt-2 font-heading text-3xl font-extrabold text-[#172b4d]">
          Sign in to your REDPULSE workspace
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Choose a one-click fictional demo account below, or enter real Supabase credentials.
        </p>
      </div>

      {/* Quick Demo Role Cards - explicit demo access */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {DEMO_ROLES.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.role}
              type="button"
              onClick={() => {
                demoLogin(item.role, item.email)
                navigate(item.path)
              }}
              className="group flex flex-col items-start rounded-xl border border-slate-200 bg-white p-5 text-left shadow-xs hover:border-[#c62828] hover:shadow-sm transition-all cursor-pointer"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-[#c62828] group-hover:bg-[#c62828] group-hover:text-white transition-colors">
                <Icon className="h-5 w-5" />
              </div>
              <p className="mt-3 font-heading text-base font-bold text-[#172b4d]">
                {item.title} Demo
              </p>
              <p className="mt-0.5 text-xs text-slate-500">{item.org}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#c62828]">
                Enter Workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </button>
          )
        })}
      </div>

      {/* Standard Login Form */}
      <div className="mx-auto mt-10 max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <h2 className="font-heading text-lg font-bold text-[#172b4d]">
          Sign in with email
        </h2>
        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Account Role</label>
            <select
              {...register('role')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#172b4d] focus:border-[#c62828] focus:outline-none"
            >
              <option value="hospital">Hospital</option>
              <option value="blood_bank">Blood Bank</option>
              <option value="donor">Donor</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
            <input
              type="email"
              {...register('email')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#c62828] focus:outline-none focus:ring-2 focus:ring-[#c62828]/15"
            />
            {errors.email && <p className="mt-1 text-xs text-[#c62828]">{errors.email.message}</p>}
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Password</label>
            <input
              type="password"
              {...register('password')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#c62828] focus:outline-none focus:ring-2 focus:ring-[#c62828]/15"
            />
            {errors.password && <p className="mt-1 text-xs text-[#c62828]">{errors.password.message}</p>}
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-[#c62828] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#a81d25] transition-colors cursor-pointer"
          >
            Sign In
          </button>
        </form>
        <p className="mt-4 text-center text-xs text-slate-600">
          Don&rsquo;t have an account?{' '}
          <Link to="/register" className="font-semibold text-[#c62828] hover:underline">
            Create Account
          </Link>
        </p>
      </div>
    </div>
  )
}