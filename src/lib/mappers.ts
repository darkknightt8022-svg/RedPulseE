import type { Database } from '../types/database.types'
import type {
  AppointmentStatus as DbAppointmentStatus,
  BloodBankCategory as DbBloodBankCategory,
  BloodComponent as DbBloodComponent,
  HospitalFacilityType as DbHospitalFacilityType,
  MatchStatus as DbMatchStatus,
  NotificationType as DbNotificationType,
  RequestStatus as DbRequestStatus,
  ResponseDecision as DbResponseDecision,
} from '../types/domain.types'
import type {
  Appointment,
  AuditLog,
  BloodBank,
  BloodComponent,
  BloodRequest,
  DonorProfile,
  Hospital,
  InquiryResponse,
  InventoryItem,
  NotificationItem,
  RequestStatus,
  RequestTimelineEvent,
  UserRole,
} from '../types'

// ----------------------------------------------------------------------------
// Bidirectional Enum Mappers
// ----------------------------------------------------------------------------

const COMPONENT_TO_DB: Record<BloodComponent, DbBloodComponent> = {
  'Whole Blood': 'whole_blood',
  'Packed Red Blood Cells (PRBC)': 'packed_rbc',
  'Fresh Frozen Plasma (FFP)': 'fresh_frozen_plasma',
  'Platelet Concentrate': 'platelets',
  Cryoprecipitate: 'cryoprecipitate',
}

const COMPONENT_FROM_DB: Record<DbBloodComponent, BloodComponent> = {
  whole_blood: 'Whole Blood',
  packed_rbc: 'Packed Red Blood Cells (PRBC)',
  fresh_frozen_plasma: 'Fresh Frozen Plasma (FFP)',
  platelets: 'Platelet Concentrate',
  cryoprecipitate: 'Cryoprecipitate',
  single_donor_platelets: 'Platelet Concentrate',
}

export function toDbBloodComponent(component: BloodComponent): DbBloodComponent {
  return COMPONENT_TO_DB[component]
}

export function fromDbBloodComponent(component: DbBloodComponent): BloodComponent {
  return COMPONENT_FROM_DB[component] ?? 'Whole Blood'
}

const HOSPITAL_TYPE_FROM_DB: Record<DbHospitalFacilityType, Hospital['type']> = {
  hospital: 'Private Multi-Specialty',
  authorized_blood_centre: 'Teaching Hospital',
  approved_storage_facility: 'Trauma Centre',
}

export function toDbHospitalFacilityType(
  type: Hospital['type'],
  hasAuthorizedBloodCentre?: boolean
): DbHospitalFacilityType {
  if (hasAuthorizedBloodCentre) return 'authorized_blood_centre'
  if (type === 'Trauma Centre') return 'approved_storage_facility'
  if (type === 'Teaching Hospital') return 'authorized_blood_centre'
  return 'hospital'
}

export function fromDbHospitalType(facilityType: DbHospitalFacilityType): Hospital['type'] {
  return HOSPITAL_TYPE_FROM_DB[facilityType] ?? 'Private Multi-Specialty'
}

const BB_CATEGORY_FROM_DB: Record<DbBloodBankCategory, BloodBank['category']> = {
  standalone: 'Charitable Trust',
  hospital_attached: 'Hospital-Based',
  regional_hub: 'Government',
}

export function toDbBloodBankCategory(category: BloodBank['category']): DbBloodBankCategory {
  if (category === 'Hospital-Based') return 'hospital_attached'
  if (category === 'Government' || category === 'Red Cross') return 'regional_hub'
  return 'standalone'
}

export function fromDbBloodBankCategory(category: DbBloodBankCategory): BloodBank['category'] {
  return BB_CATEGORY_FROM_DB[category] ?? 'Charitable Trust'
}

export function toDbDonorGender(
  gender: DonorProfile['gender']
): 'male' | 'female' | 'other' | 'prefer_not_to_say' {
  switch (gender) {
    case 'Male':
      return 'male'
    case 'Female':
      return 'female'
    case 'Other':
      return 'other'
    default:
      return 'prefer_not_to_say'
  }
}

export function fromDbDonorGender(gender: string | null): DonorProfile['gender'] {
  switch (gender) {
    case 'male':
      return 'Male'
    case 'female':
      return 'Female'
    case 'other':
      return 'Other'
    default:
      return 'Prefer not to say'
  }
}

export function fromDbAppointmentStatus(status: DbAppointmentStatus): Appointment['status'] {
  switch (status) {
    case 'approved':
      return 'Confirmed'
    case 'completed':
      return 'Completed'
    case 'rejected':
    case 'cancelled':
    case 'no_show':
      return 'Cancelled'
    default:
      return 'Scheduled'
  }
}

