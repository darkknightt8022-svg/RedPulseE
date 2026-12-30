import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { mapNotificationRow } from '../lib/mappers'
import type { Database } from '../types/database.types'
import type {
  AppState,
  Appointment,
  BloodComponent,
  BloodGroup,
  BloodRequest,
  DonorProfile,
  InventoryItem,
  LocationData,
  PlatformSettings,
  RequestStatus,
  UserAccount,
  UserRole,
  VerificationStatus,
} from '../types'
import { INITIAL_STATE } from './seedData'
import {
  bookAppointmentInSupabase,
  confirmFulfillmentInSupabase,
  createBloodRequestInSupabase,
  deleteInventoryInSupabase,
  fetchWorkspaceStateForUser,
  findLevel1MatchesRpc,
  findLevel2MatchesRpc,
  markAllNotificationsReadInSupabase,
  markNotificationReadInSupabase,
  registerRoleProfileInSupabase,
  respondToMatchInSupabase,
  sendMatchInquiryInSupabase,
  toggleUserActiveInSupabase,
  updateAppointmentStatusInSupabase,
  updateDonorInSupabase,
  updateRequestStatusInSupabase,
  uploadVerificationDocument,
  upsertInventoryInSupabase,
  verifyBloodBankInSupabase,
  verifyHospitalInSupabase,
} from './supabaseData'

const STORAGE_KEY = 'redpulse_demo_state_v1'

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return INITIAL_STATE
    const parsed = JSON.parse(raw) as AppState
    if (!parsed || !Array.isArray(parsed.requests)) return INITIAL_STATE
    return parsed
  } catch {
    return INITIAL_STATE
  }
}

export interface RegisterPayload {
  name: string
  email: string
  phone: string
  password?: string
  role: UserRole
  organizationName?: string
  registrationNo?: string
  licenseNo?: string
  bloodGroup?: BloodGroup
  dateOfBirth?: string
  location: LocationData
  hasAuthorizedBloodCentre?: boolean
  storageArrangement?: string
  verificationDocument?: File | null
}

export interface CreateRequestPayload {
  bloodGroup: BloodGroup
  component: BloodComponent
  unitsRequired: number
  requiredBy: string
  patientReference: string
  department?: string
  location: LocationData
  notes?: string
}

interface AppContextValue {
  state: AppState
  authMode: 'supabase' | 'demo'
  loadingAuth: boolean
  syncError: string | null
  clearSyncError: () => void
  refreshWorkspace: () => Promise<void>

  demoLogin: (role: UserRole, email?: string) => UserAccount
  signInWithSupabase: (email: string, password: string) => Promise<UserAccount>
  registerAccount: (payload: RegisterPayload) => UserAccount
  registerAccountWithSupabase: (payload: RegisterPayload) => Promise<UserAccount>
  logout: () => void
  resetDemoData: () => void

  // Blood Requests & Workflow
  createBloodRequest: (payload: CreateRequestPayload) => BloodRequest
  findLevel1Matches: (requestId: string, maxDistanceKm?: number) => Promise<Database['public']['Functions']['find_level_1_blood_bank_matches']['Returns'] | null>
  findLevel2Matches: (requestId: string, maxDistanceKm?: number) => Promise<Database['public']['Functions']['find_level_2_coordination_matches']['Returns'] | null>
  sendInquiry: (
    requestId: string,
    targetType: 'blood_bank' | 'hospital',
    targetId: string,
    targetName: string,
    level: 1 | 2,
    message?: string
  ) => void
  respondToInquiry: (
    requestId: string,
    inquiryId: string,
    decision: 'Accepted' | 'Rejected' | 'Availability Confirmed',
    offeredUnits?: number,
    message?: string
  ) => void
  updateRequestStatus: (
    requestId: string,
    status: RequestStatus,
    note?: string
  ) => void
  confirmHospitalFulfillment: (requestId: string) => void

  // Blood Bank Inventory
  upsertInventoryItem: (
    item: Omit<InventoryItem, 'id' | 'lastUpdated'> & {
      id?: string
      batchNumber?: string
      storageLocation?: string
    }
  ) => void
  deleteInventoryItem: (id: string) => void

  // Donor & Appointments
  updateDonorProfile: (updates: Partial<DonorProfile>) => void
  bookAppointment: (
    payload: Omit<Appointment, 'id' | 'donorId' | 'donorName' | 'donorBloodGroup' | 'status' | 'createdAt'>
  ) => Appointment
  updateAppointmentStatus: (
    id: string,
    status: Appointment['status']
  ) => void

