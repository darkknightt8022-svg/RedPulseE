export type UserRole = 'hospital' | 'blood_bank' | 'donor' | 'admin';

export type PublicSignupRole = Exclude<UserRole, 'admin'>;

export type VerificationStatus = 'pending' | 'verified' | 'rejected' | 'suspended';

export type HospitalFacilityType =
  | 'hospital'
  | 'authorized_blood_centre'
  | 'approved_storage_facility';

export type BloodBankCategory = 'standalone' | 'hospital_attached' | 'regional_hub';

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';

export type BloodComponent =
  | 'whole_blood'
  | 'packed_rbc'
  | 'fresh_frozen_plasma'
  | 'platelets'
  | 'cryoprecipitate'
  | 'single_donor_platelets';

export type InventoryStatus =
  | 'available'
  | 'low_stock'
  | 'reserved'
  | 'expired'
  | 'quarantined'
  | 'discarded';

export type UrgencyLevel = 'routine' | 'urgent' | 'emergency' | 'expired';

export type RequestStatus =
  | 'open'
  | 'matching_level_1'
  | 'matching_level_2'
  | 'partially_fulfilled'
  | 'fulfilled'
  | 'cancelled'
  | 'expired';

export type MatchLevel = 'level_1' | 'level_2';

export type InstitutionType = 'blood_bank' | 'hospital';

export type MatchStatus =
  | 'suggested'
  | 'inquiry_sent'
  | 'accepted'
  | 'rejected'
  | 'confirmed'
  | 'cancelled'
  | 'expired';

export type ResponseDecision =
  | 'accepted'
  | 'rejected'
  | 'partial_offer'
  | 'stock_confirmed'
  | 'fulfilment_confirmed';

export type AppointmentStatus =
  | 'requested'
  | 'approved'
  | 'rejected'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export type NotificationType =
  | 'request_created'
  | 'inquiry_received'
  | 'response_received'
  | 'request_fulfilled'
  | 'appointment_requested'
  | 'appointment_approved'
  | 'appointment_rejected'
  | 'verification_updated'
  | 'low_stock_alert'
  | 'system';

export interface LocationInput {
  country: string;
  state: string;
  district: string;
  city: string;
  pin_code: string;
  complete_address: string;
  latitude?: number | null;
  longitude?: number | null;
}
