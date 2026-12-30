import { requireSupabase } from '../lib/supabase'
import {
  mapAppointmentRow,
  mapAuditLogRow,
  mapBloodBankRow,
  mapBloodRequestRow,
  mapDonorRow,
  mapHospitalRow,
  mapInventoryRow,
  mapNotificationRow,
  toDbAppointmentStatus,
  toDbBloodBankCategory,
  toDbBloodComponent,
  toDbDonorGender,
  toDbHospitalFacilityType,
  toDbRequestStatus,
} from '../lib/mappers'
import type { Database } from '../types/database.types'
import type { ResponseDecision } from '../types/domain.types'
import type {
  AppState,
  Appointment,
  BloodBank,
  BloodComponent,
  BloodGroup,
  BloodRequest,
  DonationRecord,
  DonorProfile,
  Hospital,
  InventoryItem,
  LocationData,
  RequestStatus,
  UserAccount,
  UserRole,
  VerificationStatus,
} from '../types'

type ProfileRow = Database['public']['Tables']['profiles']['Row']

export async function fetchWorkspaceStateForUser(userId: string): Promise<Partial<AppState>> {
  const client = requireSupabase()

  const { data: profile, error: profileErr } = await client
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single()

  if (profileErr || !profile) {
    throw new Error(profileErr?.message || 'Unable to load user profile.')
  }

  const role = profile.role
  const [hospitalsRes, bloodBanksRes, notificationsRes] = await Promise.all([
    client.from('hospitals').select('*').order('created_at', { ascending: false }),
    client.from('blood_banks').select('*').order('created_at', { ascending: false }),
    client
      .from('notifications')
      .select('*')
      .eq('recipient_profile_id', userId)
      .order('created_at', { ascending: false })
      .limit(50),
  ])

  const hospitalRows = hospitalsRes.data ?? []
  const bloodBankRows = bloodBanksRes.data ?? []
  const hospitals = hospitalRows.map(mapHospitalRow)
  const bloodBanks = bloodBankRows.map(mapBloodBankRow)

  const bankNamesById: Record<string, string> = {}
  for (const bb of bloodBanks) bankNamesById[bb.id] = bb.name

  const hospitalNamesById: Record<string, string> = {}
  for (const h of hospitals) hospitalNamesById[h.id] = h.name

  const ownHospital = hospitalRows.find((h) => h.profile_id === userId)
  const ownBloodBank = bloodBankRows.find((bb) => bb.profile_id === userId)

  let verificationStatus: VerificationStatus = 'verified'
  let organizationId: string | undefined
  let organizationName: string | undefined

  if (role === 'hospital') {
    verificationStatus = ownHospital?.verification_status ?? 'pending'
    organizationId = ownHospital?.id
    organizationName = ownHospital?.name
  } else if (role === 'blood_bank') {
    verificationStatus = ownBloodBank?.verification_status ?? 'pending'
    organizationId = ownBloodBank?.id
    organizationName = ownBloodBank?.name
  }

  const currentUser: UserAccount = {
    id: profile.id,
    name: profile.full_name,
    email: profile.email,
    role,
    organizationId,
    organizationName,
    verificationStatus,
    phone: profile.phone ?? '',
    active: profile.is_active,
    createdAt: profile.created_at,
  }

  const notifications = (notificationsRes.data ?? []).map((n) => mapNotificationRow(n, role))

  // Load inventory (scoped by RLS: own bank, verified hospitals, or admin)
  const { data: inventoryRows } = await client
    .from('blood_inventory')
    .select('*')
    .order('expiry_date', { ascending: true })
  const inventory: InventoryItem[] = (inventoryRows ?? []).map(mapInventoryRow)

  // Load blood requests, matches, and responses (scoped by RLS)
  const { data: requestRows } = await client
    .from('blood_requests')
    .select('*')
    .order('created_at', { ascending: false })

  const requestIds = (requestRows ?? []).map((r) => r.id)
  let matchRows: Database['public']['Tables']['request_matches']['Row'][] = []
  let responseRows: Database['public']['Tables']['request_responses']['Row'][] = []

  if (requestIds.length > 0) {
    const [mRes, rRes] = await Promise.all([
      client.from('request_matches').select('*').in('request_id', requestIds),
      client.from('request_responses').select('*').in('request_id', requestIds),
    ])
    matchRows = mRes.data ?? []
    responseRows = rRes.data ?? []
  } else if (role === 'blood_bank' && ownBloodBank) {
    const { data: bbMatches } = await client
      .from('request_matches')
      .select('*')
      .eq('target_blood_bank_id', ownBloodBank.id)
    matchRows = bbMatches ?? []
  }

  const requests: BloodRequest[] = (requestRows ?? []).map((req) =>
    mapBloodRequestRow(
      req,
      hospitalNamesById[req.hospital_id] ?? 'Hospital',
      matchRows.filter((m) => m.request_id === req.id),
      responseRows.filter((r) => r.request_id === req.id),
      bankNamesById,
      hospitalNamesById
    )
  )

  // Donor profile & appointments
  let donorProfile: DonorProfile | undefined
  let appointments: Appointment[] = []
  let donationHistory: DonationRecord[] = []

  if (role === 'donor') {
    const { data: donorRow } = await client
      .from('donors')
      .select('*')
      .eq('profile_id', userId)
      .maybeSingle()

    if (donorRow) {
      donorProfile = mapDonorRow(donorRow, profile)
      const { data: aptRows } = await client
        .from('donor_appointments')
        .select('*')
        .eq('donor_id', donorRow.id)
        .order('scheduled_at', { ascending: false })

      appointments = (aptRows ?? []).map((a) =>
        mapAppointmentRow(
          a,
          bankNamesById[a.blood_bank_id] ?? 'Blood Bank',
          profile.full_name,
          donorRow.blood_group
        )
      )

      donationHistory = (aptRows ?? [])
        .filter((a) => a.status === 'completed')
        .map((a) => ({
          id: a.id,
          donorId: a.donor_id,
          bloodBankName: bankNamesById[a.blood_bank_id] ?? 'Blood Bank',
          date: (a.completed_at ?? a.scheduled_at).slice(0, 10),
          bloodGroup: donorRow.blood_group,
          component: 'Whole Blood',
          units: a.units_donated ?? 1,
          certificateCode: `RP-CERT-${a.id.slice(0, 6).toUpperCase()}`,
          locationCity:
            bloodBanks.find((b) => b.id === a.blood_bank_id)?.location.city ?? donorRow.city,
        }))
    }
  } else if (role === 'blood_bank' && ownBloodBank) {
    const { data: aptRows } = await client
      .from('donor_appointments')
      .select('*')
      .eq('blood_bank_id', ownBloodBank.id)
      .order('scheduled_at', { ascending: false })

    appointments = (aptRows ?? []).map((a) =>
      mapAppointmentRow(a, ownBloodBank.name, 'Voluntary Donor', 'O+')
    )
  }

  // Admin-specific data
  let users: UserAccount[] | undefined
  let auditLogs: AppState['auditLogs'] | undefined

  if (role === 'admin') {
    const [profilesRes, auditRes] = await Promise.all([
      client.from('profiles').select('*').order('created_at', { ascending: false }),
      client.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100),
    ])

    users = (profilesRes.data ?? []).map((p: ProfileRow) => {
      const h = hospitalRows.find((x) => x.profile_id === p.id)
      const bb = bloodBankRows.find((x) => x.profile_id === p.id)
      return {
        id: p.id,
        name: p.full_name,
        email: p.email,
        role: p.role,
        organizationId: h?.id ?? bb?.id,
        organizationName: h?.name ?? bb?.name,
        verificationStatus: h?.verification_status ?? bb?.verification_status ?? 'verified',
        phone: p.phone ?? '',
        active: p.is_active,
        createdAt: p.created_at,
      }
    })

    auditLogs = (auditRes.data ?? []).map(mapAuditLogRow)
  }

  return {
    currentUser,
    hospitals,
    bloodBanks,
    inventory,
    requests,
    notifications,
    appointments,
    donationHistory,
    ...(donorProfile ? { donorProfile } : {}),
    ...(users ? { users } : {}),
    ...(auditLogs ? { auditLogs } : {}),
  }
}

