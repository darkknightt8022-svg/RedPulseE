import { useState } from 'react'
import { Building2, CheckCircle2, Droplet, HeartHandshake } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { LocationPicker } from '../../components/LocationPicker'
import { useApp } from '../../services/appContext'
import { BLOOD_GROUPS, type BloodGroup, type LocationData, type UserRole } from '../../types'
import { requireSupabase } from '../../lib/supabase'

const DEFAULT_LOCATION: LocationData = {
  country: 'India',
  state: 'Karnataka',
  district: 'Bengaluru Urban',
  city: 'Bengaluru',
  pinCode: '560001',
  address: '',
  lat: 12.9716,
  lng: 77.5946,
  liveSharingConsent: false,
}

export function RegisterPage() {
  const [params] = useSearchParams()
  const initialRole = params.get('role')
  const [role, setRole] = useState<Exclude<UserRole, 'admin'>>(
    initialRole === 'hospital' || initialRole === 'blood_bank' || initialRole === 'donor'
      ? initialRole
      : 'hospital'
  )
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [organizationName, setOrganizationName] = useState('')
  const [registrationNo, setRegistrationNo] = useState('')
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+')
  const [hasAuthorizedBloodCentre, setHasAuthorizedBloodCentre] = useState(false)
  const [storageArrangement, setStorageArrangement] = useState('')
  const [location, setLocation] = useState<LocationData>(DEFAULT_LOCATION)
  const [error, setError] = useState<string | null>(null)
  const [pendingSuccess, setPendingSuccess] = useState(false)

  const { registerAccount, registerAccountWithSupabase, setState, appendNotification, appendAudit, hydrateFromSupabase, isInstitutional } = useApp()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!name.trim() || !email.trim() || !phone.trim()) {
      setError('Please complete all required contact fields.')
      return
    }
    if ((role === 'hospital' || role === 'blood_bank') && !organizationName.trim()) {
      setError('Please enter the institution name.')
      return
    }
    if (!location.city.trim() || location.pinCode.length !== 6) {
      setError('Please enter a valid city and 6-digit Indian PIN code.')
      return
    }

    // Try Supabase registration if configured
    const supabase = requireSupabase()
    try {
      if (role === 'admin') {
        throw new Error('Admin accounts cannot be created via public registration.')
      }
      if (password.length < 8) {
        throw new Error('Password must be at least 8 characters for Supabase registration.')
      }

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password: password,
        options: {
          data: {
            full_name: name.trim(),
            phone: phone.trim(),
            role: role,
          },
        },
      })

      if (error || !data.user) {
        throw new Error(error?.message || 'Registration failed.')
      }

      if (data.session) {
        await registerAccountWithSupabase({
          userId: data.user.id,
          role: role,
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          organizationName: organizationName.trim() || undefined,
          registrationNo: registrationNo.trim() || undefined,
          bloodGroup: role === 'donor' ? bloodGroup : undefined,
          dateOfBirth: undefined,
          location,
          hasAuthorizedBloodCentre: hasAuthorizedBloodCentre,
          verificationDocumentPath: undefined,
        })
        return await useApp().hydrateFromSupabase(data.user.id)
      }

      // No session returned - user created but not auto-logged in
      // Show confirmation message and keep in demo mode
      setPendingSuccess(true)
      // Create local user account for demo access
      const newUser: UserAccount = {
        id: data.user.id,
        name: name.trim(),
        email: email.trim(),
        role: role,
        organizationName: organizationName.trim() || undefined,
        verificationStatus: role === 'donor' ? 'verified' : 'pending',
        phone: phone.trim(),
        active: true,
        createdAt: new Date().toISOString(),
      }
      setState((prev) => {
        const next: AppState = {
          ...prev,
          currentUser: newUser,
          users: [newUser, ...prev.users],
          notifications: appendNotification(
            prev,
            'admin',
            isInstitutional
              ? `New ${role === 'hospital' ? 'Hospital' : 'Blood Bank'} Registration`
              : 'New Donor Registered',
            `${name.trim()} registered and is ${
              isInstitutional ? 'awaiting verification.' : 'active.'
            }`,
            isInstitutional ? 'warning' : 'info',
            role === 'hospital' ? '/admin/hospitals' : '/admin/blood-banks'
          ),
          auditLogs: appendAudit(
            prev,
            'ACCOUNT_REGISTERED',
            name.trim() || email.trim(),
            `Created ${role} account (${newUser.verificationStatus}).`,
            isInstitutional ? 'medium' : 'low'
          ),
        }
        return next
      })

      if (role === 'donor') {
        navigate('/donor/dashboard')
      } else {
        setPendingSuccess(true)
      }
      return newUser
    } catch (err) {
      // Supabase registration failed - do NOT fall back to demo silently
      setError(err instanceof Error ? err.message : 'Registration failed.')
      return
    }
  }