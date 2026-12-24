export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      calendar_items: {
        Row: {
          created_at: string
          ends_on: string
          id: string
          is_demo: boolean
          kind: Database["public"]["Enums"]["calendar_kind"]
          semester_id: string
          starts_on: string
          title: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_on: string
          id?: string
          is_demo?: boolean
          kind: Database["public"]["Enums"]["calendar_kind"]
          semester_id: string
          starts_on: string
          title: NonNullable<Json>
        }
        Update: {
          created_at?: string
          ends_on?: string
          id?: string
          is_demo?: boolean
          kind?: Database["public"]["Enums"]["calendar_kind"]
          semester_id?: string
          starts_on?: string
          title?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "calendar_items_semester_id_fkey"
            columns: ["semester_id"]
            isOneToOne: false
            referencedRelation: "semesters"
            referencedColumns: ["id"]
          },
        ]
      }
      class_meetings: {
        Row: {
          class_id: string
          created_at: string
          end_time: string
          id: string
          is_demo: boolean
          room: string
          start_time: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          class_id: string
          created_at?: string
          end_time: string
          id?: string
          is_demo?: boolean
          room: string
          start_time: string
          weekday: number
        }
        Update: {
          class_id?: string
          created_at?: string
          end_time?: string
          id?: string
          is_demo?: boolean
          room?: string
          start_time?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "class_meetings_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      class_sessions: {
        Row: {
          change_reason: string | null
          class_id: string
          created_at: string
          ends_at: string
          id: string
          is_demo: boolean
          meeting_url: string | null
          mode: Database["public"]["Enums"]["session_mode"]
          number: number
          original_starts_at: string | null
          room: string | null
          starts_at: string
          status: Database["public"]["Enums"]["session_status"]
          topic: string | null
          type: Database["public"]["Enums"]["session_type"]
        }
        ComputedFields: never
        Insert: {
          change_reason?: string | null
          class_id: string
          created_at?: string
          ends_at: string
          id?: string
          is_demo?: boolean
          meeting_url?: string | null
          mode?: Database["public"]["Enums"]["session_mode"]
          number: number
          original_starts_at?: string | null
          room?: string | null
          starts_at: string
          status?: Database["public"]["Enums"]["session_status"]
          topic?: string | null
          type: Database["public"]["Enums"]["session_type"]
        }
        Update: {
          change_reason?: string | null
          class_id?: string
          created_at?: string
          ends_at?: string
          id?: string
          is_demo?: boolean
          meeting_url?: string | null
          mode?: Database["public"]["Enums"]["session_mode"]
          number?: number
          original_starts_at?: string | null
          room?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["session_status"]
          topic?: string | null
          type?: Database["public"]["Enums"]["session_type"]
        }
        Relationships: [
          {
            foreignKeyName: "class_sessions_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      classes: {
        Row: {
          capacity: number
          course_id: string
          created_at: string
          grades_published_at: string | null
          id: string
          is_demo: boolean
          lecturer_id: string
          section: string
          semester_id: string
          weight_assignment: number
          weight_uas: number
          weight_uts: number
        }
        ComputedFields: never
        Insert: {
          capacity: number
          course_id: string
          created_at?: string
          grades_published_at?: string | null
          id?: string
          is_demo?: boolean
          lecturer_id: string
          section: string
          semester_id: string
          weight_assignment?: number
          weight_uas?: number
          weight_uts?: number
        }
        Update: {
          capacity?: number
          course_id?: string
          created_at?: string
          grades_published_at?: string | null
          id?: string
          is_demo?: boolean
          lecturer_id?: string
          section?: string
          semester_id?: string
          weight_assignment?: number
          weight_uas?: number
          weight_uts?: number
        }
        Relationships: [
          {
            foreignKeyName: "classes_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "classes_lecturer_id_fkey"
            columns: ["lecturer_id"]
            isOneToOne: false
            referencedRelation: "lecturer_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "classes_lecturer_id_fkey"
            columns: ["lecturer_id"]
            isOneToOne: false
            referencedRelation: "lecturers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "classes_semester_id_fkey"
            columns: ["semester_id"]
            isOneToOne: false
            referencedRelation: "semesters"
            referencedColumns: ["id"]
          },
        ]
      }
      course_prerequisites: {
        Row: {
          course_id: string
          created_at: string
          id: string
          is_demo: boolean
          required_course_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          is_demo?: boolean
          required_course_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          is_demo?: boolean
          required_course_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_prerequisites_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_prerequisites_required_course_id_fkey"
            columns: ["required_course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          code: string
          created_at: string
          id: string
          is_demo: boolean
          is_required: boolean
          kind: Database["public"]["Enums"]["course_kind"]
          name: NonNullable<Json>
          recommended_semester: number
          sks: number
          study_program_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_demo?: boolean
          is_required?: boolean
          kind?: Database["public"]["Enums"]["course_kind"]
          name: NonNullable<Json>
          recommended_semester: number
          sks: number
          study_program_id: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_demo?: boolean
          is_required?: boolean
          kind?: Database["public"]["Enums"]["course_kind"]
          name?: NonNullable<Json>
          recommended_semester?: number
          sks?: number
          study_program_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "courses_study_program_id_fkey"
            columns: ["study_program_id"]
            isOneToOne: false
            referencedRelation: "study_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      demo_state: {
        Row: {
          created_at: string
          generated_at: string | null
          id: string
          is_demo: boolean
          is_only_row: boolean
          live_class_id: string | null
          period: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          generated_at?: string | null
          id?: string
          is_demo?: boolean
          is_only_row?: boolean
          live_class_id?: string | null
          period?: string
        }
        Update: {
          created_at?: string
          generated_at?: string | null
          id?: string
          is_demo?: boolean
          is_only_row?: boolean
          live_class_id?: string | null
          period?: string
        }
        Relationships: [
          {
            foreignKeyName: "demo_state_live_class_id_fkey"
            columns: ["live_class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      enrollments: {
        Row: {
          class_id: string
          created_at: string
          id: string
          is_demo: boolean
          student_id: string
        }
        ComputedFields: never
        Insert: {
          class_id: string
          created_at?: string
          id?: string
          is_demo?: boolean
          student_id: string
        }
        Update: {
          class_id?: string
          created_at?: string
          id?: string
          is_demo?: boolean
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      faculties: {
        Row: {
          code: string
          created_at: string
          id: string
          is_demo: boolean
          name: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_demo?: boolean
          name: NonNullable<Json>
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_demo?: boolean
          name?: NonNullable<Json>
        }
        Relationships: []
      }
      grades: {
        Row: {
          assignment_score: number | null
          created_at: string
          enrollment_id: string
          final_score: number | null
          id: string
          is_demo: boolean
          letter: string | null
          points: number | null
          uas_score: number | null
          uts_score: number | null
        }
        ComputedFields: never
        Insert: {
          assignment_score?: number | null
          created_at?: string
          enrollment_id: string
          final_score?: number | null
          id?: string
          is_demo?: boolean
          letter?: string | null
          points?: number | null
          uas_score?: number | null
          uts_score?: number | null
        }
        Update: {
          assignment_score?: number | null
          created_at?: string
          enrollment_id?: string
          final_score?: number | null
          id?: string
          is_demo?: boolean
          letter?: string | null
          points?: number | null
          uas_score?: number | null
          uts_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "grades_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: true
            referencedRelation: "enrollments"
            referencedColumns: ["id"]
          },
        ]
      }
      krs: {
        Row: {
          created_at: string
          id: string
          is_demo: boolean
          note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          semester_id: string
          status: Database["public"]["Enums"]["krs_status"]
          student_id: string
          submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_demo?: boolean
          note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          semester_id: string
          status?: Database["public"]["Enums"]["krs_status"]
          student_id: string
          submitted_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_demo?: boolean
          note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          semester_id?: string
          status?: Database["public"]["Enums"]["krs_status"]
          student_id?: string
          submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "krs_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "lecturer_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "krs_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "lecturers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "krs_semester_id_fkey"
            columns: ["semester_id"]
            isOneToOne: false
            referencedRelation: "semesters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "krs_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      krs_items: {
        Row: {
          class_id: string
          created_at: string
          id: string
          is_demo: boolean
          krs_id: string
        }
        ComputedFields: never
        Insert: {
          class_id: string
          created_at?: string
          id?: string
          is_demo?: boolean
          krs_id: string
        }
        Update: {
          class_id?: string
          created_at?: string
          id?: string
          is_demo?: boolean
          krs_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "krs_items_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "krs_items_krs_id_fkey"
            columns: ["krs_id"]
            isOneToOne: false
            referencedRelation: "krs"
            referencedColumns: ["id"]
          },
        ]
      }
      lecturers: {
        Row: {
          created_at: string
          faculty_id: string
          id: string
          is_demo: boolean
          nidn: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          faculty_id: string
          id?: string
          is_demo?: boolean
          nidn: string
          profile_id: string
        }
        Update: {
          created_at?: string
          faculty_id?: string
          id?: string
          is_demo?: boolean
          nidn?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lecturers_faculty_id_fkey"
            columns: ["faculty_id"]
            isOneToOne: false
            referencedRelation: "faculties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lecturers_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          href: string | null
          id: string
          is_demo: boolean
          message_key: string
          params: NonNullable<Json>
          profile_id: string
          read_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          href?: string | null
          id?: string
          is_demo?: boolean
          message_key: string
          params?: NonNullable<Json>
          profile_id: string
          read_at?: string | null
        }
        Update: {
          created_at?: string
          href?: string | null
          id?: string
          is_demo?: boolean
          message_key?: string
          params?: NonNullable<Json>
          profile_id?: string
          read_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          auth_user_id: string | null
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          is_demo: boolean
          is_demo_account: boolean
          is_owner: boolean
          role: Database["public"]["Enums"]["user_role"]
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name: string
          id?: string
          is_demo?: boolean
          is_demo_account?: boolean
          is_owner?: boolean
          role: Database["public"]["Enums"]["user_role"]
        }
        Update: {
          auth_user_id?: string | null
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_demo?: boolean
          is_demo_account?: boolean
          is_owner?: boolean
          role?: Database["public"]["Enums"]["user_role"]
        }
        Relationships: []
      }
      semesters: {
        Row: {
          academic_year: string
          created_at: string
          ends_on: string
          id: string
          is_active: boolean
          is_demo: boolean
          krs_closes_at: string
          krs_opens_at: string
          starts_on: string
          term: Database["public"]["Enums"]["semester_term"]
        }
        ComputedFields: never
        Insert: {
          academic_year: string
          created_at?: string
          ends_on: string
          id?: string
          is_active?: boolean
          is_demo?: boolean
          krs_closes_at: string
          krs_opens_at: string
          starts_on: string
          term: Database["public"]["Enums"]["semester_term"]
        }
        Update: {
          academic_year?: string
          created_at?: string
          ends_on?: string
          id?: string
          is_active?: boolean
          is_demo?: boolean
          krs_closes_at?: string
          krs_opens_at?: string
          starts_on?: string
          term?: Database["public"]["Enums"]["semester_term"]
        }
        Relationships: []
      }
      students: {
        Row: {
          advisor_id: string | null
          created_at: string
          entry_year: number
          id: string
          is_demo: boolean
          nim: string
          profile_id: string
          status: Database["public"]["Enums"]["student_status"]
          study_program_id: string
        }
        ComputedFields: never
        Insert: {
          advisor_id?: string | null
          created_at?: string
          entry_year: number
          id?: string
          is_demo?: boolean
          nim: string
          profile_id: string
          status?: Database["public"]["Enums"]["student_status"]
          study_program_id: string
        }
        Update: {
          advisor_id?: string | null
          created_at?: string
          entry_year?: number
          id?: string
          is_demo?: boolean
          nim?: string
          profile_id?: string
          status?: Database["public"]["Enums"]["student_status"]
          study_program_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "students_advisor_id_fkey"
            columns: ["advisor_id"]
            isOneToOne: false
            referencedRelation: "lecturer_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_advisor_id_fkey"
            columns: ["advisor_id"]
            isOneToOne: false
            referencedRelation: "lecturers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_study_program_id_fkey"
            columns: ["study_program_id"]
            isOneToOne: false
            referencedRelation: "study_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      study_programs: {
        Row: {
          code: string
          created_at: string
          degree: string
          faculty_id: string
          fee_per_sks: number
          id: string
          is_demo: boolean
          name: NonNullable<Json>
          registration_fee: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          degree: string
          faculty_id: string
          fee_per_sks: number
          id?: string
          is_demo?: boolean
          name: NonNullable<Json>
          registration_fee: number
        }
        Update: {
          code?: string
          created_at?: string
          degree?: string
          faculty_id?: string
          fee_per_sks?: number
          id?: string
          is_demo?: boolean
          name?: NonNullable<Json>
          registration_fee?: number
        }
        Relationships: [
          {
            foreignKeyName: "study_programs_faculty_id_fkey"
            columns: ["faculty_id"]
            isOneToOne: false
            referencedRelation: "faculties"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      lecturer_directory: {
        Row: {
          faculty_id: string | null
          full_name: string | null
          id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "lecturers_faculty_id_fkey"
            columns: ["faculty_id"]
            isOneToOne: false
            referencedRelation: "faculties"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      activate_semester: { Args: { p_semester_id: string }; Returns: undefined }
      advises: { Args: { p_student_id: string }; Returns: boolean }
      can_read_grade: { Args: { p_enrollment_id: string }; Returns: boolean }
      cancel_session: {
        Args: { p_reason: string; p_session_id: string }
        Returns: undefined
      }
      class_people: {
        Args: { p_class_id: string }
        Returns: {
          full_name: string
          nim: string
          student_id: string
        }[]
      }
      class_seats: {
        Args: { p_semester_id: string }
        Returns: {
          class_id: string
          taken: number
        }[]
      }
      course_results: {
        Args: { p_student_id: string }
        Returns: {
          course_id: string
          letter: string
          points: number
          semester_id: string
          sks: number
          starts_on: string
        }[]
      }
      create_class: {
        Args: {
          p_capacity: number
          p_course_id: string
          p_end_time?: string
          p_lecturer_id: string
          p_room?: string
          p_section: string
          p_semester_id: string
          p_start_time?: string
          p_weekday?: number
        }
        Returns: string
      }
      current_profile_id: { Args: Record<PropertyKey, never>; Returns: string }
      current_role_name: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["user_role"]
      }
      delete_class: { Args: { p_class_id: string }; Returns: undefined }
      delete_person: { Args: { p_profile_id: string }; Returns: undefined }
      is_enrolled: { Args: { p_class_id: string }; Returns: boolean }
      is_localized: { Args: { value: Json }; Returns: boolean }
      is_public_demo_account: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      my_advisees: {
        Args: Record<PropertyKey, never>
        Returns: {
          entry_year: number
          full_name: string
          nim: string
          status: Database["public"]["Enums"]["student_status"]
          student_id: string
          study_program_id: string
        }[]
      }
      notify_class: {
        Args: { p_class_id: string; p_message_key: string; p_params: Json }
        Returns: undefined
      }
      notify_person: {
        Args: {
          p_href: string
          p_is_demo: boolean
          p_message_key: string
          p_params: Json
          p_profile_id: string
        }
        Returns: undefined
      }
      replace_demo_data: {
        Args: { p_payload: Json; p_period: string }
        Returns: undefined
      }
      require_admin: { Args: Record<PropertyKey, never>; Returns: undefined }
      reschedule_session: {
        Args: {
          p_ends_at: string
          p_meeting_url: string
          p_mode: Database["public"]["Enums"]["session_mode"]
          p_reason: string
          p_room: string
          p_session_id: string
          p_starts_at: string
        }
        Returns: undefined
      }
      review_krs: {
        Args: {
          p_decision: Database["public"]["Enums"]["krs_status"]
          p_krs_id: string
          p_note?: string
        }
        Returns: undefined
      }
      save_krs_draft: { Args: { p_class_ids: string[] }; Returns: string }
      save_person: {
        Args: {
          p_advisor_id?: string
          p_entry_year?: number
          p_faculty_id?: string
          p_full_name: string
          p_number: string
          p_profile_id?: string
          p_role: Database["public"]["Enums"]["user_role"]
          p_study_program_id?: string
        }
        Returns: string
      }
      seats_taken: {
        Args: { p_class_id: string; p_except_student_id?: string }
        Returns: number
      }
      sks_limit: {
        Args: { p_semester_id: string; p_student_id: string }
        Returns: number
      }
      start_live_class: {
        Args: { p_lecturer_profile_id: string; p_student_profile_id: string }
        Returns: string
      }
      student_record: {
        Args: { p_student_id: string }
        Returns: {
          academic_year: string
          code: string
          course_id: string
          letter: string
          name: Json
          points: number
          semester_id: string
          sks: number
          starts_on: string
          term: Database["public"]["Enums"]["semester_term"]
        }[]
      }
      submit_krs: { Args: { p_krs_id: string }; Returns: undefined }
      teaches: { Args: { p_class_id: string }; Returns: boolean }
      update_class: {
        Args: {
          p_capacity: number
          p_class_id: string
          p_lecturer_id: string
          p_section: string
        }
        Returns: undefined
      }
    }
    Enums: {
      calendar_kind:
        | "registration"
        | "krs"
        | "lectures"
        | "uts"
        | "uas"
        | "grades"
        | "thesis_defense"
        | "graduation"
        | "holiday"
      course_kind: "regular" | "thesis"
      krs_status: "draft" | "submitted" | "approved" | "rejected"
      semester_term: "ganjil" | "genap"
      session_mode: "onsite" | "online"
      session_status: "scheduled" | "cancelled"
      session_type: "lecture" | "uts" | "uas"
      student_status:
        | "active"
        | "on_leave"
        | "inactive"
        | "graduated"
        | "withdrawn"
      user_role: "student" | "lecturer" | "parent" | "admin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      calendar_kind: [
        "registration",
        "krs",
        "lectures",
        "uts",
        "uas",
        "grades",
        "thesis_defense",
        "graduation",
        "holiday",
      ],
      course_kind: ["regular", "thesis"],
      krs_status: ["draft", "submitted", "approved", "rejected"],
      semester_term: ["ganjil", "genap"],
      session_mode: ["onsite", "online"],
      session_status: ["scheduled", "cancelled"],
      session_type: ["lecture", "uts", "uas"],
      student_status: [
        "active",
        "on_leave",
        "inactive",
        "graduated",
        "withdrawn",
      ],
      user_role: ["student", "lecturer", "parent", "admin"],
    },
  },
} as const