export async function uploadVerificationDocument(
  userId: string,
  file: File
): Promise<string> {
  const client = requireSupabase()
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const path = `${userId}/${Date.now()}_${safeName}`

  const { error } = await client.storage
    .from('verification-documents')
    .upload(path, file, { upsert: true })

  if (error) {
    throw new Error(`Document upload failed: ${error.message}`)
  }
  return path
}

export async function registerRoleProfileInSupabase(params: {
  userId: string
  role: Exclude<UserRole, 'admin'>
  name: string
  email: string
  phone: string
  organizationName?: string
  registrationNo?: string
  licenseNo?: string
  bloodGroup?: BloodGroup
  dateOfBirth?: string
  location: LocationData
  hasAuthorizedBloodCentre?: boolean
  verificationDocumentPath?: string
}) {
  const client = requireSupabase()
  const { userId, role, location } = params

  if (role === 'hospital') {
    const { error } = await client.from('hospitals').insert({
      profile_id: userId,
      name: params.organizationName || params.name,
      registration_number: params.registrationNo || `REG-${Date.now()}`,
      facility_type: toDbHospitalFacilityType(
        'Private Multi-Specialty',
        params.hasAuthorizedBloodCentre
      ),
      contact_email: params.email,
      contact_phone: params.phone,
      country: location.country || 'India',
      state: location.state,
      district: location.district,
      city: location.city,
      pin_code: location.pinCode,
      complete_address: location.address || `${location.city}, ${location.state}`,
      latitude: location.lat,
      longitude: location.lng,
      verification_document_path: params.verificationDocumentPath ?? null,
    })
    if (error) throw new Error(`Hospital registration failed: ${error.message}`)
  } else if (role === 'blood_bank') {
    const { error } = await client.from('blood_banks').insert({
      profile_id: userId,
      name: params.organizationName || params.name,
      license_number: params.licenseNo || params.registrationNo || `LIC-${Date.now()}`,
      category: toDbBloodBankCategory('Charitable Trust'),
      contact_email: params.email,
      contact_phone: params.phone,
      country: location.country || 'India',
      state: location.state,
      district: location.district,
      city: location.city,
      pin_code: location.pinCode,
      complete_address: location.address || `${location.city}, ${location.state}`,
      latitude: location.lat,
      longitude: location.lng,
      verification_document_path: params.verificationDocumentPath ?? null,
    })
    if (error) throw new Error(`Blood bank registration failed: ${error.message}`)
  } else if (role === 'donor') {
    const { error } = await client.from('donors').insert({
      profile_id: userId,
      blood_group: params.bloodGroup ?? 'O+',
      date_of_birth: params.dateOfBirth || '1995-01-01',
      is_available: true,
      country: location.country || 'India',
      state: location.state,
      district: location.district,
      city: location.city,
      pin_code: location.pinCode,
      complete_address: location.address || `${location.city}, ${location.state}`,
      latitude: location.liveSharingConsent ? location.lat : null,
      longitude: location.liveSharingConsent ? location.lng : null,
      share_contact_consent: false,
      share_live_location_consent: Boolean(location.liveSharingConsent),
      consent_updated_at: new Date().toISOString(),
    })
    if (error) throw new Error(`Donor registration failed: ${error.message}`)
  }
}