export function toDbAppointmentStatus(
  status: Appointment['status']
): Extract<DbAppointmentStatus, 'approved' | 'completed' | 'cancelled' | 'requested'> {
  switch (status) {
    case 'Confirmed':
      return 'approved'
    case 'Completed':
      return 'completed'
    case 'Cancelled':
      return 'cancelled'
    default:
      return 'requested'
  }
}

export function toDbRequestStatus(status: RequestStatus): DbRequestStatus {
  switch (status) {
    case 'Searching':
      return 'open'
    case 'Verification Pending':
      return 'matching_level_1'
    case 'Transfer Arranged':
      return 'matching_level_2'
    case 'Availability Found':
    case 'Confirmed':
      return 'partially_fulfilled'
    case 'Fulfilled':
      return 'fulfilled'
    case 'Cancelled':
    case 'Rejected':
    case 'Unresolved':
      return 'cancelled'
    case 'Expired':
      return 'expired'
  }
}

export function fromDbRequestStatus(
  status: DbRequestStatus,
  inquiries: InquiryResponse[] = []
): RequestStatus {
  if (status === 'fulfilled') return 'Fulfilled'
  if (status === 'cancelled') return 'Cancelled'
  if (status === 'expired') return 'Expired'
  if (inquiries.some((i) => i.status === 'Availability Confirmed')) return 'Confirmed'
  if (inquiries.some((i) => i.status === 'Accepted')) {
    return status === 'matching_level_2' ? 'Transfer Arranged' : 'Availability Found'
  }
  if (inquiries.some((i) => i.status === 'Pending')) return 'Verification Pending'
  if (inquiries.length > 0 && inquiries.every((i) => i.status === 'Rejected')) return 'Rejected'
  if (status === 'matching_level_2') return 'Transfer Arranged'
  return 'Searching'
}

export function fromDbMatchStatus(
  matchStatus: DbMatchStatus,
  latestDecision?: DbResponseDecision
): InquiryResponse['status'] {
  if (latestDecision === 'stock_confirmed' || latestDecision === 'fulfilment_confirmed') {
    return 'Availability Confirmed'
  }
  if (matchStatus === 'confirmed') return 'Availability Confirmed'
  if (matchStatus === 'accepted' || latestDecision === 'accepted' || latestDecision === 'partial_offer') {
    return 'Accepted'
  }
  if (matchStatus === 'rejected' || latestDecision === 'rejected') return 'Rejected'
  return 'Pending'
}

// ----------------------------------------------------------------------------
// Row Mappers
// ----------------------------------------------------------------------------

type HospitalRow = Database['public']['Tables']['hospitals']['Row']
type BloodBankRow = Database['public']['Tables']['blood_banks']['Row']
type InventoryRow = Database['public']['Tables']['blood_inventory']['Row']
type BloodRequestRow = Database['public']['Tables']['blood_requests']['Row']
type RequestMatchRow = Database['public']['Tables']['request_matches']['Row']
type RequestResponseRow = Database['public']['Tables']['request_responses']['Row']
type DonorRow = Database['public']['Tables']['donors']['Row']
type AppointmentRow = Database['public']['Tables']['donor_appointments']['Row']
type NotificationRow = Database['public']['Tables']['notifications']['Row']
type AuditLogRow = Database['public']['Tables']['audit_logs']['Row']

export function mapHospitalRow(row: HospitalRow): Hospital {
  return {
    id: row.id,
    name: row.name,
    registrationNo: row.registration_number,
    type: fromDbHospitalType(row.facility_type),
    contactPerson: row.name,
    email: row.contact_email,
    phone: row.contact_phone,
    location: {
      country: row.country,
      state: row.state,
      district: row.district,
      city: row.city,
      pinCode: row.pin_code,
      address: row.complete_address,
      lat: row.latitude ?? 12.9716,
      lng: row.longitude ?? 77.5946,
    },
    hasAuthorizedBloodCentre:
      row.facility_type === 'authorized_blood_centre' || row.can_coordinate_level2,
    storageArrangement:
      row.facility_type === 'approved_storage_facility'
        ? 'Approved Storage Facility (Level 2)'
        : row.can_coordinate_level2
          ? 'Authorized Blood Centre / Level 2 Enabled'
          : 'Standard Hospital Storage',
    verificationStatus: row.verification_status,
    submittedAt: row.created_at,
    verifiedAt: row.verified_at ?? undefined,
  }
}