  // Admin
  updateHospitalVerification: (id: string, status: VerificationStatus) => void
  updateBloodBankVerification: (id: string, status: VerificationStatus) => void
  toggleUserActive: (id: string) => void
  updateSettings: (updates: Partial<PlatformSettings>) => void

  // Notifications
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: (role: UserRole) => void
}

const AppContext = createContext<AppContextValue | null>(null)

const uid = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => loadState())
  const [authMode, setAuthMode] = useState<'supabase' | 'demo'>('demo')
  const [loadingAuth, setLoadingAuth] = useState<boolean>(isSupabaseConfigured)
  const [syncError, setSyncError] = useState<string | null>(null)

  const clearSyncError = useCallback(() => setSyncError(null), [])

  const hydrateFromSupabase = useCallback(async (userId: string) => {
    const partial = await fetchWorkspaceStateForUser(userId)
    setState((prev) => ({
      ...prev,
      ...partial,
      settings: {
        ...prev.settings,
        demoBannerEnabled: false,
      },
    }))
    setAuthMode('supabase')
    setSyncError(null)
    return partial.currentUser!
  }, [])

  const refreshWorkspace = useCallback(async () => {
    if (!supabase || authMode !== 'supabase' || !state.currentUser?.id) return
    try {
      await hydrateFromSupabase(state.currentUser.id)
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Failed to sync workspace.')
    }
  }, [authMode, hydrateFromSupabase, state.currentUser?.id])

  // Hydrate Supabase session on mount and subscribe to auth changes
  useEffect(() => {
    if (!supabase) {
      setLoadingAuth(false)
      return
    }

    let mounted = true
    supabase.auth
      .getSession()
      .then(async ({ data: { session } }) => {
        if (!mounted) return
        if (session?.user) {
          try {
            await hydrateFromSupabase(session.user.id)
          } catch (err) {
            setSyncError(err instanceof Error ? err.message : 'Session load failed.')
          }
        }
      })
      .finally(() => {
        if (mounted) setLoadingAuth(false)
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setAuthMode('demo')
        setState(loadState())
      } else if (session?.user && (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED')) {
        hydrateFromSupabase(session.user.id).catch((err) => {
          setSyncError(err instanceof Error ? err.message : 'Auth sync failed.')
        })
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [hydrateFromSupabase])

  // Subscribe to Supabase Realtime notifications & workflow updates
  useEffect(() => {
    if (!supabase || authMode !== 'supabase' || !state.currentUser?.id) return
    const userId = state.currentUser.id
    const role = state.currentUser.role

    const channel = supabase
      .channel(`redpulse-live-${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_profile_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as Database['public']['Tables']['notifications']['Row']
          const mapped = mapNotificationRow(row, role)
          setState((prev) => ({
            ...prev,
            notifications: [mapped, ...prev.notifications],
          }))
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'blood_requests' },
        () => {
          hydrateFromSupabase(userId).catch(() => {})
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'request_matches' },
        () => {
          hydrateFromSupabase(userId).catch(() => {})
        }
      )
      .subscribe()

    return () => {
      supabase?.removeChannel(channel)
    }
  }, [authMode, hydrateFromSupabase, state.currentUser?.id, state.currentUser?.role])

  useEffect(() => {
    if (authMode !== 'demo') return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // ignore storage quota errors in demo mode
    }
  }, [authMode, state])

  const appendAudit = (
    prev: AppState,
    action: string,
    target: string,
    details: string,
    severity: 'low' | 'medium' | 'high' = 'low'
  ): AppState['auditLogs'] => [
    {
      id: uid('aud'),
      timestamp: new Date().toISOString(),
      actorName: prev.currentUser?.name ?? 'Guest User',
      actorRole: (prev.currentUser?.role ?? 'system') as UserRole | 'system',
      action,
      target,
      details,
      severity,
    },
    ...prev.auditLogs,
  ].slice(0, 100)

  const appendNotification = (
    prev: AppState,
    role: UserRole | 'all',
    title: string,
    message: string,
    type: 'info' | 'warning' | 'emergency' | 'success',
    link?: string
  ) => [
    {
      id: uid('notif'),
      role,
      title,
      message,
      type,
      read: false,
      createdAt: new Date().toISOString(),
      link,
    },
    ...prev.notifications,
  ]

  const runSync = (fn: () => Promise<void>) => {
    if (authMode !== 'supabase' || !supabase) return
    fn()
      .then(() => refreshWorkspace())
      .catch((err) => {
        setSyncError(err instanceof Error ? err.message : 'Supabase sync failed.')
      })
  }

  const demoLogin = (role: UserRole, email?: string): UserAccount => {
    setAuthMode('demo')
    const baseState = loadState()
    const matched =
      (email
        ? baseState.users.find(
            (u) => u.email.toLowerCase() === email.toLowerCase() && u.role === role
          )
        : undefined) ??
      baseState.users.find((u) => u.role === role && u.verificationStatus === 'verified') ??
      baseState.users.find((u) => u.role === role) ??
      baseState.users[0]

    setState({
      ...baseState,
      currentUser: matched,
      auditLogs: [
        {
          id: uid('aud'),
          timestamp: new Date().toISOString(),
          actorName: matched.name,
          actorRole: matched.role,
          action: 'DEMO_LOGIN',
          target: matched.email,
          details: `Signed into ${matched.role} workspace (demo mode).`,
          severity: 'low' as const,
        },
        ...baseState.auditLogs,
      ].slice(0, 100),
    })
    return matched
  }

  const signInWithSupabase = async (email: string, password: string): Promise<UserAccount> => {
    if (!supabase) {
      throw new Error('Supabase is not configured. Use Demo Access instead.')
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error || !data.user) {
      throw new Error(error?.message || 'Sign in failed.')
    }
    return await hydrateFromSupabase(data.user.id)
  }

  const registerAccount = (payload: RegisterPayload): UserAccount => {
    setAuthMode('demo')
    const isInstitutional =
      payload.role === 'hospital' || payload.role === 'blood_bank'
    const orgId = isInstitutional ? uid(payload.role === 'hospital' ? 'hosp' : 'bb') : undefined
    const newUser: UserAccount = {
      id: uid('usr'),
      name: payload.name,
      email: payload.email,
      role: payload.role,
      organizationId: orgId,
      organizationName: payload.organizationName,
      verificationStatus: isInstitutional ? 'pending' : 'verified',
      phone: payload.phone,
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
            ? `New ${payload.role === 'hospital' ? 'Hospital' : 'Blood Bank'} Registration`
            : 'New Donor Registered',
          `${payload.organizationName || payload.name} registered and is ${
            isInstitutional ? 'awaiting verification.' : 'active.'
          }`,
          isInstitutional ? 'warning' : 'info',
          payload.role === 'hospital' ? '/admin/hospitals' : '/admin/blood-banks'
        ),
        auditLogs: appendAudit(
          prev,
          'ACCOUNT_REGISTERED',
          payload.organizationName || payload.email,
          `Created ${payload.role} account (${newUser.verificationStatus}).`,
          isInstitutional ? 'medium' : 'low'
        ),
      }

      if (payload.role === 'hospital' && orgId) {
        next.hospitals = [
          {
            id: orgId,
            name: payload.organizationName || payload.name,
            registrationNo: payload.registrationNo || 'PENDING-REG',
            type: 'Private Multi-Specialty',
            contactPerson: payload.name,
            email: payload.email,
            phone: payload.phone,
            location: payload.location,
            hasAuthorizedBloodCentre: Boolean(payload.hasAuthorizedBloodCentre),
            storageArrangement:
              payload.storageArrangement || 'Under verification review',
            verificationStatus: 'pending',
            submittedAt: new Date().toISOString(),
          },
          ...prev.hospitals,
        ]
      }

      if (payload.role === 'blood_bank' && orgId) {
        next.bloodBanks = [
          {
            id: orgId,
            name: payload.organizationName || payload.name,
            licenseNo: payload.licenseNo || payload.registrationNo || 'PENDING-LIC',
            category: 'Charitable Trust',
            contactPerson: payload.name,
            email: payload.email,
            phone: payload.phone,
            location: payload.location,
            operatingHours: '09:00 AM – 08:00 PM',
            is24x7: false,
            verificationStatus: 'pending',
            lastInventoryUpdate: new Date().toISOString(),
            submittedAt: new Date().toISOString(),
          },
          ...prev.bloodBanks,
        ]
      }

      if (payload.role === 'donor') {
        next.donorProfile = {
          ...prev.donorProfile,
          id: newUser.id,
          name: payload.name,
          email: payload.email,
          phone: payload.phone,
          bloodGroup: payload.bloodGroup || 'O+',
          dateOfBirth: payload.dateOfBirth || prev.donorProfile.dateOfBirth,
          location: payload.location,
        }
      }

      return next
    })

    return newUser
  }

  const registerAccountWithSupabase = async (
    payload: RegisterPayload
  ): Promise<UserAccount> => {
    if (!supabase) {
      return registerAccount(payload)
    }
    if (payload.role === 'admin') {
      throw new Error('Admin accounts cannot be created via public registration.')
    }
    if (!payload.password || payload.password.length < 8) {
      throw new Error('Password must be at least 8 characters for Supabase registration.')
    }

    const { data, error } = await supabase.auth.signUp({
      email: payload.email,
      password: payload.password,
      options: {
        data: {
          full_name: payload.name,
          phone: payload.phone,
          role: payload.role,
        },
      },
    })

    if (error || !data.user) {
      throw new Error(error?.message || 'Registration failed.')
    }

    let docPath: string | undefined
    if (payload.verificationDocument && data.session) {
      docPath = await uploadVerificationDocument(data.user.id, payload.verificationDocument)
    }

    if (data.session) {
      await registerRoleProfileInSupabase({
        userId: data.user.id,
        role: payload.role,
        name: payload.name,
        email: payload.email,
        phone: payload.phone,
        organizationName: payload.organizationName,
        registrationNo: payload.registrationNo,
        licenseNo: payload.licenseNo,
        bloodGroup: payload.bloodGroup,
        dateOfBirth: payload.dateOfBirth,
        location: payload.location,
        hasAuthorizedBloodCentre: payload.hasAuthorizedBloodCentre,
        verificationDocumentPath: docPath,
      })
      return await hydrateFromSupabase(data.user.id)
    }

    return {
      id: data.user.id,
      name: payload.name,
      email: payload.email,
      role: payload.role,
      organizationName: payload.organizationName,
      verificationStatus: payload.role === 'donor' ? 'verified' : 'pending',
      phone: payload.phone,
      active: true,
      createdAt: new Date().toISOString(),
    }
  }

  const logout = () => {
    if (authMode === 'supabase' && supabase) {
      supabase.auth.signOut().catch(() => {})
    }
    setAuthMode('demo')
    setState((prev) => ({
      ...prev,
      currentUser: null,
    }))
  }

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY)
    setAuthMode('demo')
    setState(INITIAL_STATE)
  }

  const createBloodRequest = (payload: CreateRequestPayload): BloodRequest => {
    const hospitalId = state.currentUser?.organizationId || 'hosp-1'
    const hospitalName =
      state.hospitals.find((h) => h.id === hospitalId)?.name ||
      state.currentUser?.organizationName ||
      'Aster City Medical Centre'
    const refNumber = 1050 + state.requests.length + 1
    const tempId = uid('req')
    const newReq: BloodRequest = {
      id: tempId,
      referenceCode: `RP-2026-${refNumber}`,
      hospitalId,
      hospitalName,
      bloodGroup: payload.bloodGroup,
      component: payload.component,
      unitsRequired: payload.unitsRequired,
      requiredBy: payload.requiredBy,
      patientReference: payload.patientReference,
      department: payload.department,
      location: payload.location,
      notes: payload.notes,
      status: 'Searching',
      matchLevel: 1,
      inquiries: [],
      timeline: [
        {
          id: uid('tl'),
          timestamp: new Date().toISOString(),
          title: 'Request Created',
          description: `Requested ${payload.unitsRequired} unit(s) of ${payload.bloodGroup} ${payload.component}. Urgency auto-calculated from required-by time.`,
          actor: state.currentUser?.name || hospitalName,
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }

    setState((prev) => ({
      ...prev,
      requests: [newReq, ...prev.requests],
      notifications: appendNotification(
        prev,
        'blood_bank',
        `New Blood Request: ${newReq.referenceCode}`,
        `${hospitalName} is searching for ${newReq.unitsRequired} unit(s) of ${newReq.bloodGroup} ${newReq.component}.`,
        'info',
        `/blood-bank/requests/${newReq.id}`
      ),
      auditLogs: appendAudit(
        prev,
        'REQUEST_CREATED',
        newReq.referenceCode,
        `${newReq.bloodGroup} ${newReq.component} x${newReq.unitsRequired}`,
        'medium'
      ),
    }))

    if (authMode === 'supabase' && supabase) {
      createBloodRequestInSupabase({
        hospitalId,
        bloodGroup: payload.bloodGroup,
        component: payload.component,
        unitsRequired: payload.unitsRequired,
        requiredBy: payload.requiredBy,
        patientReference: payload.patientReference,
        location: payload.location,
        notes: payload.notes,
      })
        .then(() => refreshWorkspace())
        .catch((err) => {
          setSyncError(err instanceof Error ? err.message : 'Failed to save blood request.')
        })
    }

    return newReq
  }

  const findLevel1Matches = async (requestId: string, maxDistanceKm = 150) => {
    if (authMode !== 'supabase' || !supabase) return null
    return await findLevel1MatchesRpc(requestId, maxDistanceKm)
  }

  const findLevel2Matches = async (requestId: string, maxDistanceKm = 150) => {
    if (authMode !== 'supabase' || !supabase) return null
    return await findLevel2MatchesRpc(requestId, maxDistanceKm)
  }

  const sendInquiry = (
    requestId: string,
    targetType: 'blood_bank' | 'hospital',
    targetId: string,
    targetName: string,
    level: 1 | 2,
    message?: string
  ) => {
    setState((prev) => ({
      ...prev,
      requests: prev.requests.map((req) => {
        if (req.id !== requestId) return req
        const alreadySent = req.inquiries.some(
          (i) => i.targetId === targetId && i.status === 'Pending'
        )
        if (alreadySent) return req
        return {
          ...req,
          matchLevel: level,
          status:
            req.status === 'Searching' || req.status === 'Availability Found'
              ? 'Verification Pending'
              : req.status,
          updatedAt: new Date().toISOString(),
          inquiries: [
            {
              id: uid('inq'),
              requestId,
              targetType,
              targetId,
              targetName,
              level,
              status: 'Pending',
              message:
                message ||
                (level === 1
                  ? 'Please confirm physical unit availability and cold-chain readiness.'
                  : 'Level 2 fallback: Requesting coordination via authorized blood centre/approved storage.'),
              createdAt: new Date().toISOString(),
            },
            ...req.inquiries,
          ],
          timeline: [
            ...req.timeline,
            {
              id: uid('tl'),
              timestamp: new Date().toISOString(),
              title:
                level === 1
                  ? 'Level 1 Inquiry Sent'
                  : 'Level 2 Coordination Request Sent',
              description: `Sent to ${targetName}. Waiting for manual confirmation.`,
              actor: prev.currentUser?.name || 'Hospital User',
            },
          ],
        }
      }),
      notifications: appendNotification(
        prev,
        targetType === 'blood_bank' ? 'blood_bank' : 'hospital',
        level === 1 ? 'New Availability Inquiry' : 'Incoming Level 2 Coordination Request',
        `Action required on request ${
          prev.requests.find((r) => r.id === requestId)?.referenceCode || requestId
        }.`,
        'warning',
        targetType === 'blood_bank'
          ? `/blood-bank/requests/${requestId}`
          : `/hospital/network`
      ),
      auditLogs: appendAudit(
        prev,
        level === 1 ? 'LEVEL_1_INQUIRY' : 'LEVEL_2_INQUIRY',
        requestId,
        `Sent to ${targetName}`,
        'medium'
      ),
    }))

    runSync(() =>
      sendMatchInquiryInSupabase({
        requestId,
        targetType,
        targetId,
        level,
        message,
      })
    )
  }

  const respondToInquiry = (
    requestId: string,
    inquiryId: string,
    decision: 'Accepted' | 'Rejected' | 'Availability Confirmed',
    offeredUnits?: number,
    message?: string
  ) => {
    setState((prev) => ({
      ...prev,
      requests: prev.requests.map((req) => {
        if (req.id !== requestId) return req
        const targetInq = req.inquiries.find((i) => i.id === inquiryId)
        let nextStatus: RequestStatus = req.status
        let assignedBBId = req.assignedBloodBankId
        let assignedBBName = req.assignedBloodBankName
        let assignedHospId = req.assignedHospitalId
        let assignedHospName = req.assignedHospitalName

        if (decision === 'Availability Confirmed') {
          nextStatus = 'Confirmed'
          if (targetInq?.targetType === 'blood_bank') {
            assignedBBId = targetInq.targetId
            assignedBBName = targetInq.targetName
          } else if (targetInq?.targetType === 'hospital') {
            assignedHospId = targetInq.targetId
            assignedHospName = targetInq.targetName
          }
        } else if (decision === 'Accepted') {
          nextStatus =
            targetInq?.level === 2 ? 'Transfer Arranged' : 'Availability Found'
          if (targetInq?.targetType === 'blood_bank') {
            assignedBBId = targetInq.targetId
            assignedBBName = targetInq.targetName
          } else if (targetInq?.targetType === 'hospital') {
            assignedHospId = targetInq.targetId
            assignedHospName = targetInq.targetName
          }
        } else if (decision === 'Rejected') {
          const otherActive = req.inquiries.some(
            (i) => i.id !== inquiryId && i.status !== 'Rejected'
          )
          nextStatus = otherActive ? req.status : 'Rejected'
        }

        return {
          ...req,
          status: nextStatus,
          assignedBloodBankId: assignedBBId,
          assignedBloodBankName: assignedBBName,
          assignedHospitalId: assignedHospId,
          assignedHospitalName: assignedHospName,
          updatedAt: new Date().toISOString(),
          inquiries: req.inquiries.map((i) =>
            i.id === inquiryId
              ? {
                  ...i,
                  status: decision,
                  offeredUnits: offeredUnits ?? i.offeredUnits,
                  message: message || i.message,
                  respondedAt: new Date().toISOString(),
                }
              : i
          ),
          timeline: [
            ...req.timeline,
            {
              id: uid('tl'),
              timestamp: new Date().toISOString(),
              title: `Inquiry ${decision}`,
              description: `${targetInq?.targetName || 'Partner'} marked inquiry as ${decision}${
                offeredUnits ? ` (${offeredUnits} units)` : ''
              }.`,
              actor: prev.currentUser?.name || targetInq?.targetName || 'Staff',
            },
          ],
        }
      }),
      notifications: appendNotification(
        prev,
        'hospital',
        `Response Received: ${decision}`,
        `${prev.currentUser?.organizationName || 'Partner'} updated request ${
          prev.requests.find((r) => r.id === requestId)?.referenceCode || ''
        }.`,
        decision === 'Rejected' ? 'warning' : 'success',
        `/hospital/requests/${requestId}`
      ),
      auditLogs: appendAudit(
        prev,
        `INQUIRY_${decision.toUpperCase().replace(/\s+/g, '_')}`,
        requestId,
        message || `Updated inquiry ${inquiryId}`,
        decision === 'Availability Confirmed' ? 'medium' : 'low'
      ),
    }))

    if (state.currentUser?.id) {
      const responderType =
        state.currentUser.role === 'hospital' ? 'hospital' : 'blood_bank'
      runSync(() =>
        respondToMatchInSupabase({
          matchId: inquiryId,
          requestId,
          userId: state.currentUser!.id,
          responderType,
          decision,
          offeredUnits,
          message,
        })
      )
    }
  }

  const updateRequestStatus = (
    requestId: string,
    status: RequestStatus,
    note?: string
  ) => {
    if (status === 'Fulfilled') return
    setState((prev) => ({
      ...prev,
      requests: prev.requests.map((req) =>
        req.id === requestId
          ? {
              ...req,
              status,
              updatedAt: new Date().toISOString(),
              timeline: [
                ...req.timeline,
                {
                  id: uid('tl'),
                  timestamp: new Date().toISOString(),
                  title: `Status Updated to ${status}`,
                  description: note || `Updated by ${prev.currentUser?.name || 'user'}.`,
                  actor: prev.currentUser?.name || 'User',
                },
              ],
            }
          : req
      ),
      auditLogs: appendAudit(
        prev,
        'STATUS_CHANGE',
        requestId,
        `Changed status to ${status}`,
        'low'
      ),
    }))

    runSync(() => updateRequestStatusInSupabase(requestId, status))
  }

  const confirmHospitalFulfillment = (requestId: string) => {
    const req = state.requests.find((r) => r.id === requestId)
    setState((prev) => ({
      ...prev,
      requests: prev.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'Fulfilled',
              hospitalConfirmedFulfillment: true,
              updatedAt: new Date().toISOString(),
              timeline: [
                ...r.timeline,
                {
                  id: uid('tl'),
                  timestamp: new Date().toISOString(),
                  title: 'Fulfillment Confirmed by Hospital',
                  description:
                    'Requesting hospital confirmed receipt of blood units and closed the request.',
                  actor: prev.currentUser?.name || r.hospitalName,
                },
              ],
            }
          : r
      ),
      notifications: appendNotification(
        prev,
        'blood_bank',
        'Request Marked Fulfilled',
        `Hospital confirmed delivery for ${req?.referenceCode || requestId}.`,
        'success'
      ),
      auditLogs: appendAudit(
        prev,
        'HOSPITAL_CONFIRMED_FULFILLMENT',
        requestId,
        'Request closed after hospital receipt confirmation.',
        'medium'
      ),
    }))

    runSync(() =>
      confirmFulfillmentInSupabase({
        requestId,
        unitsRequired: req?.unitsRequired ?? 1,
        fulfilledByType: req?.assignedBloodBankId
          ? 'blood_bank'
          : req?.assignedHospitalId
            ? 'hospital'
            : undefined,
        fulfilledById: req?.assignedBloodBankId ?? req?.assignedHospitalId,
      })
    )
  }

  const upsertInventoryItem = (
    item: Omit<InventoryItem, 'id' | 'lastUpdated'> & {
      id?: string
      batchNumber?: string
      storageLocation?: string
    }
  ) => {
    const nowIso = new Date().toISOString()
    setState((prev) => {
      const exists = item.id && prev.inventory.some((i) => i.id === item.id)
      const nextInventory = exists
        ? prev.inventory.map((i) =>
            i.id === item.id ? { ...i, ...item, lastUpdated: nowIso } : i
          )
        : [{ ...item, id: uid('inv'), lastUpdated: nowIso }, ...prev.inventory]
      return {
        ...prev,
        inventory: nextInventory,
        bloodBanks: prev.bloodBanks.map((bb) =>
          bb.id === item.bloodBankId ? { ...bb, lastInventoryUpdate: nowIso } : bb
        ),
        auditLogs: appendAudit(
          prev,
          exists ? 'INVENTORY_UPDATED' : 'INVENTORY_ADDED',
          `${item.bloodGroup} ${item.component}`,
          `Set available units to ${item.unitsAvailable} (Confirmed: ${
            item.confirmedByStaff ? 'Yes' : 'No'
          }).`,
          'low'
        ),
      }
    })

    runSync(() => upsertInventoryInSupabase(item))
  }

  const deleteInventoryItem = (id: string) => {
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.filter((i) => i.id !== id),
      auditLogs: appendAudit(
        prev,
        'INVENTORY_REMOVED',
        id,
        'Removed inventory batch entry.',
        'low'
      ),
    }))

    runSync(() => deleteInventoryInSupabase(id))
  }

  const updateDonorProfile = (updates: Partial<DonorProfile>) => {
    setState((prev) => ({
      ...prev,
      donorProfile: {
        ...prev.donorProfile,
        ...updates,
        privacy: updates.privacy
          ? { ...prev.donorProfile.privacy, ...updates.privacy }
          : prev.donorProfile.privacy,
        location: updates.location
          ? { ...prev.donorProfile.location, ...updates.location }
          : prev.donorProfile.location,
      },
      auditLogs: appendAudit(
        prev,
        'DONOR_PROFILE_UPDATED',
        prev.donorProfile.name,
        'Updated donor preferences or availability.',
        'low'
      ),
    }))

    if (state.donorProfile.id) {
      runSync(() => updateDonorInSupabase(state.donorProfile.id, updates))
    }
  }

  const bookAppointment = (
    payload: Omit<
      Appointment,
      'id' | 'donorId' | 'donorName' | 'donorBloodGroup' | 'status' | 'createdAt'
    >
  ): Appointment => {
    const apt: Appointment = {
      ...payload,
      id: uid('apt'),
      donorId: state.donorProfile.id,
      donorName: state.donorProfile.name,
      donorBloodGroup: state.donorProfile.bloodGroup,
      status: 'Scheduled',
      createdAt: new Date().toISOString(),
    }
    setState((prev) => ({
      ...prev,
      appointments: [apt, ...prev.appointments],
      notifications: appendNotification(
        prev,
        'blood_bank',
        'New Donor Appointment',
        `${apt.donorName} (${apt.donorBloodGroup}) booked ${apt.date} at ${apt.timeSlot}.`,
        'info',
        '/blood-bank/appointments'
      ),
      auditLogs: appendAudit(
        prev,
        'APPOINTMENT_BOOKED',
        apt.bloodBankName,
        `Booked slot on ${apt.date} (${apt.timeSlot}).`,
        'low'
      ),
    }))

    runSync(() =>
      bookAppointmentInSupabase({
        donorId: state.donorProfile.id,
        bloodBankId: payload.bloodBankId,
        date: payload.date,
        timeSlot: payload.timeSlot,
        notes: payload.notes,
      })
    )
    return apt
  }

  const updateAppointmentStatus = (
    id: string,
    status: Appointment['status']
  ) => {
    setState((prev) => ({
      ...prev,
      appointments: prev.appointments.map((a) =>
        a.id === id ? { ...a, status } : a
      ),
      notifications: appendNotification(
        prev,
        'donor',
        `Appointment ${status}`,
        `Your appointment status has been updated to ${status}.`,
        status === 'Cancelled' ? 'warning' : 'success',
        '/donor/appointments'
      ),
    }))

    if (state.currentUser?.id) {
      runSync(() =>
        updateAppointmentStatusInSupabase(id, state.currentUser!.id, status)
      )
    }
  }

  const updateHospitalVerification = (
    id: string,
    status: VerificationStatus
  ) => {
    setState((prev) => ({
      ...prev,
      hospitals: prev.hospitals.map((h) =>
        h.id === id
          ? {
              ...h,
              verificationStatus: status,
              verifiedAt:
                status === 'verified' ? new Date().toISOString() : h.verifiedAt,
            }
          : h
      ),
      users: prev.users.map((u) =>
        u.organizationId === id ? { ...u, verificationStatus: status } : u
      ),
      auditLogs: appendAudit(
        prev,
        'HOSPITAL_VERIFICATION',
        id,
        `Set hospital verification status to ${status}.`,
        'high'
      ),
    }))

    if (state.currentUser?.id) {
      runSync(() =>
        verifyHospitalInSupabase(id, state.currentUser!.id, status)
      )
    }
  }

  const updateBloodBankVerification = (
    id: string,
    status: VerificationStatus
  ) => {
    setState((prev) => ({
      ...prev,
      bloodBanks: prev.bloodBanks.map((b) =>
        b.id === id
          ? {
              ...b,
              verificationStatus: status,
              verifiedAt:
                status === 'verified' ? new Date().toISOString() : b.verifiedAt,
            }
          : b
      ),
      users: prev.users.map((u) =>
        u.organizationId === id ? { ...u, verificationStatus: status } : u
      ),
      auditLogs: appendAudit(
        prev,
        'BLOOD_BANK_VERIFICATION',
        id,
        `Set blood bank verification status to ${status}.`,
        'high'
      ),
    }))

    if (state.currentUser?.id) {
      runSync(() =>
        verifyBloodBankInSupabase(id, state.currentUser!.id, status)
      )
    }
  }

  const toggleUserActive = (id: string) => {
    const target = state.users.find((u) => u.id === id)
    const nextActive = target ? !target.active : false
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === id ? { ...u, active: !u.active } : u
      ),
      auditLogs: appendAudit(
        prev,
        'USER_STATUS_TOGGLED',
        id,
        'Toggled user active status.',
        'medium'
      ),
    }))

    runSync(() => toggleUserActiveInSupabase(id, nextActive))
  }

  const updateSettings = (updates: Partial<PlatformSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...updates },
      auditLogs: appendAudit(
        prev,
        'SETTINGS_UPDATED',
        'Platform Settings',
        `Updated ${Object.keys(updates).join(', ')}.`,
        'high'
      ),
    }))
  }

  const markNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n
      ),
    }))

    runSync(() => markNotificationReadInSupabase(id))
  }

  const markAllNotificationsRead = (role: UserRole) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.role === role || n.role === 'all' ? { ...n, read: true } : n
      ),
    }))

    if (state.currentUser?.id) {
      runSync(() => markAllNotificationsReadInSupabase(state.currentUser!.id))
    }
  }

  return (
    <AppContext.Provider
      value={{
        state,
        authMode,
        loadingAuth,
        syncError,
        clearSyncError,
        refreshWorkspace,
        demoLogin,
        signInWithSupabase,
        registerAccount,
        registerAccountWithSupabase,
        logout,
        resetDemoData,
        createBloodRequest,
        findLevel1Matches,
        findLevel2Matches,
        sendInquiry,
        respondToInquiry,
        updateRequestStatus,
        confirmHospitalFulfillment,
        upsertInventoryItem,
        deleteInventoryItem,
        updateDonorProfile,
        bookAppointment,
        updateAppointmentStatus,
        updateHospitalVerification,
        updateBloodBankVerification,
        toggleUserActive,
        updateSettings,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) {
    throw new Error('useApp must be used inside <AppProvider>')
  }
  return ctx
}