export async function createBloodRequestInSupabase(params: {
  hospitalId: string
  bloodGroup: BloodGroup
  component: BloodComponent
  unitsRequired: number
  requiredBy: string
  patientReference: string
  location: LocationData
  notes?: string
}) {
  const client = requireSupabase()
  const { data, error } = await client
    .from('blood_requests')
    .insert({
      hospital_id: params.hospitalId,
      patient_reference: params.patientReference,
      blood_group: params.bloodGroup,
      component: toDbBloodComponent(params.component),
      units_required: params.unitsRequired,
      required_at: params.requiredBy,
      clinical_notes: params.notes ?? null,
      country: params.location.country || 'India',
      state: params.location.state,
      district: params.location.district,
      city: params.location.city,
      pin_code: params.location.pinCode,
      complete_address: params.location.address || `${params.location.city}, ${params.location.state}`,
      latitude: params.location.lat,
      longitude: params.location.lng,
    })
    .select('*')
    .single()

  if (error || !data) {
    throw new Error(error?.message || 'Failed to create blood request.')
  }
  return data
}

export async function findLevel1MatchesRpc(requestId: string, maxDistanceKm = 150) {
  const client = requireSupabase()
  const { data, error } = await client.rpc('find_level_1_blood_bank_matches', {
    p_request_id: requestId,
    p_max_distance_km: maxDistanceKm,
  })
  if (error) throw new Error(`Level 1 search failed: ${error.message}`)
  return data ?? []
}