export function mapBloodBankRow(row: BloodBankRow): BloodBank {
  return {
    id: row.id,
    name: row.name,
    licenseNo: row.license_number,
    category: fromDbBloodBankCategory(row.category),
    contactPerson: row.name,
    email: row.contact_email,
    phone: row.contact_phone,
    location: {
      country: row.country,
      state: row.state,
      district: row.district,
      city: row.city,
      pinCode: row.pin_code,
      address: row.complete_address,
      lat: row.latitude ?? 12.9716,
      lng: row.longitude ?? 77.5946,
    },
    operatingHours: row.operating_hours ?? (row.is_24x7 ? '24x7' : '09:00 AM – 08:00 PM'),
    is24x7: row.is_24x7,
    verificationStatus: row.verification_status,
    lastInventoryUpdate: row.last_inventory_updated_at ?? row.updated_at,
    submittedAt: row.created_at,
    verifiedAt: row.verified_at ?? undefined,
  }
}

export function mapInventoryRow(row: InventoryRow): InventoryItem & { batchNumber?: string; storageLocation?: string } {
  return {
    id: row.id,
    bloodBankId: row.blood_bank_id,
    bloodGroup: row.blood_group,
    component: fromDbBloodComponent(row.component),
    unitsAvailable: row.available_units,
    unitsReserved: row.reserved_units,
    expiryDate: row.expiry_date,
    lastUpdated: row.last_updated_at,
    confirmedByStaff: row.status !== 'quarantined' && row.status !== 'discarded',
    batchNumber: row.batch_number,
    storageLocation: row.storage_location ?? undefined,
  }
}

export function mapBloodRequestRow(
  row: BloodRequestRow,
  hospitalName: string,
  matches: RequestMatchRow[],
  responses: RequestResponseRow[],
  bankNamesById: Record<string, string>,
  hospitalNamesById: Record<string, string>
): BloodRequest {
  const inquiries: InquiryResponse[] = matches.map((m) => {
    const matchResponses = responses
      .filter((r) => r.match_id === m.id)
      .sort((a, b) => b.responded_at.localeCompare(a.responded_at))
    const latest = matchResponses[0]
    const targetId = m.target_blood_bank_id ?? m.target_hospital_id ?? ''
    const targetName =
      m.target_type === 'blood_bank'
        ? bankNamesById[targetId] ?? 'Verified Blood Bank'
        : hospitalNamesById[targetId] ?? 'Verified Partner Hospital'

    return {
      id: m.id,
      requestId: m.request_id,
      targetType: m.target_type,
      targetId,
      targetName,
      level: m.match_level === 'level_2' ? 2 : 1,
      status: fromDbMatchStatus(m.status, latest?.decision),
      offeredUnits: latest?.offered_units ?? (m.matched_units_available || undefined),
      message: latest?.notes ?? m.inquiry_message ?? undefined,
      createdAt: m.created_at,
      respondedAt: latest?.responded_at,
    }
  })

  const confirmedInquiry = inquiries.find(
    (i) => i.status === 'Availability Confirmed' || i.status === 'Accepted'
  )

  const timeline: RequestTimelineEvent[] = [
    {
      id: `${row.id}-created`,
      timestamp: row.created_at,
      title: 'Request Created',
      description: `Requested ${row.units_required} unit(s) of ${row.blood_group} ${fromDbBloodComponent(row.component)}. Urgency: ${row.urgency.toUpperCase()}.`,
      actor: hospitalName,
    },
    ...inquiries.map((inq) => ({
      id: `${inq.id}-sent`,
      timestamp: inq.createdAt,
      title: inq.level === 1 ? 'Level 1 Inquiry Sent' : 'Level 2 Coordination Request Sent',
      description: `Sent to ${inq.targetName}.`,
      actor: hospitalName,
    })),
    ...inquiries
      .filter((inq) => Boolean(inq.respondedAt))
      .map((inq) => ({
        id: `${inq.id}-resp`,
        timestamp: inq.respondedAt!,
        title: `Inquiry ${inq.status}`,
        description: `${inq.targetName} responded: ${inq.status}${inq.offeredUnits ? ` (${inq.offeredUnits} units)` : ''}.`,
        actor: inq.targetName,
      })),
  ].sort((a, b) => a.timestamp.localeCompare(b.timestamp))

  if (row.fulfilled_at) {
    timeline.push({
      id: `${row.id}-fulfilled`,
      timestamp: row.fulfilled_at,
      title: 'Fulfillment Confirmed by Hospital',
      description: `Confirmed ${row.units_fulfilled} unit(s) received.`,
      actor: hospitalName,
    })
  }

  return {
    id: row.id,
    referenceCode: `RP-${row.id.slice(0, 8).toUpperCase()}`,
    hospitalId: row.hospital_id,
    hospitalName,
    bloodGroup: row.blood_group,
    component: fromDbBloodComponent(row.component),
    unitsRequired: row.units_required,
    requiredBy: row.required_at,
    patientReference: row.patient_reference,
    location: {
      country: row.country,
      state: row.state,
      district: row.district,
      city: row.city,
      pinCode: row.pin_code,
      address: row.complete_address,
      lat: row.latitude ?? 12.9716,
      lng: row.longitude ?? 77.5946,
    },
    notes: row.clinical_notes ?? undefined,
    status: fromDbRequestStatus(row.status, inquiries),
    matchLevel: inquiries.some((i) => i.level === 2) ? 2 : 1,
    assignedBloodBankId:
      confirmedInquiry?.targetType === 'blood_bank' ? confirmedInquiry.targetId : undefined,
    assignedBloodBankName:
      confirmedInquiry?.targetType === 'blood_bank' ? confirmedInquiry.targetName : undefined,
    assignedHospitalId:
      confirmedInquiry?.targetType === 'hospital' ? confirmedInquiry.targetId : undefined,
    assignedHospitalName:
      confirmedInquiry?.targetType === 'hospital' ? confirmedInquiry.targetName : undefined,
    inquiries,
    timeline,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    hospitalConfirmedFulfillment: row.status === 'fulfilled',
  }
}

