import type {
  AppointmentStatus,
  BloodBankCategory,
  BloodComponent,
  BloodGroup,
  HospitalFacilityType,
  InstitutionType,
  InventoryStatus,
  MatchLevel,
  MatchStatus,
  NotificationType,
  RequestStatus,
  ResponseDecision,
  UrgencyLevel,
  UserRole,
  VerificationStatus,
} from './domain.types.js';

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          role: UserRole;
          full_name: string;
          email: string;
          phone: string | null;
          avatar_url: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          role?: UserRole;
          full_name: string;
          email: string;
          phone?: string | null;
          avatar_url?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          role?: UserRole;
          full_name?: string;
          email?: string;
          phone?: string | null;
          avatar_url?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      hospitals: {
        Row: {
          id: string;
          profile_id: string;
          name: string;
          registration_number: string;
          license_number: string | null;
          facility_type: HospitalFacilityType;
          can_coordinate_level2: boolean;
          verification_status: VerificationStatus;
          verified_at: string | null;
          verified_by: string | null;
          verification_notes: string | null;
          verification_document_path: string | null;
          contact_email: string;
          contact_phone: string;
          emergency_phone: string | null;
          country: string;
          state: string;
          district: string;
          city: string;
          pin_code: string;
          complete_address: string;
          latitude: number | null;
          longitude: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          name: string;
          registration_number: string;
          license_number?: string | null;
          facility_type?: HospitalFacilityType;
          can_coordinate_level2?: boolean;
          verification_status?: VerificationStatus;
          verified_at?: string | null;
          verified_by?: string | null;
          verification_notes?: string | null;
          verification_document_path?: string | null;
          contact_email: string;
          contact_phone: string;
          emergency_phone?: string | null;
          country?: string;
          state: string;
          district: string;
          city: string;
          pin_code: string;
          complete_address: string;
          latitude?: number | null;
          longitude?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          profile_id?: string;
          name?: string;
          registration_number?: string;
          license_number?: string | null;
          facility_type?: HospitalFacilityType;
          can_coordinate_level2?: boolean;
          verification_status?: VerificationStatus;
          verified_at?: string | null;
          verified_by?: string | null;
          verification_notes?: string | null;
          verification_document_path?: string | null;
          contact_email?: string;
          contact_phone?: string;
          emergency_phone?: string | null;
          country?: string;
          state?: string;
          district?: string;
          city?: string;
          pin_code?: string;
          complete_address?: string;
          latitude?: number | null;
          longitude?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'hospitals_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      blood_banks: {
        Row: {
          id: string;
          profile_id: string;
          name: string;
          license_number: string;
          registration_number: string | null;
          category: BloodBankCategory;
          verification_status: VerificationStatus;
          verified_at: string | null;
          verified_by: string | null;
          verification_notes: string | null;
          verification_document_path: string | null;
          contact_email: string;
          contact_phone: string;
          emergency_phone: string | null;
          operating_hours: string | null;
          is_24x7: boolean;
          country: string;
          state: string;
          district: string;
          city: string;
          pin_code: string;
          complete_address: string;
          latitude: number | null;
          longitude: number | null;
          last_inventory_updated_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          name: string;
          license_number: string;
          registration_number?: string | null;
          category?: BloodBankCategory;
          verification_status?: VerificationStatus;
          verified_at?: string | null;
          verified_by?: string | null;
          verification_notes?: string | null;
          verification_document_path?: string | null;
          contact_email: string;
          contact_phone: string;
          emergency_phone?: string | null;
          operating_hours?: string | null;
          is_24x7?: boolean;
          country?: string;
          state: string;
          district: string;
          city: string;
          pin_code: string;
          complete_address: string;
          latitude?: number | null;
          longitude?: number | null;
          last_inventory_updated_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          profile_id?: string;
          name?: string;
          license_number?: string;
          registration_number?: string | null;
          category?: BloodBankCategory;
          verification_status?: VerificationStatus;
          verified_at?: string | null;
          verified_by?: string | null;
          verification_notes?: string | null;
          verification_document_path?: string | null;
          contact_email?: string;
          contact_phone?: string;
          emergency_phone?: string | null;
          operating_hours?: string | null;
          is_24x7?: boolean;
          country?: string;
          state?: string;
          district?: string;
          city?: string;
          pin_code?: string;
          complete_address?: string;
          latitude?: number | null;
          longitude?: number | null;
          last_inventory_updated_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'blood_banks_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      donors: {
        Row: {
          id: string;
          profile_id: string;
          blood_group: BloodGroup;
          date_of_birth: string;
          gender: string | null;
          weight_kg: number | null;
          is_available: boolean;
          last_donation_date: string | null;
          next_eligible_date: string | null;
          medical_eligibility_notes: string | null;
          total_donations: number;
          country: string;
          state: string;
          district: string;
          city: string;
          pin_code: string;
          complete_address: string;
          latitude: number | null;
          longitude: number | null;
          share_contact_consent: boolean;
          share_live_location_consent: boolean;
          consent_updated_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          blood_group: BloodGroup;
          date_of_birth: string;
          gender?: string | null;
          weight_kg?: number | null;
          is_available?: boolean;
          last_donation_date?: string | null;
          next_eligible_date?: string | null;
          medical_eligibility_notes?: string | null;
          total_donations?: number;
          country?: string;
          state: string;
          district: string;
          city: string;
          pin_code: string;
          complete_address: string;
          latitude?: number | null;
          longitude?: number | null;
          share_contact_consent?: boolean;
          share_live_location_consent?: boolean;
          consent_updated_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          profile_id?: string;
          blood_group?: BloodGroup;
          date_of_birth?: string;
          gender?: string | null;
          weight_kg?: number | null;
          is_available?: boolean;
          last_donation_date?: string | null;
          next_eligible_date?: string | null;
          medical_eligibility_notes?: string | null;
          total_donations?: number;
          country?: string;
          state?: string;
          district?: string;
          city?: string;
          pin_code?: string;
          complete_address?: string;
          latitude?: number | null;
          longitude?: number | null;
          share_contact_consent?: boolean;
          share_live_location_consent?: boolean;
          consent_updated_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'donors_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      blood_inventory: {
        Row: {
          id: string;
          blood_bank_id: string;
          blood_group: BloodGroup;
          component: BloodComponent;
          total_units: number;
          reserved_units: number;
          available_units: number;
          expiry_date: string;
          batch_number: string;
          storage_location: string | null;
          status: InventoryStatus;
          last_updated_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          blood_bank_id: string;
          blood_group: BloodGroup;
          component: BloodComponent;
          total_units: number;
          reserved_units?: number;
          expiry_date: string;
          batch_number: string;
          storage_location?: string | null;
          status?: InventoryStatus;
          last_updated_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          blood_bank_id?: string;
          blood_group?: BloodGroup;
          component?: BloodComponent;
          total_units?: number;
          reserved_units?: number;
          expiry_date?: string;
          batch_number?: string;
          storage_location?: string | null;
          status?: InventoryStatus;
          last_updated_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'blood_inventory_blood_bank_id_fkey';
            columns: ['blood_bank_id'];
            isOneToOne: false;
            referencedRelation: 'blood_banks';
            referencedColumns: ['id'];
          }
        ];
      };
      blood_requests: {
        Row: {
          id: string;
          hospital_id: string;
          patient_reference: string;
          blood_group: BloodGroup;
          component: BloodComponent;
          units_required: number;
          units_fulfilled: number;
          required_at: string;
          urgency: UrgencyLevel;
          status: RequestStatus;
          clinical_notes: string | null;
          country: string;
          state: string;
          district: string;
          city: string;
          pin_code: string;
          complete_address: string;
          latitude: number | null;
          longitude: number | null;
          fulfilled_at: string | null;
          fulfilled_by_institution_type: InstitutionType | null;
          fulfilled_by_institution_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          hospital_id: string;
          patient_reference: string;
          blood_group: BloodGroup;
          component: BloodComponent;
          units_required: number;
          units_fulfilled?: number;
          required_at: string;
          urgency?: UrgencyLevel;
          status?: RequestStatus;
          clinical_notes?: string | null;
          country?: string;
          state: string;
          district: string;
          city: string;
          pin_code: string;
          complete_address: string;
          latitude?: number | null;
          longitude?: number | null;
          fulfilled_at?: string | null;
          fulfilled_by_institution_type?: InstitutionType | null;
          fulfilled_by_institution_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          hospital_id?: string;
          patient_reference?: string;
          blood_group?: BloodGroup;
          component?: BloodComponent;
          units_required?: number;
          units_fulfilled?: number;
          required_at?: string;
          urgency?: UrgencyLevel;
          status?: RequestStatus;
          clinical_notes?: string | null;
          country?: string;
          state?: string;
          district?: string;
          city?: string;
          pin_code?: string;
          complete_address?: string;
          latitude?: number | null;
          longitude?: number | null;
          fulfilled_at?: string | null;
          fulfilled_by_institution_type?: InstitutionType | null;
          fulfilled_by_institution_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'blood_requests_hospital_id_fkey';
            columns: ['hospital_id'];
            isOneToOne: false;
            referencedRelation: 'hospitals';
            referencedColumns: ['id'];
          }
        ];
      };
      request_matches: {
        Row: {
          id: string;
          request_id: string;
          match_level: MatchLevel;
          target_type: InstitutionType;
          target_blood_bank_id: string | null;
          target_hospital_id: string | null;
          matched_units_available: number;
          distance_km: number | null;
          inventory_last_updated_at: string | null;
          status: MatchStatus;
          inquiry_message: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          request_id: string;
          match_level: MatchLevel;
          target_type: InstitutionType;
          target_blood_bank_id?: string | null;
          target_hospital_id?: string | null;
          matched_units_available?: number;
          distance_km?: number | null;
          inventory_last_updated_at?: string | null;
          status?: MatchStatus;
          inquiry_message?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          request_id?: string;
          match_level?: MatchLevel;
          target_type?: InstitutionType;
          target_blood_bank_id?: string | null;
          target_hospital_id?: string | null;
          matched_units_available?: number;
          distance_km?: number | null;
          inventory_last_updated_at?: string | null;
          status?: MatchStatus;
          inquiry_message?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'request_matches_request_id_fkey';
            columns: ['request_id'];
            isOneToOne: false;
            referencedRelation: 'blood_requests';
            referencedColumns: ['id'];
          }
        ];
      };
      request_responses: {
        Row: {
          id: string;
          match_id: string;
          request_id: string;
          responder_profile_id: string;
          responder_type: InstitutionType;
          decision: ResponseDecision;
          offered_units: number;
          notes: string | null;
          responded_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          match_id: string;
          request_id: string;
          responder_profile_id: string;
          responder_type: InstitutionType;
          decision: ResponseDecision;
          offered_units?: number;
          notes?: string | null;
          responded_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          match_id?: string;
          request_id?: string;
          responder_profile_id?: string;
          responder_type?: InstitutionType;
          decision?: ResponseDecision;
          offered_units?: number;
          notes?: string | null;
          responded_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'request_responses_match_id_fkey';
            columns: ['match_id'];
            isOneToOne: false;
            referencedRelation: 'request_matches';
            referencedColumns: ['id'];
          }
        ];
      };
      donor_appointments: {
        Row: {
          id: string;
          donor_id: string;
          blood_bank_id: string;
          blood_request_id: string | null;
          scheduled_at: string;
          status: AppointmentStatus;
          approved_by: string | null;
          approved_at: string | null;
          completed_at: string | null;
          units_donated: number | null;
          donor_notes: string | null;
          bank_notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          donor_id: string;
          blood_bank_id: string;
          blood_request_id?: string | null;
          scheduled_at: string;
          status?: AppointmentStatus;
          approved_by?: string | null;
          approved_at?: string | null;
          completed_at?: string | null;
          units_donated?: number | null;
          donor_notes?: string | null;
          bank_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          donor_id?: string;
          blood_bank_id?: string;
          blood_request_id?: string | null;
          scheduled_at?: string;
          status?: AppointmentStatus;
          approved_by?: string | null;
          approved_at?: string | null;
          completed_at?: string | null;
          units_donated?: number | null;
          donor_notes?: string | null;
          bank_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'donor_appointments_donor_id_fkey';
            columns: ['donor_id'];
            isOneToOne: false;
            referencedRelation: 'donors';
            referencedColumns: ['id'];
          }
        ];
      };
      notifications: {
        Row: {
          id: string;
          recipient_profile_id: string;
          type: NotificationType;
          title: string;
          message: string;
          related_entity_type: string | null;
          related_entity_id: string | null;
          is_read: boolean;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          recipient_profile_id: string;
          type: NotificationType;
          title: string;
          message: string;
          related_entity_type?: string | null;
          related_entity_id?: string | null;
          is_read?: boolean;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          recipient_profile_id?: string;
          type?: NotificationType;
          title?: string;
          message?: string;
          related_entity_type?: string | null;
          related_entity_id?: string | null;
          is_read?: boolean;
          read_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          actor_profile_id: string | null;
          actor_role: UserRole | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          old_data: Json | null;
          new_data: Json | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_profile_id?: string | null;
          actor_role?: UserRole | null;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          old_data?: Json | null;
          new_data?: Json | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          actor_profile_id?: string | null;
          actor_role?: UserRole | null;
          action?: string;
          entity_type?: string;
          entity_id?: string | null;
          old_data?: Json | null;
          new_data?: Json | null;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      available_blood_stock_summary: {
        Row: {
          blood_bank_id: string;
          blood_bank_name: string;
          category: BloodBankCategory;
          city: string;
          district: string;
          state: string;
          pin_code: string;
          latitude: number | null;
          longitude: number | null;
          is_24x7: boolean;
          operating_hours: string | null;
          blood_group: BloodGroup;
          component: BloodComponent;
          available_units: number;
          nearest_expiry_date: string;
          last_updated_at: string;
        };
        Relationships: [];
      };
    };
    Functions: {
      find_level_1_blood_bank_matches: {
        Args: {
          p_request_id: string;
          p_max_distance_km?: number;
        };
        Returns: {
          blood_bank_id: string;
          blood_bank_name: string;
          category: BloodBankCategory;
          city: string;
          district: string;
          state: string;
          pin_code: string;
          contact_phone: string;
          emergency_phone: string | null;
          is_24x7: boolean;
          available_units: number;
          nearest_expiry_date: string;
          last_updated_at: string;
          distance_km: number | null;
        }[];
      };
      find_level_2_coordination_matches: {
        Args: {
          p_request_id: string;
          p_max_distance_km?: number;
        };
        Returns: {
          hospital_id: string;
          institution_name: string;
          facility_type: HospitalFacilityType;
          city: string;
          district: string;
          state: string;
          pin_code: string;
          contact_phone: string;
          emergency_phone: string | null;
          distance_km: number | null;
        }[];
      };
      refresh_expired_blood_requests: {
        Args: Record<string, never>;
        Returns: number;
      };
    };
    Enums: {
      user_role: UserRole;
      verification_status: VerificationStatus;
      hospital_facility_type: HospitalFacilityType;
      blood_bank_category: BloodBankCategory;
      blood_group_type: BloodGroup;
      blood_component_type: BloodComponent;
      inventory_status: InventoryStatus;
      urgency_level: UrgencyLevel;
      request_status: RequestStatus;
      match_level_type: MatchLevel;
      institution_type: InstitutionType;
      match_status: MatchStatus;
      response_decision: ResponseDecision;
      appointment_status: AppointmentStatus;
      notification_type: NotificationType;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}