export async function findLevel2MatchesRpc(requestId: string, maxDistanceKm = 150) {
  const client = requireSupabase()
  const { data, error } = await client.rpc('find_level_2_coordination_matches', {
    p_request_id: requestId,
    p_max_distance_km: maxDistanceKm,
  })
  if (error) throw new Error(`Level 2 search failed: ${error.message}`)
  return data ?? []
}

export async function sendMatchInquiryInSupabase(params: {
  requestId: string
  targetType: 'blood_bank' | 'hospital'
  targetId: string
  level: 1 | 2
  message?: string
  matchedUnitsAvailable?: number
}) {
  const client = requireSupabase()
  const payload: Database['public']['Tables']['request_matches']['Insert'] = {
    request_id: params.requestId,
    match_level: params.level === 2 ? 'level_2' : 'level_1',
    target_type: params.targetType,
    target_blood_bank_id: params.targetType === 'blood_bank' ? params.targetId : null,
    target_hospital_id: params.targetType === 'hospital' ? params.targetId : null,
    matched_units_available: params.matchedUnitsAvailable ?? 0,
    status: 'inquiry_sent',
    inquiry_message: params.message ?? null,
  }

  const onConflict =
    params.targetType === 'blood_bank'
      ? 'request_id,target_blood_bank_id'
      : 'request_id,target_hospital_id'

  const { error } = await client
    .from('request_matches')
    .upsert(payload, { onConflict })

  if (error) throw new Error(`Send inquiry failed: ${error.message}`)
}

export async function respondToMatchInSupabase(params: {
  matchId: string
  requestId: string
  userId: string
  responderType: 'blood_bank' | 'hospital'
  decision: 'Accepted' | 'Rejected' | 'Availability Confirmed'
  offeredUnits?: number
  message?: string
}) {
  const client = requireSupabase()
  const matchStatus =
    params.decision === 'Availability Confirmed'
      ? 'confirmed'
      : params.decision === 'Accepted'
        ? 'accepted'
        : 'rejected'

  const dbDecision: ResponseDecision =
    params.decision === 'Availability Confirmed'
      ? 'stock_confirmed'
      : params.decision === 'Accepted'
        ? 'accepted'
        : 'rejected'

  const { error: matchErr } = await client
    .from('request_matches')
    .update({ status: matchStatus })
    .eq('id', params.matchId)
  if (matchErr) throw new Error(`Update match failed: ${matchErr.message}`)

  const { error: respErr } = await client.from('request_responses').insert({
    match_id: params.matchId,
    request_id: params.requestId,
    responder_profile_id: params.userId,
    responder_type: params.responderType,
    decision: dbDecision,
    offered_units: params.offeredUnits ?? 0,
    notes: params.message ?? null,
  })
  if (respErr) throw new Error(`Submit response failed: ${respErr.message}`)
}

