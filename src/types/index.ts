export type UserRole = 'hospital' | 'blood_bank' | 'donor' | 'admin'

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-'

export type BloodComponent =
  | 'Whole Blood'
  | 'Packed Red Blood Cells (PRBC)'
  | 'Fresh Frozen Plasma (FFP)'
  | 'Platelet Concentrate'
  | 'Cryoprecipitate'

export type UrgencyLevel = 'routine' | 'urgent' | 'emergency' | 'expired'

export type RequestStatus =
  | 'Searching'
  | 'Availability Found'
  | 'Verification Pending'
  | 'Confirmed'
  | 'Transfer Arranged'
  | 'Fulfilled'
  | 'Rejected'
  | 'Unresolved'
  | 'Cancelled'
  | 'Expired'

export type VerificationStatus = 'verified' | 'pending' | 'rejected' | 'suspended'

export interface LocationData {
  country: string
  state: string
  district: string
  city: string
  pinCode: string
  address: string
  lat: number
  lng: number
  liveSharingConsent?: boolean
  lastSharedAt?: string
}

export interface UserAccount {
  id: string
  name: string
  email: string
  role: UserRole
  organizationId?: string
  organizationName?: string
  verificationStatus: VerificationStatus
  phone: string
  active: boolean
  createdAt: string
}

export interface Hospital {
  id: string
  name: string
  registrationNo: string
  type: 'Government' | 'Private Multi-Specialty' | 'Teaching Hospital' | 'Trauma Centre'
  contactPerson: string
  email: string
  phone: string
  location: LocationData
  hasAuthorizedBloodCentre: boolean
  storageArrangement: string
  verificationStatus: VerificationStatus
  submittedAt: string
  verifiedAt?: string
}

export interface BloodBank {
  id: string
  name: string
  licenseNo: string
  category: 'Government' | 'Red Cross' | 'Charitable Trust' | 'Hospital-Based' | 'Private'
  contactPerson: string
  email: string
  phone: string
  location: LocationData
  operatingHours: string
  is24x7: boolean
  verificationStatus: VerificationStatus
  lastInventoryUpdate: string
  submittedAt: string
  verifiedAt?: string
}

export interface InventoryItem {
  id: string
  bloodBankId: string
  bloodGroup: BloodGroup
  component: BloodComponent
  unitsAvailable: number
  unitsReserved: number
  expiryDate: string
  lastUpdated: string
  confirmedByStaff: boolean
  batchNumber?: string
  storageLocation?: string
}

export interface InquiryResponse {
  id: string
  requestId: string
  targetType: 'blood_bank' | 'hospital'
  targetId: string
  targetName: string
  level: 1 | 2
  status: 'Pending' | 'Accepted' | 'Rejected' | 'Availability Confirmed'
  offeredUnits?: number
  message?: string
  createdAt: string
  respondedAt?: string
}

export interface RequestTimelineEvent {
  id: string
  timestamp: string
  title: string
  description: string
  actor: string
}

export interface BloodRequest {
  id: string
  referenceCode: string
  hospitalId: string
  hospitalName: string
  bloodGroup: BloodGroup
  component: BloodComponent
  unitsRequired: number
  requiredBy: string // ISO datetime string
  patientReference: string
  department?: string
  location: LocationData
  notes?: string
  status: RequestStatus
  matchLevel: 1 | 2 | null
  assignedBloodBankId?: string
  assignedBloodBankName?: string
  assignedHospitalId?: string
  assignedHospitalName?: string
  inquiries: InquiryResponse[]
  timeline: RequestTimelineEvent[]
  createdAt: string
  updatedAt: string
  hospitalConfirmedFulfillment?: boolean
}

export interface DonorProfile {
  id: string
  name: string
  email: string
  phone: string
  bloodGroup: BloodGroup
  dateOfBirth: string
  gender: 'Male' | 'Female' | 'Other' | 'Prefer not to say'
  weightKg: number
  availableToDonate: boolean
  lastDonationDate?: string
  preferredBloodBankId?: string
  location: LocationData
  privacy: {
    showNameToVerifiedBanksOnly: boolean
    allowSmsAlerts: boolean
    allowEmergencyAlerts: boolean
    shareApproximateLocationOnly: boolean
    hideDonationHistoryFromThirdParties: boolean
  }
}

export interface Appointment {
  id: string
  donorId: string
  donorName: string
  donorBloodGroup: BloodGroup
  bloodBankId: string
  bloodBankName: string
  date: string
  timeSlot: string
  component: BloodComponent
  status: 'Scheduled' | 'Confirmed' | 'Completed' | 'Cancelled'
  notes?: string
  createdAt: string
}

export interface DonationRecord {
  id: string
  donorId: string
  bloodBankName: string
  date: string
  bloodGroup: BloodGroup
  component: BloodComponent
  units: number
  certificateCode: string
  locationCity: string
}

export interface NotificationItem {
  id: string
  role: UserRole | 'all'
  userId?: string
  title: string
  message: string
  type: 'info' | 'warning' | 'emergency' | 'success'
  read: boolean
  createdAt: string
  link?: string
}

export interface AuditLog {
  id: string
  timestamp: string
  actorName: string
  actorRole: UserRole | 'system'
  action: string
  target: string
  details: string
  severity: 'low' | 'medium' | 'high'
}

export interface PlatformSettings {
  emergencyThresholdHours: number
  urgentThresholdHours: number
  requireInstitutionVerification: boolean
  allowLevel2Fallback: boolean
  consentRequiredForLiveLocation: boolean
  demoBannerEnabled: boolean
}

export interface AppState {
  currentUser: UserAccount | null
  users: UserAccount[]
  hospitals: Hospital[]
  bloodBanks: BloodBank[]
  inventory: InventoryItem[]
  requests: BloodRequest[]
  donorProfile: DonorProfile
  appointments: Appointment[]
  donationHistory: DonationRecord[]
  notifications: NotificationItem[]
  auditLogs: AuditLog[]
  settings: PlatformSettings
}

export const BLOOD_GROUPS: BloodGroup[] = [
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
]

export const BLOOD_COMPONENTS: BloodComponent[] = [
  'Whole Blood',
  'Packed Red Blood Cells (PRBC)',
  'Fresh Frozen Plasma (FFP)',
  'Platelet Concentrate',
  'Cryoprecipitate',
]