export function mapDonorRow(
  row: DonorRow,
  profile: { full_name: string; email: string; phone: string | null }
): DonorProfile {
  return {
    id: row.id,
    name: profile.full_name,
    email: profile.email,
    phone: profile.phone ?? '',
    bloodGroup: row.blood_group,
    dateOfBirth: row.date_of_birth,
    gender: fromDbDonorGender(row.gender),
    weightKg: row.weight_kg ?? 60,
    availableToDonate: row.is_available,
    lastDonationDate: row.last_donation_date ?? undefined,
    location: {
      country: row.country,
      state: row.state,
      district: row.district,
      city: row.city,
      pinCode: row.pin_code,
      address: row.complete_address,
      lat: row.latitude ?? 12.9716,
      lng: row.longitude ?? 77.5946,
      liveSharingConsent: row.share_live_location_consent,
      lastSharedAt: row.consent_updated_at ?? undefined,
    },
    privacy: {
      showNameToVerifiedBanksOnly: row.share_contact_consent,
      allowSmsAlerts: true,
      allowEmergencyAlerts: true,
      shareApproximateLocationOnly: !row.share_live_location_consent,
      hideDonationHistoryFromThirdParties: true,
    },
  }
}

export function mapAppointmentRow(
  row: AppointmentRow,
  bloodBankName: string,
  donorName = 'Registered Donor',
  donorBloodGroup: Appointment['donorBloodGroup'] = 'O+'
): Appointment {
  const dt = new Date(row.scheduled_at)
  const date = dt.toISOString().slice(0, 10)
  const timeSlot = dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
  return {
    id: row.id,
    donorId: row.donor_id,
    donorName,
    donorBloodGroup,
    bloodBankId: row.blood_bank_id,
    bloodBankName,
    date,
    timeSlot,
    component: 'Whole Blood',
    status: fromDbAppointmentStatus(row.status),
    notes: row.donor_notes ?? row.bank_notes ?? undefined,
    createdAt: row.created_at,
  }
}

function mapNotificationType(type: DbNotificationType): NotificationItem['type'] {
  switch (type) {
    case 'request_fulfilled':
    case 'appointment_approved':
      return 'success'
    case 'low_stock_alert':
    case 'appointment_rejected':
    case 'verification_updated':
      return 'warning'
    case 'request_created':
    case 'inquiry_received':
      return 'emergency'
    default:
      return 'info'
  }
}

export function mapNotificationRow(row: NotificationRow, role: UserRole | 'all'): NotificationItem {
  return {
    id: row.id,
    role,
    userId: row.recipient_profile_id,
    title: row.title,
    message: row.body,
    type: mapNotificationType(row.notification_type),
    read: row.is_read,
    createdAt: row.created_at,
  }
}

export function mapAuditLogRow(row: AuditLogRow): AuditLog {
  return {
    id: row.id,
    timestamp: row.created_at,
    actorName: row.actor_profile_id ? `User ${row.actor_profile_id.slice(0, 8)}` : 'System',
    actorRole: (row.actor_role ?? 'system') as UserRole | 'system',
    action: row.action,
    target: `${row.entity_type}${row.entity_id ? `:${row.entity_id.slice(0, 8)}` : ''}`,
    details: row.metadata ? JSON.stringify(row.metadata) : row.action,
    severity:
      row.action.includes('VERIFICATION') || row.action.includes('FULFILL')
        ? 'high'
        : row.action.includes('REQUEST') || row.action.includes('RESPONSE')
          ? 'medium'
          : 'low',
  }
}