export async function updateRequestStatusInSupabase(requestId: string, status: RequestStatus) {
  const client = requireSupabase()
  const { error } = await client
    .from('blood_requests')
    .update({ status: toDbRequestStatus(status) })
    .eq('id', requestId)
  if (error) throw new Error(`Update request status failed: ${error.message}`)
}

export async function confirmFulfillmentInSupabase(params: {
  requestId: string
  unitsRequired: number
  fulfilledByType?: 'blood_bank' | 'hospital'
  fulfilledById?: string
}) {
  const client = requireSupabase()
  const { error } = await client
    .from('blood_requests')
    .update({
      status: 'fulfilled',
      units_fulfilled: params.unitsRequired,
      fulfilled_at: new Date().toISOString(),
      fulfilled_by_institution_type: params.fulfilledByType ?? null,
      fulfilled_by_institution_id: params.fulfilledById ?? null,
    })
    .eq('id', params.requestId)
  if (error) throw new Error(`Confirm fulfillment failed: ${error.message}`)
}

export async function upsertInventoryInSupabase(
  item: Omit<InventoryItem, 'id' | 'lastUpdated'> & {
    id?: string
    batchNumber?: string
    storageLocation?: string
  }
) {
  const client = requireSupabase()
  const totalUnits = item.unitsAvailable + item.unitsReserved
  const payload = {
    blood_bank_id: item.bloodBankId,
    blood_group: item.bloodGroup,
    component: toDbBloodComponent(item.component),
    total_units: totalUnits,
    reserved_units: item.unitsReserved,
    expiry_date: item.expiryDate,
    batch_number: item.batchNumber?.trim() || `BATCH-${Date.now().toString().slice(-6)}`,
    storage_location: item.storageLocation ?? null,
    status: item.confirmedByStaff
      ? item.unitsAvailable <= 3
        ? ('low_stock' as const)
        : ('available' as const)
      : ('quarantined' as const),
  }

  if (item.id && !item.id.startsWith('inv-')) {
    const { error } = await client
      .from('blood_inventory')
      .update(payload)
      .eq('id', item.id)
    if (error) throw new Error(`Update inventory failed: ${error.message}`)
  } else {
    const { error } = await client.from('blood_inventory').insert(payload)
    if (error) throw new Error(`Add inventory failed: ${error.message}`)
  }
}

export async function deleteInventoryInSupabase(id: string) {
  const client = requireSupabase()
  const { error } = await client.from('blood_inventory').delete().eq('id', id)
  if (error) throw new Error(`Delete inventory failed: ${error.message}`)
}

export async function updateDonorInSupabase(donorId: string, updates: Partial<DonorProfile>) {
  const client = requireSupabase()
  const payload: Database['public']['Tables']['donors']['Update'] = {
    consent_updated_at: new Date().toISOString(),
  }

  if (updates.bloodGroup !== undefined) payload.blood_group = updates.bloodGroup
  if (updates.dateOfBirth !== undefined) payload.date_of_birth = updates.dateOfBirth
  if (updates.gender !== undefined) payload.gender = toDbDonorGender(updates.gender)
  if (updates.weightKg !== undefined) payload.weight_kg = updates.weightKg
  if (updates.availableToDonate !== undefined) payload.is_available = updates.availableToDonate
  if (updates.lastDonationDate !== undefined) {
    payload.last_donation_date = updates.lastDonationDate || null
  }
  if (updates.privacy?.showNameToVerifiedBanksOnly !== undefined) {
    payload.share_contact_consent = updates.privacy.showNameToVerifiedBanksOnly
  }
  if (updates.location) {
    payload.country = updates.location.country || 'India'
    payload.state = updates.location.state
    payload.district = updates.location.district
    payload.city = updates.location.city
    payload.pin_code = updates.location.pinCode
    payload.complete_address = updates.location.address
    if (updates.location.liveSharingConsent === false) {
      payload.share_live_location_consent = false
      payload.latitude = null
      payload.longitude = null
    } else if (updates.location.liveSharingConsent === true) {
      payload.share_live_location_consent = true
      payload.latitude = updates.location.lat
      payload.longitude = updates.location.lng
    }
  }

  const { error } = await client.from('donors').update(payload).eq('id', donorId)
  if (error) throw new Error(`Update donor profile failed: ${error.message}`)
}

export async function bookAppointmentInSupabase(params: {
  donorId: string
  bloodBankId: string
  date: string
  timeSlot: string
  notes?: string
}) {
  const client = requireSupabase()
  const scheduledAt = new Date(`${params.date}T09:30:00`).toISOString()
  const { error } = await client.from('donor_appointments').insert({
    donor_id: params.donorId,
    blood_bank_id: params.bloodBankId,
    scheduled_at: scheduledAt,
    donor_notes: params.notes ? `${params.timeSlot} — ${params.notes}` : params.timeSlot,
  })
  if (error) throw new Error(`Book appointment failed: ${error.message}`)
}

export async function updateAppointmentStatusInSupabase(
  appointmentId: string,
  userId: string,
  status: Appointment['status']
) {
  const client = requireSupabase()
  const dbStatus = toDbAppointmentStatus(status)
  const payload: Database['public']['Tables']['donor_appointments']['Update'] = {
    status: dbStatus,
  }
  if (dbStatus === 'approved') {
    payload.approved_by = userId
    payload.approved_at = new Date().toISOString()
  } else if (dbStatus === 'completed') {
    payload.completed_at = new Date().toISOString()
  }
  const { error } = await client
    .from('donor_appointments')
    .update(payload)
    .eq('id', appointmentId)
  if (error) throw new Error(`Update appointment failed: ${error.message}`)
}

export async function verifyHospitalInSupabase(
  hospitalId: string,
  adminUserId: string,
  status: VerificationStatus
) {
  const client = requireSupabase()
  const { error } = await client
    .from('hospitals')
    .update({
      verification_status: status,
      verified_at: status === 'verified' ? new Date().toISOString() : null,
      verified_by: adminUserId,
    })
    .eq('id', hospitalId)
  if (error) throw new Error(`Verify hospital failed: ${error.message}`)
}

export async function verifyBloodBankInSupabase(
  bloodBankId: string,
  adminUserId: string,
  status: VerificationStatus
) {
  const client = requireSupabase()
  const { error } = await client
    .from('blood_banks')
    .update({
      verification_status: status,
      verified_at: status === 'verified' ? new Date().toISOString() : null,
      verified_by: adminUserId,
    })
    .eq('id', bloodBankId)
  if (error) throw new Error(`Verify blood bank failed: ${error.message}`)
}

export async function toggleUserActiveInSupabase(userId: string, nextActive: boolean) {
  const client = requireSupabase()
  const { error } = await client
    .from('profiles')
    .update({ is_active: nextActive })
    .eq('id', userId)
  if (error) throw new Error(`Update user active status failed: ${error.message}`)
}

export async function markNotificationReadInSupabase(notificationId: string) {
  const client = requireSupabase()
  const { error } = await client
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('id', notificationId)
  if (error) throw new Error(`Mark notification read failed: ${error.message}`)
}

export async function markAllNotificationsReadInSupabase(userId: string) {
  const client = requireSupabase()
  const { error } = await client
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('recipient_profile_id', userId)
    .eq('is_read', false)
  if (error) throw new Error(`Mark all notifications read failed: ${error.message}`)
}
