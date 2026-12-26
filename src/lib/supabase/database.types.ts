export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2";
  };
  public: {
    Tables: {
      activity_claims: {
        Row: {
          created_at: string;
          decided_at: string | null;
          file_path: string;
          held_on: string;
          id: string;
          is_demo: boolean;
          kind: string;
          note: string | null;
          points: number;
          status: string;
          student_id: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          decided_at?: string | null;
          file_path: string;
          held_on: string;
          id?: string;
          is_demo?: boolean;
          kind: string;
          note?: string | null;
          points: number;
          status?: string;
          student_id: string;
          title: string;
        };
        Update: {
          created_at?: string;
          decided_at?: string | null;
          file_path?: string;
          held_on?: string;
          id?: string;
          is_demo?: boolean;
          kind?: string;
          note?: string | null;
          points?: number;
          status?: string;
          student_id?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "activity_claims_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      announcements: {
        Row: {
          author_id: string;
          body: string;
          class_id: string | null;
          created_at: string;
          id: string;
          is_demo: boolean;
          scope: Database["public"]["Enums"]["announcement_scope"];
          study_program_id: string | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          body: string;
          class_id?: string | null;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          scope: Database["public"]["Enums"]["announcement_scope"];
          study_program_id?: string | null;
          title: string;
        };
        Update: {
          author_id?: string;
          body?: string;
          class_id?: string | null;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          scope?: Database["public"]["Enums"]["announcement_scope"];
          study_program_id?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "announcements_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "announcements_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "announcements_study_program_id_fkey";
            columns: ["study_program_id"];
            isOneToOne: false;
            referencedRelation: "study_programs";
            referencedColumns: ["id"];
          },
        ];
      };
      assignments: {
        Row: {
          allow_late: boolean;
          attachment_path: string | null;
          class_id: string;
          created_at: string;
          due_at: string;
          group_max: number | null;
          group_min: number | null;
          group_mode: string | null;
          groups_close_at: string | null;
          id: string;
          instructions: string;
          is_demo: boolean;
          scores_published_at: string | null;
          session_id: string | null;
          title: string;
          add_group: string | null;
        };
        ComputedFields: "add_group";
        Insert: {
          allow_late?: boolean;
          attachment_path?: string | null;
          class_id: string;
          created_at?: string;
          due_at: string;
          group_max?: number | null;
          group_min?: number | null;
          group_mode?: string | null;
          groups_close_at?: string | null;
          id?: string;
          instructions?: string;
          is_demo?: boolean;
          scores_published_at?: string | null;
          session_id?: string | null;
          title: string;
        };
        Update: {
          allow_late?: boolean;
          attachment_path?: string | null;
          class_id?: string;
          created_at?: string;
          due_at?: string;
          group_max?: number | null;
          group_min?: number | null;
          group_mode?: string | null;
          groups_close_at?: string | null;
          id?: string;
          instructions?: string;
          is_demo?: boolean;
          scores_published_at?: string | null;
          session_id?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assignments_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignments_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "class_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      assistant_applications: {
        Row: {
          code: string | null;
          created_at: string;
          decided_at: string | null;
          id: string;
          is_demo: boolean;
          note: string | null;
          reason: string;
          semester_id: string;
          status: string;
          student_id: string;
          vacancy_id: string;
        };
        ComputedFields: never;
        Insert: {
          code?: string | null;
          created_at?: string;
          decided_at?: string | null;
          id?: string;
          is_demo?: boolean;
          note?: string | null;
          reason: string;
          semester_id: string;
          status?: string;
          student_id: string;
          vacancy_id: string;
        };
        Update: {
          code?: string | null;
          created_at?: string;
          decided_at?: string | null;
          id?: string;
          is_demo?: boolean;
          note?: string | null;
          reason?: string;
          semester_id?: string;
          status?: string;
          student_id?: string;
          vacancy_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assistant_applications_semester_id_fkey";
            columns: ["semester_id"];
            isOneToOne: false;
            referencedRelation: "semesters";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assistant_applications_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assistant_applications_vacancy_id_fkey";
            columns: ["vacancy_id"];
            isOneToOne: false;
            referencedRelation: "assistant_vacancies";
            referencedColumns: ["id"];
          },
        ];
      };
      assistant_hours: {
        Row: {
          activity: string;
          application_id: string;
          created_at: string;
          feedback: string | null;
          hours: number;
          id: string;
          is_demo: boolean;
          status: Database["public"]["Enums"]["guidance_status"];
          worked_on: string;
        };
        ComputedFields: never;
        Insert: {
          activity: string;
          application_id: string;
          created_at?: string;
          feedback?: string | null;
          hours: number;
          id?: string;
          is_demo?: boolean;
          status?: Database["public"]["Enums"]["guidance_status"];
          worked_on: string;
        };
        Update: {
          activity?: string;
          application_id?: string;
          created_at?: string;
          feedback?: string | null;
          hours?: number;
          id?: string;
          is_demo?: boolean;
          status?: Database["public"]["Enums"]["guidance_status"];
          worked_on?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assistant_hours_application_id_fkey";
            columns: ["application_id"];
            isOneToOne: false;
            referencedRelation: "assistant_applications";
            referencedColumns: ["id"];
          },
        ];
      };
      assistant_vacancies: {
        Row: {
          class_id: string | null;
          closes_at: string;
          created_at: string;
          description: string;
          id: string;
          is_demo: boolean;
          location: string | null;
          places: number;
          semester_id: string;
          shifts: string | null;
          unit: string | null;
        };
        ComputedFields: never;
        Insert: {
          class_id?: string | null;
          closes_at: string;
          created_at?: string;
          description: string;
          id?: string;
          is_demo?: boolean;
          location?: string | null;
          places: number;
          semester_id: string;
          shifts?: string | null;
          unit?: string | null;
        };
        Update: {
          class_id?: string | null;
          closes_at?: string;
          created_at?: string;
          description?: string;
          id?: string;
          is_demo?: boolean;
          location?: string | null;
          places?: number;
          semester_id?: string;
          shifts?: string | null;
          unit?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "assistant_vacancies_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: true;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assistant_vacancies_semester_id_fkey";
            columns: ["semester_id"];
            isOneToOne: false;
            referencedRelation: "semesters";
            referencedColumns: ["id"];
          },
        ];
      };
      attendance: {
        Row: {
          checked_in_at: string | null;
          created_at: string;
          id: string;
          is_demo: boolean;
          method: Database["public"]["Enums"]["attendance_method"];
          session_id: string;
          status: Database["public"]["Enums"]["attendance_status"];
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          checked_in_at?: string | null;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          method: Database["public"]["Enums"]["attendance_method"];
          session_id: string;
          status: Database["public"]["Enums"]["attendance_status"];
          student_id: string;
        };
        Update: {
          checked_in_at?: string | null;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          method?: Database["public"]["Enums"]["attendance_method"];
          session_id?: string;
          status?: Database["public"]["Enums"]["attendance_status"];
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "class_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendance_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      attendance_windows: {
        Row: {
          closed_at: string | null;
          created_at: string;
          id: string;
          is_demo: boolean;
          late_after: string;
          opened_at: string;
          session_id: string;
        };
        ComputedFields: never;
        Insert: {
          closed_at?: string | null;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          late_after: string;
          opened_at?: string;
          session_id: string;
        };
        Update: {
          closed_at?: string | null;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          late_after?: string;
          opened_at?: string;
          session_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_windows_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: true;
            referencedRelation: "class_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_id: string;
          after: Json | null;
          before: Json | null;
          created_at: string;
          entity: string;
          entity_id: string;
          id: string;
          is_demo: boolean;
          reason: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id: string;
          after?: Json | null;
          before?: Json | null;
          created_at?: string;
          entity: string;
          entity_id: string;
          id?: string;
          is_demo?: boolean;
          reason?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string;
          after?: Json | null;
          before?: Json | null;
          created_at?: string;
          entity?: string;
          entity_id?: string;
          id?: string;
          is_demo?: boolean;
          reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      bill_installments: {
        Row: {
          amount: number;
          bill_id: string;
          created_at: string;
          due_at: string;
          id: string;
          is_demo: boolean;
          number: number;
          paid_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          bill_id: string;
          created_at?: string;
          due_at: string;
          id?: string;
          is_demo?: boolean;
          number: number;
          paid_at?: string | null;
        };
        Update: {
          amount?: number;
          bill_id?: string;
          created_at?: string;
          due_at?: string;
          id?: string;
          is_demo?: boolean;
          number?: number;
          paid_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "bill_installments_bill_id_fkey";
            columns: ["bill_id"];
            isOneToOne: false;
            referencedRelation: "bills";
            referencedColumns: ["id"];
          },
        ];
      };
      bill_items: {
        Row: {
          amount: number;
          bill_id: string;
          created_at: string;
          description: string | null;
          id: string;
          is_demo: boolean;
          kind: string;
          quantity: number;
          source: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          bill_id: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_demo?: boolean;
          kind: string;
          quantity?: number;
          source?: string | null;
        };
        Update: {
          amount?: number;
          bill_id?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_demo?: boolean;
          kind?: string;
          quantity?: number;
          source?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "bill_items_bill_id_fkey";
            columns: ["bill_id"];
            isOneToOne: false;
            referencedRelation: "bills";
            referencedColumns: ["id"];
          },
        ];
      };
      bills: {
        Row: {
          created_at: string;
          due_at: string;
          id: string;
          is_demo: boolean;
          kind: Database["public"]["Enums"]["bill_kind"];
          paid_at: string | null;
          semester_id: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          due_at: string;
          id?: string;
          is_demo?: boolean;
          kind: Database["public"]["Enums"]["bill_kind"];
          paid_at?: string | null;
          semester_id: string;
          student_id: string;
        };
        Update: {
          created_at?: string;
          due_at?: string;
          id?: string;
          is_demo?: boolean;
          kind?: Database["public"]["Enums"]["bill_kind"];
          paid_at?: string | null;
          semester_id?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "bills_semester_id_fkey";
            columns: ["semester_id"];
            isOneToOne: false;
            referencedRelation: "semesters";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bills_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      calendar_items: {
        Row: {
          created_at: string;
          ends_on: string;
          id: string;
          is_demo: boolean;
          kind: Database["public"]["Enums"]["calendar_kind"];
          semester_id: string;
          starts_on: string;
          title: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ends_on: string;
          id?: string;
          is_demo?: boolean;
          kind: Database["public"]["Enums"]["calendar_kind"];
          semester_id: string;
          starts_on: string;
          title: NonNullable<Json>;
        };
        Update: {
          created_at?: string;
          ends_on?: string;
          id?: string;
          is_demo?: boolean;
          kind?: Database["public"]["Enums"]["calendar_kind"];
          semester_id?: string;
          starts_on?: string;
          title?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "calendar_items_semester_id_fkey";
            columns: ["semester_id"];
            isOneToOne: false;
            referencedRelation: "semesters";
            referencedColumns: ["id"];
          },
        ];
      };
      campus_notes: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          is_demo: boolean;
          kind: string;
          position: number;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          kind: string;
          position: number;
          title: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          kind?: string;
          position?: number;
          title?: string;
        };
        Relationships: [];
      };
      card_openings: {
        Row: {
          created_at: string;
          id: string;
          is_demo: boolean;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          student_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "card_openings_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: true;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      ceremonies: {
        Row: {
          created_at: string;
          ends_at: string;
          id: string;
          is_demo: boolean;
          location: string;
          quota: number;
          registration_closes_at: string;
          starts_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ends_at: string;
          id?: string;
          is_demo?: boolean;
          location: string;
          quota: number;
          registration_closes_at: string;
          starts_at: string;
        };
        Update: {
          created_at?: string;
          ends_at?: string;
          id?: string;
          is_demo?: boolean;
          location?: string;
          quota?: number;
          registration_closes_at?: string;
          starts_at?: string;
        };
        Relationships: [];
      };
      ceremony_registrations: {
        Row: {
          ceremony_id: string;
          checked_in_at: string | null;
          created_at: string;
          guests: number;
          id: string;
          is_demo: boolean;
          seat_number: number;
          student_id: string;
          toga_size: string;
        };
        ComputedFields: never;
        Insert: {
          ceremony_id: string;
          checked_in_at?: string | null;
          created_at?: string;
          guests: number;
          id?: string;
          is_demo?: boolean;
          seat_number: number;
          student_id: string;
          toga_size: string;
        };
        Update: {
          ceremony_id?: string;
          checked_in_at?: string | null;
          created_at?: string;
          guests?: number;
          id?: string;
          is_demo?: boolean;
          seat_number?: number;
          student_id?: string;
          toga_size?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ceremony_registrations_ceremony_id_fkey";
            columns: ["ceremony_id"];
            isOneToOne: false;
            referencedRelation: "ceremonies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ceremony_registrations_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      class_meetings: {
        Row: {
          class_id: string;
          created_at: string;
          end_time: string;
          id: string;
          is_demo: boolean;
          room: string;
          start_time: string;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          class_id: string;
          created_at?: string;
          end_time: string;
          id?: string;
          is_demo?: boolean;
          room: string;
          start_time: string;
          weekday: number;
        };
        Update: {
          class_id?: string;
          created_at?: string;
          end_time?: string;
          id?: string;
          is_demo?: boolean;
          room?: string;
          start_time?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "class_meetings_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
        ];
      };
      class_sessions: {
        Row: {
          change_reason: string | null;
          class_id: string;
          created_at: string;
          ends_at: string;
          id: string;
          is_demo: boolean;
          meeting_url: string | null;
          mode: Database["public"]["Enums"]["session_mode"];
          number: number;
          original_starts_at: string | null;
          room: string | null;
          starts_at: string;
          status: Database["public"]["Enums"]["session_status"];
          topic: string | null;
          type: Database["public"]["Enums"]["session_type"];
        };
        ComputedFields: never;
        Insert: {
          change_reason?: string | null;
          class_id: string;
          created_at?: string;
          ends_at: string;
          id?: string;
          is_demo?: boolean;
          meeting_url?: string | null;
          mode?: Database["public"]["Enums"]["session_mode"];
          number: number;
          original_starts_at?: string | null;
          room?: string | null;
          starts_at: string;
          status?: Database["public"]["Enums"]["session_status"];
          topic?: string | null;
          type: Database["public"]["Enums"]["session_type"];
        };
        Update: {
          change_reason?: string | null;
          class_id?: string;
          created_at?: string;
          ends_at?: string;
          id?: string;
          is_demo?: boolean;
          meeting_url?: string | null;
          mode?: Database["public"]["Enums"]["session_mode"];
          number?: number;
          original_starts_at?: string | null;
          room?: string | null;
          starts_at?: string;
          status?: Database["public"]["Enums"]["session_status"];
          topic?: string | null;
          type?: Database["public"]["Enums"]["session_type"];
        };
        Relationships: [
          {
            foreignKeyName: "class_sessions_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
        ];
      };
      class_syllabi: {
        Row: {
          class_id: string;
          created_at: string;
          description: string;
          id: string;
          is_demo: boolean;
          outcomes: string[];
          published_at: string | null;
          readings: string[];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          class_id: string;
          created_at?: string;
          description?: string;
          id?: string;
          is_demo?: boolean;
          outcomes?: string[];
          published_at?: string | null;
          readings?: string[];
          updated_at?: string;
        };
        Update: {
          class_id?: string;
          created_at?: string;
          description?: string;
          id?: string;
          is_demo?: boolean;
          outcomes?: string[];
          published_at?: string | null;
          readings?: string[];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "class_syllabi_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: true;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
        ];
      };
      class_waitlist: {
        Row: {
          class_id: string;
          created_at: string;
          id: string;
          is_demo: boolean;
          joined_at: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          class_id: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          joined_at?: string;
          student_id: string;
        };
        Update: {
          class_id?: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          joined_at?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "class_waitlist_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_waitlist_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      classes: {
        Row: {
          capacity: number;
          course_id: string;
          created_at: string;
          grades_published_at: string | null;
          id: string;
          is_demo: boolean;
          lecturer_id: string;
          section: string;
          semester_id: string;
          weight_assignment: number;
          weight_uas: number;
          weight_uts: number;
        };
        ComputedFields: never;
        Insert: {
          capacity: number;
          course_id: string;
          created_at?: string;
          grades_published_at?: string | null;
          id?: string;
          is_demo?: boolean;
          lecturer_id: string;
          section: string;
          semester_id: string;
          weight_assignment?: number;
          weight_uas?: number;
          weight_uts?: number;
        };
        Update: {
          capacity?: number;
          course_id?: string;
          created_at?: string;
          grades_published_at?: string | null;
          id?: string;
          is_demo?: boolean;
          lecturer_id?: string;
          section?: string;
          semester_id?: string;
          weight_assignment?: number;
          weight_uas?: number;
          weight_uts?: number;
        };
        Relationships: [
          {
            foreignKeyName: "classes_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "classes_lecturer_id_fkey";
            columns: ["lecturer_id"];
            isOneToOne: false;
            referencedRelation: "lecturer_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "classes_lecturer_id_fkey";
            columns: ["lecturer_id"];
            isOneToOne: false;
            referencedRelation: "lecturers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "classes_semester_id_fkey";
            columns: ["semester_id"];
            isOneToOne: false;
            referencedRelation: "semesters";
            referencedColumns: ["id"];
          },
        ];
      };
      consultation_slots: {
        Row: {
          booked_at: string | null;
          cancel_reason: string | null;
          cancelled_at: string | null;
          created_at: string;
          ends_at: string;
          id: string;
          is_demo: boolean;
          lecturer_id: string;
          meeting_url: string | null;
          mode: Database["public"]["Enums"]["session_mode"];
          note: string | null;
          room: string | null;
          starts_at: string;
          student_id: string | null;
          topic: string | null;
        };
        ComputedFields: never;
        Insert: {
          booked_at?: string | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          created_at?: string;
          ends_at: string;
          id?: string;
          is_demo?: boolean;
          lecturer_id: string;
          meeting_url?: string | null;
          mode: Database["public"]["Enums"]["session_mode"];
          note?: string | null;
          room?: string | null;
          starts_at: string;
          student_id?: string | null;
          topic?: string | null;
        };
        Update: {
          booked_at?: string | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          created_at?: string;
          ends_at?: string;
          id?: string;
          is_demo?: boolean;
          lecturer_id?: string;
          meeting_url?: string | null;
          mode?: Database["public"]["Enums"]["session_mode"];
          note?: string | null;
          room?: string | null;
          starts_at?: string;
          student_id?: string | null;
          topic?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "consultation_slots_lecturer_id_fkey";
            columns: ["lecturer_id"];
            isOneToOne: false;
            referencedRelation: "lecturer_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "consultation_slots_lecturer_id_fkey";
            columns: ["lecturer_id"];
            isOneToOne: false;
            referencedRelation: "lecturers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "consultation_slots_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      conversations: {
        Row: {
          created_at: string;
          first_id: string;
          first_read_at: string | null;
          id: string;
          is_demo: boolean;
          second_id: string;
          second_read_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          first_id: string;
          first_read_at?: string | null;
          id?: string;
          is_demo?: boolean;
          second_id: string;
          second_read_at?: string | null;
        };
        Update: {
          created_at?: string;
          first_id?: string;
          first_read_at?: string | null;
          id?: string;
          is_demo?: boolean;
          second_id?: string;
          second_read_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "conversations_first_id_fkey";
            columns: ["first_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversations_second_id_fkey";
            columns: ["second_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      course_plans: {
        Row: {
          course_id: string;
          created_at: string;
          expected_letter: string | null;
          id: string;
          is_demo: boolean;
          semester: number;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          course_id: string;
          created_at?: string;
          expected_letter?: string | null;
          id?: string;
          is_demo?: boolean;
          semester: number;
          student_id: string;
        };
        Update: {
          course_id?: string;
          created_at?: string;
          expected_letter?: string | null;
          id?: string;
          is_demo?: boolean;
          semester?: number;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "course_plans_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "course_plans_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      course_prerequisites: {
        Row: {
          course_id: string;
          created_at: string;
          id: string;
          is_demo: boolean;
          required_course_id: string;
        };
        ComputedFields: never;
        Insert: {
          course_id: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          required_course_id: string;
        };
        Update: {
          course_id?: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          required_course_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "course_prerequisites_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "course_prerequisites_required_course_id_fkey";
            columns: ["required_course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
        ];
      };
      courses: {
        Row: {
          code: string;
          created_at: string;
          id: string;
          is_demo: boolean;
          is_required: boolean;
          kind: Database["public"]["Enums"]["course_kind"];
          name: NonNullable<Json>;
          recommended_semester: number;
          sks: number;
          study_program_id: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          is_required?: boolean;
          kind?: Database["public"]["Enums"]["course_kind"];
          name: NonNullable<Json>;
          recommended_semester: number;
          sks: number;
          study_program_id: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          is_required?: boolean;
          kind?: Database["public"]["Enums"]["course_kind"];
          name?: NonNullable<Json>;
          recommended_semester?: number;
          sks?: number;
          study_program_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "courses_study_program_id_fkey";
            columns: ["study_program_id"];
            isOneToOne: false;
            referencedRelation: "study_programs";
            referencedColumns: ["id"];
          },
        ];
      };
      demo_state: {
        Row: {
          created_at: string;
          generated_at: string | null;
          id: string;
          is_demo: boolean;
          is_only_row: boolean;
          is_posting_stopped: boolean;
          live_class_id: string | null;
          period: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          generated_at?: string | null;
          id?: string;
          is_demo?: boolean;
          is_only_row?: boolean;
          is_posting_stopped?: boolean;
          live_class_id?: string | null;
          period?: string;
        };
        Update: {
          created_at?: string;
          generated_at?: string | null;
          id?: string;
          is_demo?: boolean;
          is_only_row?: boolean;
          is_posting_stopped?: boolean;
          live_class_id?: string | null;
          period?: string;
        };
        Relationships: [
          {
            foreignKeyName: "demo_state_live_class_id_fkey";
            columns: ["live_class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
        ];
      };
      discussion_posts: {
        Row: {
          author_id: string;
          best_answer_id: string | null;
          body: string;
          class_id: string | null;
          created_at: string;
          group_id: string | null;
          id: string;
          is_demo: boolean;
          parent_id: string | null;
          title: string | null;
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          best_answer_id?: string | null;
          body: string;
          class_id?: string | null;
          created_at?: string;
          group_id?: string | null;
          id?: string;
          is_demo?: boolean;
          parent_id?: string | null;
          title?: string | null;
        };
        Update: {
          author_id?: string;
          best_answer_id?: string | null;
          body?: string;
          class_id?: string | null;
          created_at?: string;
          group_id?: string | null;
          id?: string;
          is_demo?: boolean;
          parent_id?: string | null;
          title?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "discussion_posts_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "discussion_posts_best_answer_id_fkey";
            columns: ["best_answer_id"];
            isOneToOne: false;
            referencedRelation: "discussion_posts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "discussion_posts_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "discussion_posts_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "project_groups";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "discussion_posts_parent_id_class_id_fkey";
            columns: ["parent_id", "class_id"];
            isOneToOne: false;
            referencedRelation: "discussion_posts";
            referencedColumns: ["id", "class_id"];
          },
        ];
      };
      enrollments: {
        Row: {
          class_id: string;
          created_at: string;
          id: string;
          is_demo: boolean;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          class_id: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          student_id: string;
        };
        Update: {
          class_id?: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "enrollments_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "enrollments_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      evaluation_receipts: {
        Row: {
          class_id: string;
          created_at: string;
          id: string;
          is_demo: boolean;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          class_id: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          student_id: string;
        };
        Update: {
          class_id?: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "evaluation_receipts_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "evaluation_receipts_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      evaluation_responses: {
        Row: {
          clarity: number;
          class_id: string;
          fairness: number;
          id: string;
          is_demo: boolean;
          preparation: number;
          punctuality: number;
          support: number;
        };
        ComputedFields: never;
        Insert: {
          clarity: number;
          class_id: string;
          fairness: number;
          id?: string;
          is_demo?: boolean;
          preparation: number;
          punctuality: number;
          support: number;
        };
        Update: {
          clarity?: number;
          class_id?: string;
          fairness?: number;
          id?: string;
          is_demo?: boolean;
          preparation?: number;
          punctuality?: number;
          support?: number;
        };
        Relationships: [
          {
            foreignKeyName: "evaluation_responses_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
        ];
      };
      event_registrations: {
        Row: {
          certificate_code: string | null;
          checked_in_at: string | null;
          created_at: string;
          event_id: string;
          id: string;
          is_demo: boolean;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          certificate_code?: string | null;
          checked_in_at?: string | null;
          created_at?: string;
          event_id: string;
          id?: string;
          is_demo?: boolean;
          profile_id: string;
        };
        Update: {
          certificate_code?: string | null;
          checked_in_at?: string | null;
          created_at?: string;
          event_id?: string;
          id?: string;
          is_demo?: boolean;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_registrations_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_registrations_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      events: {
        Row: {
          created_at: string;
          description: string;
          ends_at: string;
          id: string;
          is_demo: boolean;
          kind: Database["public"]["Enums"]["event_kind"];
          location: string;
          poster_path: string | null;
          quota: number;
          registration_closes_at: string;
          speaker: string | null;
          starts_at: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description: string;
          ends_at: string;
          id?: string;
          is_demo?: boolean;
          kind: Database["public"]["Enums"]["event_kind"];
          location: string;
          poster_path?: string | null;
          quota: number;
          registration_closes_at: string;
          speaker?: string | null;
          starts_at: string;
          title: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          ends_at?: string;
          id?: string;
          is_demo?: boolean;
          kind?: Database["public"]["Enums"]["event_kind"];
          location?: string;
          poster_path?: string | null;
          quota?: number;
          registration_closes_at?: string;
          speaker?: string | null;
          starts_at?: string;
          title?: string;
        };
        Relationships: [];
      };
      exam_seats: {
        Row: {
          created_at: string;
          id: string;
          is_demo: boolean;
          seat_number: number;
          session_id: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          seat_number: number;
          session_id: string;
          student_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          seat_number?: number;
          session_id?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "exam_seats_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "class_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "exam_seats_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      faculties: {
        Row: {
          code: string;
          created_at: string;
          id: string;
          is_demo: boolean;
          name: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          name: NonNullable<Json>;
        };
        Update: {
          code?: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          name?: NonNullable<Json>;
        };
        Relationships: [];
      };
      file_uploads: {
        Row: {
          bucket: string;
          checked_at: string | null;
          created_at: string;
          id: string;
          is_demo: boolean;
          path: string;
          profile_id: string;
          target_id: string;
          used_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          bucket: string;
          checked_at?: string | null;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          path: string;
          profile_id: string;
          target_id: string;
          used_at?: string | null;
        };
        Update: {
          bucket?: string;
          checked_at?: string | null;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          path?: string;
          profile_id?: string;
          target_id?: string;
          used_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "file_uploads_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      grade_appeals: {
        Row: {
          admin_note: string | null;
          after: Json | null;
          before: NonNullable<Json>;
          created_at: string;
          decided_at: string | null;
          enrollment_id: string;
          id: string;
          is_demo: boolean;
          lecturer_decided_at: string | null;
          lecturer_note: string | null;
          reason: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          admin_note?: string | null;
          after?: Json | null;
          before: NonNullable<Json>;
          created_at?: string;
          decided_at?: string | null;
          enrollment_id: string;
          id?: string;
          is_demo?: boolean;
          lecturer_decided_at?: string | null;
          lecturer_note?: string | null;
          reason: string;
          status: string;
        };
        Update: {
          admin_note?: string | null;
          after?: Json | null;
          before?: NonNullable<Json>;
          created_at?: string;
          decided_at?: string | null;
          enrollment_id?: string;
          id?: string;
          is_demo?: boolean;
          lecturer_decided_at?: string | null;
          lecturer_note?: string | null;
          reason?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "grade_appeals_enrollment_id_fkey";
            columns: ["enrollment_id"];
            isOneToOne: true;
            referencedRelation: "enrollments";
            referencedColumns: ["id"];
          },
        ];
      };
      grades: {
        Row: {
          assignment_score: number | null;
          created_at: string;
          enrollment_id: string;
          final_score: number | null;
          id: string;
          is_demo: boolean;
          letter: string | null;
          points: number | null;
          uas_score: number | null;
          uts_score: number | null;
        };
        ComputedFields: never;
        Insert: {
          assignment_score?: number | null;
          created_at?: string;
          enrollment_id: string;
          final_score?: number | null;
          id?: string;
          is_demo?: boolean;
          letter?: string | null;
          points?: number | null;
          uas_score?: number | null;
          uts_score?: number | null;
        };
        Update: {
          assignment_score?: number | null;
          created_at?: string;
          enrollment_id?: string;
          final_score?: number | null;
          id?: string;
          is_demo?: boolean;
          letter?: string | null;
          points?: number | null;
          uas_score?: number | null;
          uts_score?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "grades_enrollment_id_fkey";
            columns: ["enrollment_id"];
            isOneToOne: true;
            referencedRelation: "enrollments";
            referencedColumns: ["id"];
          },
        ];
      };
      graduation_clearances: {
        Row: {
          created_at: string;
          decided_at: string;
          id: string;
          is_cleared: boolean;
          is_demo: boolean;
          kind: string;
          note: string | null;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          decided_at?: string;
          id?: string;
          is_cleared: boolean;
          is_demo?: boolean;
          kind: string;
          note?: string | null;
          student_id: string;
        };
        Update: {
          created_at?: string;
          decided_at?: string;
          id?: string;
          is_cleared?: boolean;
          is_demo?: boolean;
          kind?: string;
          note?: string | null;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "graduation_clearances_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      graduation_periods: {
        Row: {
          closes_at: string;
          created_at: string;
          id: string;
          is_demo: boolean;
          opens_at: string;
          semester_id: string;
        };
        ComputedFields: never;
        Insert: {
          closes_at: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          opens_at: string;
          semester_id: string;
        };
        Update: {
          closes_at?: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          opens_at?: string;
          semester_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "graduation_periods_semester_id_fkey";
            columns: ["semester_id"];
            isOneToOne: true;
            referencedRelation: "semesters";
            referencedColumns: ["id"];
          },
        ];
      };
      graduation_registrations: {
        Row: {
          code: string | null;
          created_at: string;
          decided_at: string | null;
          gpa: number | null;
          id: string;
          is_demo: boolean;
          note: string | null;
          passed_sks: number | null;
          period_id: string;
          predicate: string | null;
          semesters: number | null;
          status: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          code?: string | null;
          created_at?: string;
          decided_at?: string | null;
          gpa?: number | null;
          id?: string;
          is_demo?: boolean;
          note?: string | null;
          passed_sks?: number | null;
          period_id: string;
          predicate?: string | null;
          semesters?: number | null;
          status?: string;
          student_id: string;
        };
        Update: {
          code?: string | null;
          created_at?: string;
          decided_at?: string | null;
          gpa?: number | null;
          id?: string;
          is_demo?: boolean;
          note?: string | null;
          passed_sks?: number | null;
          period_id?: string;
          predicate?: string | null;
          semesters?: number | null;
          status?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "graduation_registrations_period_id_fkey";
            columns: ["period_id"];
            isOneToOne: false;
            referencedRelation: "graduation_periods";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "graduation_registrations_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      group_tasks: {
        Row: {
          assignee_id: string | null;
          created_at: string;
          done_at: string | null;
          group_id: string;
          id: string;
          is_demo: boolean;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          assignee_id?: string | null;
          created_at?: string;
          done_at?: string | null;
          group_id: string;
          id?: string;
          is_demo?: boolean;
          title: string;
        };
        Update: {
          assignee_id?: string | null;
          created_at?: string;
          done_at?: string | null;
          group_id?: string;
          id?: string;
          is_demo?: boolean;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "group_tasks_assignee_id_fkey";
            columns: ["assignee_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "group_tasks_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "project_groups";
            referencedColumns: ["id"];
          },
        ];
      };
      internship_logs: {
        Row: {
          activity: string;
          created_at: string;
          feedback: string | null;
          id: string;
          internship_id: string;
          is_demo: boolean;
          status: Database["public"]["Enums"]["guidance_status"];
          worked_on: string;
        };
        ComputedFields: never;
        Insert: {
          activity: string;
          created_at?: string;
          feedback?: string | null;
          id?: string;
          internship_id: string;
          is_demo?: boolean;
          status?: Database["public"]["Enums"]["guidance_status"];
          worked_on: string;
        };
        Update: {
          activity?: string;
          created_at?: string;
          feedback?: string | null;
          id?: string;
          internship_id?: string;
          is_demo?: boolean;
          status?: Database["public"]["Enums"]["guidance_status"];
          worked_on?: string;
        };
        Relationships: [
          {
            foreignKeyName: "internship_logs_internship_id_fkey";
            columns: ["internship_id"];
            isOneToOne: false;
            referencedRelation: "internships";
            referencedColumns: ["id"];
          },
        ];
      };
      internships: {
        Row: {
          created_at: string;
          ends_on: string;
          enrollment_id: string;
          field_score: number | null;
          id: string;
          is_demo: boolean;
          location: string;
          mentor_name: string;
          note: string | null;
          place: string;
          plan: string;
          report_path: string | null;
          starts_on: string;
          status: Database["public"]["Enums"]["internship_status"];
          student_id: string;
          supervisor_id: string | null;
          supervisor_score: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ends_on: string;
          enrollment_id: string;
          field_score?: number | null;
          id?: string;
          is_demo?: boolean;
          location: string;
          mentor_name: string;
          note?: string | null;
          place: string;
          plan: string;
          report_path?: string | null;
          starts_on: string;
          status?: Database["public"]["Enums"]["internship_status"];
          student_id: string;
          supervisor_id?: string | null;
          supervisor_score?: number | null;
        };
        Update: {
          created_at?: string;
          ends_on?: string;
          enrollment_id?: string;
          field_score?: number | null;
          id?: string;
          is_demo?: boolean;
          location?: string;
          mentor_name?: string;
          note?: string | null;
          place?: string;
          plan?: string;
          report_path?: string | null;
          starts_on?: string;
          status?: Database["public"]["Enums"]["internship_status"];
          student_id?: string;
          supervisor_id?: string | null;
          supervisor_score?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "internships_enrollment_id_fkey";
            columns: ["enrollment_id"];
            isOneToOne: true;
            referencedRelation: "enrollments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "internships_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "internships_supervisor_id_fkey";
            columns: ["supervisor_id"];
            isOneToOne: false;
            referencedRelation: "lecturer_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "internships_supervisor_id_fkey";
            columns: ["supervisor_id"];
            isOneToOne: false;
            referencedRelation: "lecturers";
            referencedColumns: ["id"];
          },
        ];
      };
      krs: {
        Row: {
          created_at: string;
          id: string;
          is_demo: boolean;
          note: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          semester_id: string;
          status: Database["public"]["Enums"]["krs_status"];
          student_id: string;
          submitted_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          semester_id: string;
          status?: Database["public"]["Enums"]["krs_status"];
          student_id: string;
          submitted_at?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          semester_id?: string;
          status?: Database["public"]["Enums"]["krs_status"];
          student_id?: string;
          submitted_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "krs_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "lecturer_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "krs_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "lecturers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "krs_semester_id_fkey";
            columns: ["semester_id"];
            isOneToOne: false;
            referencedRelation: "semesters";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "krs_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      krs_items: {
        Row: {
          class_id: string;
          created_at: string;
          id: string;
          is_demo: boolean;
          krs_id: string;
        };
        ComputedFields: never;
        Insert: {
          class_id: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          krs_id: string;
        };
        Update: {
          class_id?: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          krs_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "krs_items_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "krs_items_krs_id_fkey";
            columns: ["krs_id"];
            isOneToOne: false;
            referencedRelation: "krs";
            referencedColumns: ["id"];
          },
        ];
      };
      leave_requests: {
        Row: {
          created_at: string;
          file_path: string;
          id: string;
          is_demo: boolean;
          note: string | null;
          reason: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          session_id: string;
          status: Database["public"]["Enums"]["leave_status"];
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          file_path: string;
          id?: string;
          is_demo?: boolean;
          note?: string | null;
          reason: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          session_id: string;
          status?: Database["public"]["Enums"]["leave_status"];
          student_id: string;
        };
        Update: {
          created_at?: string;
          file_path?: string;
          id?: string;
          is_demo?: boolean;
          note?: string | null;
          reason?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          session_id?: string;
          status?: Database["public"]["Enums"]["leave_status"];
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "leave_requests_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "lecturer_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leave_requests_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "lecturers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leave_requests_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "class_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leave_requests_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      lecturers: {
        Row: {
          created_at: string;
          faculty_id: string;
          id: string;
          is_demo: boolean;
          nidn: string;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          faculty_id: string;
          id?: string;
          is_demo?: boolean;
          nidn: string;
          profile_id: string;
        };
        Update: {
          created_at?: string;
          faculty_id?: string;
          id?: string;
          is_demo?: boolean;
          nidn?: string;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lecturers_faculty_id_fkey";
            columns: ["faculty_id"];
            isOneToOne: false;
            referencedRelation: "faculties";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lecturers_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      material_views: {
        Row: {
          created_at: string;
          first_opened_at: string;
          id: string;
          is_demo: boolean;
          material_id: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          first_opened_at?: string;
          id?: string;
          is_demo?: boolean;
          material_id: string;
          student_id: string;
        };
        Update: {
          created_at?: string;
          first_opened_at?: string;
          id?: string;
          is_demo?: boolean;
          material_id?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "material_views_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "materials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "material_views_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      materials: {
        Row: {
          created_at: string;
          file_path: string | null;
          id: string;
          is_demo: boolean;
          is_published: boolean;
          prepared_by: string | null;
          session_id: string;
          title: string;
          url: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          file_path?: string | null;
          id?: string;
          is_demo?: boolean;
          is_published?: boolean;
          prepared_by?: string | null;
          session_id: string;
          title: string;
          url?: string | null;
        };
        Update: {
          created_at?: string;
          file_path?: string | null;
          id?: string;
          is_demo?: boolean;
          is_published?: boolean;
          prepared_by?: string | null;
          session_id?: string;
          title?: string;
          url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "materials_prepared_by_fkey";
            columns: ["prepared_by"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "materials_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "class_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      mbkm: {
        Row: {
          advisor_note: string | null;
          created_at: string;
          decided_at: string | null;
          id: string;
          is_demo: boolean;
          kind: string;
          location: string;
          note: string | null;
          place: string;
          plan: string;
          semester_id: string;
          status: string;
          student_id: string;
          supervisor_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          advisor_note?: string | null;
          created_at?: string;
          decided_at?: string | null;
          id?: string;
          is_demo?: boolean;
          kind: string;
          location: string;
          note?: string | null;
          place: string;
          plan: string;
          semester_id: string;
          status?: string;
          student_id: string;
          supervisor_id?: string | null;
        };
        Update: {
          advisor_note?: string | null;
          created_at?: string;
          decided_at?: string | null;
          id?: string;
          is_demo?: boolean;
          kind?: string;
          location?: string;
          note?: string | null;
          place?: string;
          plan?: string;
          semester_id?: string;
          status?: string;
          student_id?: string;
          supervisor_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "mbkm_semester_id_fkey";
            columns: ["semester_id"];
            isOneToOne: false;
            referencedRelation: "semesters";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "mbkm_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "mbkm_supervisor_id_fkey";
            columns: ["supervisor_id"];
            isOneToOne: false;
            referencedRelation: "lecturer_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "mbkm_supervisor_id_fkey";
            columns: ["supervisor_id"];
            isOneToOne: false;
            referencedRelation: "lecturers";
            referencedColumns: ["id"];
          },
        ];
      };
      mbkm_courses: {
        Row: {
          course_id: string;
          created_at: string;
          id: string;
          is_demo: boolean;
          letter: string | null;
          mbkm_id: string;
          points: number | null;
          score: number | null;
        };
        ComputedFields: never;
        Insert: {
          course_id: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          letter?: string | null;
          mbkm_id: string;
          points?: number | null;
          score?: number | null;
        };
        Update: {
          course_id?: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          letter?: string | null;
          mbkm_id?: string;
          points?: number | null;
          score?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "mbkm_courses_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "mbkm_courses_mbkm_id_fkey";
            columns: ["mbkm_id"];
            isOneToOne: false;
            referencedRelation: "mbkm";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          body: string;
          conversation_id: string;
          created_at: string;
          id: string;
          is_demo: boolean;
          sender_id: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          conversation_id: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          sender_id: string;
        };
        Update: {
          body?: string;
          conversation_id?: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          sender_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          created_at: string;
          href: string | null;
          id: string;
          is_demo: boolean;
          message_key: string;
          params: NonNullable<Json>;
          profile_id: string;
          pushed_at: string | null;
          read_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          href?: string | null;
          id?: string;
          is_demo?: boolean;
          message_key: string;
          params?: NonNullable<Json>;
          profile_id: string;
          pushed_at?: string | null;
          read_at?: string | null;
        };
        Update: {
          created_at?: string;
          href?: string | null;
          id?: string;
          is_demo?: boolean;
          message_key?: string;
          params?: NonNullable<Json>;
          profile_id?: string;
          pushed_at?: string | null;
          read_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      orientation_attendance: {
        Row: {
          checked_in_at: string;
          created_at: string;
          day_id: string;
          id: string;
          is_demo: boolean;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          checked_in_at?: string;
          created_at?: string;
          day_id: string;
          id?: string;
          is_demo?: boolean;
          student_id: string;
        };
        Update: {
          checked_in_at?: string;
          created_at?: string;
          day_id?: string;
          id?: string;
          is_demo?: boolean;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "orientation_attendance_day_id_fkey";
            columns: ["day_id"];
            isOneToOne: false;
            referencedRelation: "orientation_days";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orientation_attendance_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      orientation_certificates: {
        Row: {
          code: string;
          created_at: string;
          id: string;
          is_demo: boolean;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          student_id: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "orientation_certificates_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: true;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      orientation_days: {
        Row: {
          bring: string;
          created_at: string;
          ends_at: string;
          entry_year: number;
          id: string;
          is_demo: boolean;
          location: string;
          starts_at: string;
          title: string;
          wear: string;
        };
        ComputedFields: never;
        Insert: {
          bring?: string;
          created_at?: string;
          ends_at: string;
          entry_year: number;
          id?: string;
          is_demo?: boolean;
          location: string;
          starts_at: string;
          title: string;
          wear?: string;
        };
        Update: {
          bring?: string;
          created_at?: string;
          ends_at?: string;
          entry_year?: number;
          id?: string;
          is_demo?: boolean;
          location?: string;
          starts_at?: string;
          title?: string;
          wear?: string;
        };
        Relationships: [];
      };
      orientation_groups: {
        Row: {
          created_at: string;
          entry_year: number;
          id: string;
          is_demo: boolean;
          mentor_id: string | null;
          number: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          entry_year: number;
          id?: string;
          is_demo?: boolean;
          mentor_id?: string | null;
          number: number;
        };
        Update: {
          created_at?: string;
          entry_year?: number;
          id?: string;
          is_demo?: boolean;
          mentor_id?: string | null;
          number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "orientation_groups_mentor_id_fkey";
            columns: ["mentor_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      orientation_members: {
        Row: {
          created_at: string;
          group_id: string;
          id: string;
          is_demo: boolean;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          group_id: string;
          id?: string;
          is_demo?: boolean;
          student_id: string;
        };
        Update: {
          created_at?: string;
          group_id?: string;
          id?: string;
          is_demo?: boolean;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "orientation_members_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "orientation_groups";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orientation_members_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: true;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      parent_links: {
        Row: {
          created_at: string;
          id: string;
          is_demo: boolean;
          parent_profile_id: string;
          relationship: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          parent_profile_id: string;
          relationship: string;
          student_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          parent_profile_id?: string;
          relationship?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "parent_links_parent_profile_id_fkey";
            columns: ["parent_profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "parent_links_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: {
          amount: number;
          bill_id: string;
          created_at: string;
          id: string;
          installment_id: string | null;
          is_demo: boolean;
          paid_at: string;
          paid_by: string;
          receipt_number: string;
          virtual_account_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          bill_id: string;
          created_at?: string;
          id?: string;
          installment_id?: string | null;
          is_demo?: boolean;
          paid_at?: string;
          paid_by: string;
          receipt_number: string;
          virtual_account_id: string;
        };
        Update: {
          amount?: number;
          bill_id?: string;
          created_at?: string;
          id?: string;
          installment_id?: string | null;
          is_demo?: boolean;
          paid_at?: string;
          paid_by?: string;
          receipt_number?: string;
          virtual_account_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payments_bill_id_fkey";
            columns: ["bill_id"];
            isOneToOne: false;
            referencedRelation: "bills";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_installment_id_fkey";
            columns: ["installment_id"];
            isOneToOne: true;
            referencedRelation: "bill_installments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_paid_by_fkey";
            columns: ["paid_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_virtual_account_id_fkey";
            columns: ["virtual_account_id"];
            isOneToOne: true;
            referencedRelation: "virtual_accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      posting_log: {
        Row: {
          created_at: string;
          id: string;
          is_demo: boolean;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          profile_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "posting_log_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          auth_user_id: string | null;
          avatar_url: string | null;
          created_at: string;
          email: string;
          full_name: string;
          id: string;
          is_demo: boolean;
          is_demo_account: boolean;
          is_owner: boolean;
          role: Database["public"]["Enums"]["user_role"];
        };
        ComputedFields: never;
        Insert: {
          auth_user_id?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          email: string;
          full_name: string;
          id?: string;
          is_demo?: boolean;
          is_demo_account?: boolean;
          is_owner?: boolean;
          role: Database["public"]["Enums"]["user_role"];
        };
        Update: {
          auth_user_id?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          email?: string;
          full_name?: string;
          id?: string;
          is_demo?: boolean;
          is_demo_account?: boolean;
          is_owner?: boolean;
          role?: Database["public"]["Enums"]["user_role"];
        };
        Relationships: [];
      };
      project_group_members: {
        Row: {
          assignment_id: string;
          created_at: string;
          group_id: string;
          id: string;
          is_demo: boolean;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          assignment_id: string;
          created_at?: string;
          group_id: string;
          id?: string;
          is_demo?: boolean;
          student_id: string;
        };
        Update: {
          assignment_id?: string;
          created_at?: string;
          group_id?: string;
          id?: string;
          is_demo?: boolean;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_group_members_assignment_id_fkey";
            columns: ["assignment_id"];
            isOneToOne: false;
            referencedRelation: "assignments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_group_members_group_id_assignment_id_fkey";
            columns: ["group_id", "assignment_id"];
            isOneToOne: false;
            referencedRelation: "project_groups";
            referencedColumns: ["id", "assignment_id"];
          },
          {
            foreignKeyName: "project_group_members_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      project_groups: {
        Row: {
          assignment_id: string;
          created_at: string;
          file_path: string | null;
          id: string;
          is_demo: boolean;
          number: number;
          submitted_at: string | null;
          submitted_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          assignment_id: string;
          created_at?: string;
          file_path?: string | null;
          id?: string;
          is_demo?: boolean;
          number: number;
          submitted_at?: string | null;
          submitted_by?: string | null;
        };
        Update: {
          assignment_id?: string;
          created_at?: string;
          file_path?: string | null;
          id?: string;
          is_demo?: boolean;
          number?: number;
          submitted_at?: string | null;
          submitted_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "project_groups_assignment_id_fkey";
            columns: ["assignment_id"];
            isOneToOne: false;
            referencedRelation: "assignments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_groups_submitted_by_fkey";
            columns: ["submitted_by"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          id: string;
          is_demo: boolean;
          locale: string;
          p256dh: string;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          id?: string;
          is_demo?: boolean;
          locale: string;
          p256dh: string;
          profile_id: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          endpoint?: string;
          id?: string;
          is_demo?: boolean;
          locale?: string;
          p256dh?: string;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      relief_requests: {
        Row: {
          amount: number | null;
          bill_id: string;
          created_at: string;
          decided_at: string | null;
          id: string;
          is_demo: boolean;
          note: string | null;
          reason: string;
          status: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount?: number | null;
          bill_id: string;
          created_at?: string;
          decided_at?: string | null;
          id?: string;
          is_demo?: boolean;
          note?: string | null;
          reason: string;
          status?: string;
          student_id: string;
        };
        Update: {
          amount?: number | null;
          bill_id?: string;
          created_at?: string;
          decided_at?: string | null;
          id?: string;
          is_demo?: boolean;
          note?: string | null;
          reason?: string;
          status?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "relief_requests_bill_id_fkey";
            columns: ["bill_id"];
            isOneToOne: false;
            referencedRelation: "bills";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "relief_requests_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      rubric_criteria: {
        Row: {
          assignment_id: string;
          created_at: string;
          description: string;
          id: string;
          is_demo: boolean;
          number: number;
          points: number;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          assignment_id: string;
          created_at?: string;
          description?: string;
          id?: string;
          is_demo?: boolean;
          number: number;
          points: number;
          title: string;
        };
        Update: {
          assignment_id?: string;
          created_at?: string;
          description?: string;
          id?: string;
          is_demo?: boolean;
          number?: number;
          points?: number;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "rubric_criteria_assignment_id_fkey";
            columns: ["assignment_id"];
            isOneToOne: false;
            referencedRelation: "assignments";
            referencedColumns: ["id"];
          },
        ];
      };
      rubric_scores: {
        Row: {
          created_at: string;
          criterion_id: string;
          id: string;
          is_demo: boolean;
          points: number;
          review_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          criterion_id: string;
          id?: string;
          is_demo?: boolean;
          points: number;
          review_id: string;
        };
        Update: {
          created_at?: string;
          criterion_id?: string;
          id?: string;
          is_demo?: boolean;
          points?: number;
          review_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "rubric_scores_criterion_id_fkey";
            columns: ["criterion_id"];
            isOneToOne: false;
            referencedRelation: "rubric_criteria";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rubric_scores_review_id_fkey";
            columns: ["review_id"];
            isOneToOne: false;
            referencedRelation: "submission_reviews";
            referencedColumns: ["id"];
          },
        ];
      };
      scholarship_applications: {
        Row: {
          created_at: string;
          decided_at: string | null;
          id: string;
          is_demo: boolean;
          note: string | null;
          reason: string;
          scholarship_id: string;
          status: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          decided_at?: string | null;
          id?: string;
          is_demo?: boolean;
          note?: string | null;
          reason: string;
          scholarship_id: string;
          status?: string;
          student_id: string;
        };
        Update: {
          created_at?: string;
          decided_at?: string | null;
          id?: string;
          is_demo?: boolean;
          note?: string | null;
          reason?: string;
          scholarship_id?: string;
          status?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "scholarship_applications_scholarship_id_fkey";
            columns: ["scholarship_id"];
            isOneToOne: false;
            referencedRelation: "scholarships";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scholarship_applications_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      scholarships: {
        Row: {
          closes_at: string;
          created_at: string;
          description: string;
          id: string;
          is_demo: boolean;
          minimum_gpa: number;
          percent: number;
          quota: number;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          closes_at: string;
          created_at?: string;
          description?: string;
          id?: string;
          is_demo?: boolean;
          minimum_gpa: number;
          percent: number;
          quota: number;
          title: string;
        };
        Update: {
          closes_at?: string;
          created_at?: string;
          description?: string;
          id?: string;
          is_demo?: boolean;
          minimum_gpa?: number;
          percent?: number;
          quota?: number;
          title?: string;
        };
        Relationships: [];
      };
      semesters: {
        Row: {
          academic_year: string;
          created_at: string;
          ends_on: string;
          id: string;
          is_active: boolean;
          is_demo: boolean;
          krs_closes_at: string;
          krs_opens_at: string;
          starts_on: string;
          term: Database["public"]["Enums"]["semester_term"];
        };
        ComputedFields: never;
        Insert: {
          academic_year: string;
          created_at?: string;
          ends_on: string;
          id?: string;
          is_active?: boolean;
          is_demo?: boolean;
          krs_closes_at: string;
          krs_opens_at: string;
          starts_on: string;
          term: Database["public"]["Enums"]["semester_term"];
        };
        Update: {
          academic_year?: string;
          created_at?: string;
          ends_on?: string;
          id?: string;
          is_active?: boolean;
          is_demo?: boolean;
          krs_closes_at?: string;
          krs_opens_at?: string;
          starts_on?: string;
          term?: Database["public"]["Enums"]["semester_term"];
        };
        Relationships: [];
      };
      service_requests: {
        Row: {
          advisor_decided_at: string | null;
          advisor_note: string | null;
          code: string | null;
          created_at: string;
          decided_at: string | null;
          id: string;
          is_demo: boolean;
          kind: string;
          note: string | null;
          reason: string;
          recipient: string | null;
          recipient_city: string | null;
          semester_id: string;
          status: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          advisor_decided_at?: string | null;
          advisor_note?: string | null;
          code?: string | null;
          created_at?: string;
          decided_at?: string | null;
          id?: string;
          is_demo?: boolean;
          kind: string;
          note?: string | null;
          reason: string;
          recipient?: string | null;
          recipient_city?: string | null;
          semester_id: string;
          status: string;
          student_id: string;
        };
        Update: {
          advisor_decided_at?: string | null;
          advisor_note?: string | null;
          code?: string | null;
          created_at?: string;
          decided_at?: string | null;
          id?: string;
          is_demo?: boolean;
          kind?: string;
          note?: string | null;
          reason?: string;
          recipient?: string | null;
          recipient_city?: string | null;
          semester_id?: string;
          status?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_requests_semester_id_fkey";
            columns: ["semester_id"];
            isOneToOne: false;
            referencedRelation: "semesters";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_requests_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      session_journals: {
        Row: {
          created_at: string;
          id: string;
          is_demo: boolean;
          note: string | null;
          session_id: string;
          taught: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          note?: string | null;
          session_id: string;
          taught: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          note?: string | null;
          session_id?: string;
          taught?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_journals_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: true;
            referencedRelation: "class_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      session_plans: {
        Row: {
          activity: string;
          created_at: string;
          goal: string;
          id: string;
          is_demo: boolean;
          session_id: string;
        };
        ComputedFields: never;
        Insert: {
          activity?: string;
          created_at?: string;
          goal?: string;
          id?: string;
          is_demo?: boolean;
          session_id: string;
        };
        Update: {
          activity?: string;
          created_at?: string;
          goal?: string;
          id?: string;
          is_demo?: boolean;
          session_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_plans_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: true;
            referencedRelation: "class_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      student_semesters: {
        Row: {
          created_at: string;
          id: string;
          is_demo: boolean;
          reason: string | null;
          semester_id: string;
          status: Database["public"]["Enums"]["student_status"];
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          reason?: string | null;
          semester_id: string;
          status: Database["public"]["Enums"]["student_status"];
          student_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          reason?: string | null;
          semester_id?: string;
          status?: Database["public"]["Enums"]["student_status"];
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "student_semesters_semester_id_fkey";
            columns: ["semester_id"];
            isOneToOne: false;
            referencedRelation: "semesters";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "student_semesters_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      students: {
        Row: {
          advisor_id: string | null;
          created_at: string;
          entry_year: number;
          id: string;
          is_demo: boolean;
          nim: string;
          profile_id: string;
          status: Database["public"]["Enums"]["student_status"];
          study_program_id: string;
        };
        ComputedFields: never;
        Insert: {
          advisor_id?: string | null;
          created_at?: string;
          entry_year: number;
          id?: string;
          is_demo?: boolean;
          nim: string;
          profile_id: string;
          status?: Database["public"]["Enums"]["student_status"];
          study_program_id: string;
        };
        Update: {
          advisor_id?: string | null;
          created_at?: string;
          entry_year?: number;
          id?: string;
          is_demo?: boolean;
          nim?: string;
          profile_id?: string;
          status?: Database["public"]["Enums"]["student_status"];
          study_program_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "students_advisor_id_fkey";
            columns: ["advisor_id"];
            isOneToOne: false;
            referencedRelation: "lecturer_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "students_advisor_id_fkey";
            columns: ["advisor_id"];
            isOneToOne: false;
            referencedRelation: "lecturers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "students_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "students_study_program_id_fkey";
            columns: ["study_program_id"];
            isOneToOne: false;
            referencedRelation: "study_programs";
            referencedColumns: ["id"];
          },
        ];
      };
      study_programs: {
        Row: {
          code: string;
          created_at: string;
          degree: string;
          faculty_id: string;
          fee_per_sks: number;
          id: string;
          is_demo: boolean;
          name: NonNullable<Json>;
          registration_fee: number;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          degree: string;
          faculty_id: string;
          fee_per_sks: number;
          id?: string;
          is_demo?: boolean;
          name: NonNullable<Json>;
          registration_fee: number;
        };
        Update: {
          code?: string;
          created_at?: string;
          degree?: string;
          faculty_id?: string;
          fee_per_sks?: number;
          id?: string;
          is_demo?: boolean;
          name?: NonNullable<Json>;
          registration_fee?: number;
        };
        Relationships: [
          {
            foreignKeyName: "study_programs_faculty_id_fkey";
            columns: ["faculty_id"];
            isOneToOne: false;
            referencedRelation: "faculties";
            referencedColumns: ["id"];
          },
        ];
      };
      submission_reviews: {
        Row: {
          created_at: string;
          drafted_by: string | null;
          feedback: string;
          id: string;
          is_demo: boolean;
          reviewed_by: string | null;
          score: number;
          submission_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          drafted_by?: string | null;
          feedback?: string;
          id?: string;
          is_demo?: boolean;
          reviewed_by?: string | null;
          score: number;
          submission_id: string;
        };
        Update: {
          created_at?: string;
          drafted_by?: string | null;
          feedback?: string;
          id?: string;
          is_demo?: boolean;
          reviewed_by?: string | null;
          score?: number;
          submission_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "submission_reviews_drafted_by_fkey";
            columns: ["drafted_by"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "submission_reviews_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "lecturer_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "submission_reviews_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "lecturers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "submission_reviews_submission_id_fkey";
            columns: ["submission_id"];
            isOneToOne: true;
            referencedRelation: "submissions";
            referencedColumns: ["id"];
          },
        ];
      };
      submissions: {
        Row: {
          assignment_id: string;
          created_at: string;
          file_path: string;
          id: string;
          is_demo: boolean;
          student_id: string;
          submitted_at: string;
        };
        ComputedFields: never;
        Insert: {
          assignment_id: string;
          created_at?: string;
          file_path: string;
          id?: string;
          is_demo?: boolean;
          student_id: string;
          submitted_at?: string;
        };
        Update: {
          assignment_id?: string;
          created_at?: string;
          file_path?: string;
          id?: string;
          is_demo?: boolean;
          student_id?: string;
          submitted_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "submissions_assignment_id_fkey";
            columns: ["assignment_id"];
            isOneToOne: false;
            referencedRelation: "assignments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "submissions_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      theses: {
        Row: {
          abstract: string;
          created_at: string;
          final_file_path: string | null;
          id: string;
          is_demo: boolean;
          note: string | null;
          preferred_supervisor_id: string;
          seminar_passed_at: string | null;
          status: Database["public"]["Enums"]["thesis_status"];
          student_id: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          abstract: string;
          created_at?: string;
          final_file_path?: string | null;
          id?: string;
          is_demo?: boolean;
          note?: string | null;
          preferred_supervisor_id: string;
          seminar_passed_at?: string | null;
          status?: Database["public"]["Enums"]["thesis_status"];
          student_id: string;
          title: string;
        };
        Update: {
          abstract?: string;
          created_at?: string;
          final_file_path?: string | null;
          id?: string;
          is_demo?: boolean;
          note?: string | null;
          preferred_supervisor_id?: string;
          seminar_passed_at?: string | null;
          status?: Database["public"]["Enums"]["thesis_status"];
          student_id?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "theses_preferred_supervisor_id_fkey";
            columns: ["preferred_supervisor_id"];
            isOneToOne: false;
            referencedRelation: "lecturer_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "theses_preferred_supervisor_id_fkey";
            columns: ["preferred_supervisor_id"];
            isOneToOne: false;
            referencedRelation: "lecturers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "theses_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      thesis_defenses: {
        Row: {
          attempt: number;
          created_at: string;
          ends_at: string;
          id: string;
          is_demo: boolean;
          meeting_url: string | null;
          result: Database["public"]["Enums"]["defense_result"] | null;
          revision_notes: string | null;
          room: string | null;
          starts_at: string;
          thesis_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempt: number;
          created_at?: string;
          ends_at: string;
          id?: string;
          is_demo?: boolean;
          meeting_url?: string | null;
          result?: Database["public"]["Enums"]["defense_result"] | null;
          revision_notes?: string | null;
          room?: string | null;
          starts_at: string;
          thesis_id: string;
        };
        Update: {
          attempt?: number;
          created_at?: string;
          ends_at?: string;
          id?: string;
          is_demo?: boolean;
          meeting_url?: string | null;
          result?: Database["public"]["Enums"]["defense_result"] | null;
          revision_notes?: string | null;
          room?: string | null;
          starts_at?: string;
          thesis_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "thesis_defenses_thesis_id_fkey";
            columns: ["thesis_id"];
            isOneToOne: false;
            referencedRelation: "theses";
            referencedColumns: ["id"];
          },
        ];
      };
      thesis_enrollments: {
        Row: {
          created_at: string;
          enrollment_id: string;
          id: string;
          is_demo: boolean;
          thesis_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          enrollment_id: string;
          id?: string;
          is_demo?: boolean;
          thesis_id: string;
        };
        Update: {
          created_at?: string;
          enrollment_id?: string;
          id?: string;
          is_demo?: boolean;
          thesis_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "thesis_enrollments_enrollment_id_fkey";
            columns: ["enrollment_id"];
            isOneToOne: true;
            referencedRelation: "enrollments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "thesis_enrollments_thesis_id_fkey";
            columns: ["thesis_id"];
            isOneToOne: false;
            referencedRelation: "theses";
            referencedColumns: ["id"];
          },
        ];
      };
      thesis_guidance_logs: {
        Row: {
          created_at: string;
          feedback: string | null;
          file_path: string | null;
          id: string;
          is_demo: boolean;
          met_on: string;
          notes: string;
          status: Database["public"]["Enums"]["guidance_status"];
          supervisor_id: string;
          thesis_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          feedback?: string | null;
          file_path?: string | null;
          id?: string;
          is_demo?: boolean;
          met_on: string;
          notes: string;
          status?: Database["public"]["Enums"]["guidance_status"];
          supervisor_id: string;
          thesis_id: string;
        };
        Update: {
          created_at?: string;
          feedback?: string | null;
          file_path?: string | null;
          id?: string;
          is_demo?: boolean;
          met_on?: string;
          notes?: string;
          status?: Database["public"]["Enums"]["guidance_status"];
          supervisor_id?: string;
          thesis_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "thesis_guidance_logs_supervisor_id_fkey";
            columns: ["supervisor_id"];
            isOneToOne: false;
            referencedRelation: "lecturer_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "thesis_guidance_logs_supervisor_id_fkey";
            columns: ["supervisor_id"];
            isOneToOne: false;
            referencedRelation: "lecturers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "thesis_guidance_logs_thesis_id_fkey";
            columns: ["thesis_id"];
            isOneToOne: false;
            referencedRelation: "theses";
            referencedColumns: ["id"];
          },
        ];
      };
      thesis_scores: {
        Row: {
          created_at: string;
          defense_id: string;
          id: string;
          is_demo: boolean;
          lecturer_id: string;
          role: Database["public"]["Enums"]["panel_role"];
          score: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          defense_id: string;
          id?: string;
          is_demo?: boolean;
          lecturer_id: string;
          role: Database["public"]["Enums"]["panel_role"];
          score?: number | null;
        };
        Update: {
          created_at?: string;
          defense_id?: string;
          id?: string;
          is_demo?: boolean;
          lecturer_id?: string;
          role?: Database["public"]["Enums"]["panel_role"];
          score?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "thesis_scores_defense_id_fkey";
            columns: ["defense_id"];
            isOneToOne: false;
            referencedRelation: "thesis_defenses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "thesis_scores_lecturer_id_fkey";
            columns: ["lecturer_id"];
            isOneToOne: false;
            referencedRelation: "lecturer_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "thesis_scores_lecturer_id_fkey";
            columns: ["lecturer_id"];
            isOneToOne: false;
            referencedRelation: "lecturers";
            referencedColumns: ["id"];
          },
        ];
      };
      thesis_supervisors: {
        Row: {
          created_at: string;
          defense_approved_at: string | null;
          id: string;
          is_demo: boolean;
          lecturer_id: string;
          thesis_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          defense_approved_at?: string | null;
          id?: string;
          is_demo?: boolean;
          lecturer_id: string;
          thesis_id: string;
        };
        Update: {
          created_at?: string;
          defense_approved_at?: string | null;
          id?: string;
          is_demo?: boolean;
          lecturer_id?: string;
          thesis_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "thesis_supervisors_lecturer_id_fkey";
            columns: ["lecturer_id"];
            isOneToOne: false;
            referencedRelation: "lecturer_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "thesis_supervisors_lecturer_id_fkey";
            columns: ["lecturer_id"];
            isOneToOne: false;
            referencedRelation: "lecturers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "thesis_supervisors_thesis_id_fkey";
            columns: ["thesis_id"];
            isOneToOne: false;
            referencedRelation: "theses";
            referencedColumns: ["id"];
          },
        ];
      };
      tracer_receipts: {
        Row: {
          created_at: string;
          id: string;
          is_demo: boolean;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          student_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tracer_receipts_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: true;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      tracer_responses: {
        Row: {
          id: string;
          is_demo: boolean;
          occupation: string;
          preparation: number;
          relevance: number | null;
          waiting: string | null;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          is_demo?: boolean;
          occupation: string;
          preparation: number;
          relevance?: number | null;
          waiting?: string | null;
        };
        Update: {
          id?: string;
          is_demo?: boolean;
          occupation?: string;
          preparation?: number;
          relevance?: number | null;
          waiting?: string | null;
        };
        Relationships: [];
      };
      virtual_accounts: {
        Row: {
          bank_code: string;
          bill_id: string;
          created_at: string;
          expires_at: string;
          id: string;
          installment_id: string | null;
          is_demo: boolean;
          number: string;
          replaced_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          bank_code: string;
          bill_id: string;
          created_at?: string;
          expires_at: string;
          id?: string;
          installment_id?: string | null;
          is_demo?: boolean;
          number: string;
          replaced_at?: string | null;
        };
        Update: {
          bank_code?: string;
          bill_id?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          installment_id?: string | null;
          is_demo?: boolean;
          number?: string;
          replaced_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "virtual_accounts_bill_id_fkey";
            columns: ["bill_id"];
            isOneToOne: false;
            referencedRelation: "bills";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "virtual_accounts_installment_id_fkey";
            columns: ["installment_id"];
            isOneToOne: false;
            referencedRelation: "bill_installments";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      lecturer_directory: {
        Row: {
          faculty_id: string | null;
          full_name: string | null;
          id: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "lecturers_faculty_id_fkey";
            columns: ["faculty_id"];
            isOneToOne: false;
            referencedRelation: "faculties";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      activate_semester: { Args: { p_semester_id: string }; Returns: undefined };
      activity_kind_points: { Args: { p_kind: string }; Returns: number };
      activity_points: { Args: { p_student_id: string }; Returns: number };
      add_group: {
        Args: {
          p_assignment: Omit<
            Database["public"]["Tables"]["assignments"]["Row"],
            Database["public"]["Tables"]["assignments"]["ComputedFields"]
          >;
        };
        Returns: string;
      };
      add_group_member: {
        Args: {
          p_assignment: Omit<
            Database["public"]["Tables"]["assignments"]["Row"],
            Database["public"]["Tables"]["assignments"]["ComputedFields"]
          >;
          p_group_id: string;
          p_student_id: string;
        };
        Returns: undefined;
      };
      advisee_results: {
        Args: Record<PropertyKey, never>;
        Returns: {
          results: Json;
          student_id: string;
        }[];
      };
      advises: { Args: { p_student_id: string }; Returns: boolean };
      answer_appeal: {
        Args: { p_appeal_id: string; p_note: string; p_scores?: Json };
        Returns: undefined;
      };
      answer_question: {
        Args: { p_body: string; p_question_id: string };
        Returns: undefined;
      };
      appeal_grade: {
        Args: { p_class_id: string; p_reason: string };
        Returns: string;
      };
      appeal_list: {
        Args: Record<PropertyKey, never>;
        Returns: {
          admin_note: string;
          after: Json;
          appeal_id: string;
          before: Json;
          class_id: string;
          course: Json;
          decided_at: string;
          is_uas_blocked: boolean;
          lecturer_note: string;
          nim: string;
          reason: string;
          section: string;
          sent_at: string;
          status: string;
          student_name: string;
          weight_assignment: number;
          weight_uas: number;
          weight_uts: number;
        }[];
      };
      appealable_classes: {
        Args: Record<PropertyKey, never>;
        Returns: {
          class_id: string;
          closes_at: string;
          course: Json;
          letter: string;
          section: string;
        }[];
      };
      apply_as_assistant: {
        Args: { p_reason: string; p_vacancy_id: string };
        Returns: string;
      };
      apply_for_scholarship: {
        Args: { p_reason: string; p_scholarship_id: string };
        Returns: string;
      };
      approve_defense: { Args: { p_thesis_id: string }; Returns: undefined };
      ask_question: {
        Args: { p_body: string; p_class_id: string; p_title: string };
        Returns: string;
      };
      assign_exam_seats: {
        Args: {
          p_semester_id: string;
          p_type: Database["public"]["Enums"]["session_type"];
        };
        Returns: number;
      };
      assistant_certificates: {
        Args: { p_student_id: string };
        Returns: {
          application_id: string;
          code: string;
          course: Json;
          ended_on: string;
          hours: number;
          section: string;
          unit: string;
        }[];
      };
      assistant_finished: {
        Args: { p_application_id: string };
        Returns: boolean;
      };
      assistant_list: {
        Args: Record<PropertyKey, never>;
        Returns: {
          academic_year: string;
          application_id: string;
          can_manage: boolean;
          class_id: string;
          confirmed_hours: number;
          course: Json;
          decided_at: string;
          ends_on: string;
          gpa: number;
          is_current: boolean;
          is_finished: boolean;
          letter: string;
          nim: string;
          note: string;
          pending_entries: number;
          program: Json;
          reason: string;
          section: string;
          sent_at: string;
          status: string;
          student_name: string;
          term: Database["public"]["Enums"]["semester_term"];
          unit: string;
          vacancy_id: string;
        }[];
      };
      assistant_log: {
        Args: Record<PropertyKey, never>;
        Returns: {
          activity: string;
          application_id: string;
          entry_id: string;
          feedback: string;
          hours: number;
          status: Database["public"]["Enums"]["guidance_status"];
          worked_on: string;
        }[];
      };
      assistant_openings: {
        Args: Record<PropertyKey, never>;
        Returns: {
          applicants: number;
          class_id: string;
          closes_at: string;
          course: Json;
          description: string;
          lecturer_name: string;
          location: string;
          meetings: Json;
          places: number;
          problem: string;
          section: string;
          shifts: string;
          taken: number;
          unit: string;
          vacancy_id: string;
        }[];
      };
      assistant_places_taken: {
        Args: { p_vacancy_id: string };
        Returns: number;
      };
      assistant_problem: {
        Args: { p_student_id: string; p_vacancy_id: string };
        Returns: string;
      };
      assisted_assignments: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      assisted_classes: { Args: Record<PropertyKey, never>; Returns: string[] };
      assisted_sessions: { Args: Record<PropertyKey, never>; Returns: string[] };
      assisted_submissions: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      assists: { Args: { p_class_id: string }; Returns: boolean };
      assists_assignment: {
        Args: { p_assignment_id: string };
        Returns: boolean;
      };
      attends_session: { Args: { p_session_id: string }; Returns: boolean };
      bill_total: { Args: { p_bill_id: string }; Returns: number };
      book_consultation: {
        Args: { p_slot_id: string; p_topic: string };
        Returns: undefined;
      };
      can_discuss: { Args: { p_class_id: string }; Returns: boolean };
      can_follow_student: { Args: { p_student_id: string }; Returns: boolean };
      can_graduate: { Args: { p_student_id: string }; Returns: boolean };
      can_read_grade: { Args: { p_enrollment_id: string }; Returns: boolean };
      can_read_group: { Args: { p_group_id: string }; Returns: boolean };
      can_read_internship: {
        Args: { p_internship_id: string };
        Returns: boolean;
      };
      can_read_material: {
        Args: { p_is_published: boolean; p_session_id: string };
        Returns: boolean;
      };
      can_read_review: { Args: { p_submission_id: string }; Returns: boolean };
      can_read_syllabus: { Args: { p_class_id: string }; Returns: boolean };
      can_read_thesis: { Args: { p_thesis_id: string }; Returns: boolean };
      can_read_thesis_scores: {
        Args: { p_defense_id: string };
        Returns: boolean;
      };
      can_see_bills: { Args: { p_student_id: string }; Returns: boolean };
      can_see_orientation: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      cancel_ceremony_registration: {
        Args: { p_ceremony_id: string };
        Returns: undefined;
      };
      cancel_consultation: {
        Args: { p_reason: string; p_slot_id: string };
        Returns: undefined;
      };
      cancel_event_registration: {
        Args: { p_event_id: string };
        Returns: undefined;
      };
      cancel_session: {
        Args: { p_reason: string; p_session_id: string };
        Returns: undefined;
      };
      ceremony_seats: {
        Args: Record<PropertyKey, never>;
        Returns: {
          ceremony_id: string;
          taken: number;
        }[];
      };
      change_history: {
        Args: { p_kind: string; p_page: number; p_query: string };
        Returns: {
          action: string;
          actor_name: string;
          after: Json;
          before: Json;
          class_id: string;
          code: string;
          course: Json;
          happened_at: string;
          id: string;
          nim: string;
          reason: string;
          section: string;
          session_number: number;
          student_name: string;
          total: number;
        }[];
      };
      check_mbkm_courses: {
        Args: { p_course_ids: string[]; p_student_id: string };
        Returns: undefined;
      };
      child_sessions: {
        Args: { p_from?: string; p_student_id: string; p_to?: string };
        Returns: {
          change_reason: string;
          class_id: string;
          course: Json;
          course_code: string;
          ends_at: string;
          id: string;
          is_closed: boolean;
          is_open: boolean;
          lecturer_name: string;
          mode: Database["public"]["Enums"]["session_mode"];
          number: number;
          original_starts_at: string;
          own_status: Database["public"]["Enums"]["attendance_status"];
          room: string;
          section: string;
          starts_at: string;
          status: Database["public"]["Enums"]["session_status"];
          topic: string;
          type: Database["public"]["Enums"]["session_type"];
        }[];
      };
      choose_best_answer: {
        Args: { p_answer_id: string; p_question_id: string };
        Returns: undefined;
      };
      claim_post: { Args: { p_body: string }; Returns: string };
      class_analytics: { Args: { p_class_id: string }; Returns: Json };
      class_people: {
        Args: { p_class_id: string };
        Returns: {
          full_name: string;
          nim: string;
          program: Json;
          student_id: string;
        }[];
      };
      class_problem: {
        Args: {
          p_class_id: string;
          p_other_ids: string[];
          p_student_id: string;
        };
        Returns: string;
      };
      class_questions: {
        Args: { p_class_id: string };
        Returns: {
          answers: number;
          asked_at: string;
          author_name: string;
          author_role: Database["public"]["Enums"]["user_role"];
          body: string;
          has_best_answer: boolean;
          is_assistant: boolean;
          last_at: string;
          question_id: string;
          title: string;
        }[];
      };
      class_seats: {
        Args: { p_semester_id: string };
        Returns: {
          class_id: string;
          taken: number;
        }[];
      };
      class_syllabus: {
        Args: { p_class_id: string };
        Returns: {
          description: string;
          is_published: boolean;
          outcomes: string[];
          readings: string[];
          sessions: Json;
          updated_at: string;
        }[];
      };
      class_totals: { Args: { p_class_id: string }; Returns: Json };
      classes_sks: { Args: { p_class_ids: string[] }; Returns: number };
      clean_lines: {
        Args: { p_limit: number; p_lines: string[] };
        Returns: string[];
      };
      clear_consultation_slots: {
        Args: { p_ends_at: string; p_lecturer_id: string; p_starts_at: string };
        Returns: undefined;
      };
      close_attendance: { Args: { p_session_id: string }; Returns: undefined };
      close_krs_period: {
        Args: { p_semester_id: string; p_study_program_id?: string };
        Returns: number;
      };
      confirm_appeal: {
        Args: { p_appeal_id: string; p_is_confirmed: boolean; p_note: string };
        Returns: undefined;
      };
      confirm_revisions: { Args: { p_thesis_id: string }; Returns: undefined };
      confirm_upload: { Args: { p_upload_id: string }; Returns: undefined };
      conversation_with: { Args: { p_person_id: string }; Returns: string };
      coordinates_internship: {
        Args: { p_internship_id: string };
        Returns: boolean;
      };
      coordinates_thesis: { Args: { p_thesis_id: string }; Returns: boolean };
      copy_syllabus: {
        Args: { p_class_id: string; p_from_class_id: string };
        Returns: undefined;
      };
      correct_attendance: {
        Args: {
          p_reason: string;
          p_session_id: string;
          p_status: Database["public"]["Enums"]["attendance_status"];
          p_student_id: string;
        };
        Returns: undefined;
      };
      course_problem: {
        Args: { p_course_id: string; p_student_id: string };
        Returns: string;
      };
      course_results: {
        Args: { p_student_id: string };
        Returns: {
          course_id: string;
          letter: string;
          points: number;
          semester_id: string;
          sks: number;
          starts_on: string;
        }[];
      };
      create_class: {
        Args: {
          p_capacity: number;
          p_course_id: string;
          p_end_time?: string;
          p_lecturer_id: string;
          p_room?: string;
          p_second_weekday?: number;
          p_section: string;
          p_semester_id: string;
          p_start_time?: string;
          p_weekday?: number;
        };
        Returns: string;
      };
      create_group: { Args: { p_assignment_id: string }; Returns: string };
      create_virtual_account: {
        Args: { p_bank_code: string; p_bill_id: string };
        Returns: string;
      };
      current_gpa: { Args: { p_student_id: string }; Returns: number };
      current_lecturer_id: { Args: Record<PropertyKey, never>; Returns: string };
      current_profile_id: { Args: Record<PropertyKey, never>; Returns: string };
      current_role_name: {
        Args: Record<PropertyKey, never>;
        Returns: Database["public"]["Enums"]["user_role"];
      };
      current_student: {
        Args: Record<PropertyKey, never>;
        Returns: {
          advisor_id: string | null;
          created_at: string;
          entry_year: number;
          id: string;
          is_demo: boolean;
          nim: string;
          profile_id: string;
          status: Database["public"]["Enums"]["student_status"];
          study_program_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "students";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      decide_defense: {
        Args: {
          p_defense_id: string;
          p_result: Database["public"]["Enums"]["defense_result"];
          p_revision_notes: string;
        };
        Returns: undefined;
      };
      decide_graduation: {
        Args: {
          p_is_approved: boolean;
          p_note: string;
          p_registration_id: string;
        };
        Returns: undefined;
      };
      defense_score: { Args: { p_defense_id: string }; Returns: number };
      delete_announcement: {
        Args: { p_announcement_id: string };
        Returns: undefined;
      };
      delete_assignment: { Args: { p_assignment_id: string }; Returns: string };
      delete_assistant_hours: {
        Args: { p_entry_id: string };
        Returns: undefined;
      };
      delete_assistant_vacancy: {
        Args: { p_vacancy_id: string };
        Returns: undefined;
      };
      delete_campus_note: { Args: { p_note_id: string }; Returns: undefined };
      delete_ceremony: { Args: { p_ceremony_id: string }; Returns: undefined };
      delete_class: { Args: { p_class_id: string }; Returns: undefined };
      delete_event: { Args: { p_event_id: string }; Returns: string };
      delete_group_task: { Args: { p_task_id: string }; Returns: undefined };
      delete_material: { Args: { p_material_id: string }; Returns: string };
      delete_orientation_day: { Args: { p_day_id: string }; Returns: undefined };
      delete_orientation_group: {
        Args: { p_group_id: string };
        Returns: undefined;
      };
      delete_person: { Args: { p_profile_id: string }; Returns: undefined };
      delete_post: { Args: { p_post_id: string }; Returns: undefined };
      delete_scholarship: {
        Args: { p_scholarship_id: string };
        Returns: undefined;
      };
      discussion_thread: {
        Args: { p_class_id: string; p_question_id: string };
        Returns: {
          author_name: string;
          author_role: Database["public"]["Enums"]["user_role"];
          body: string;
          is_assistant: boolean;
          is_best: boolean;
          is_mine: boolean;
          post_id: string;
          posted_at: string;
          title: string;
        }[];
      };
      end_assistant: {
        Args: { p_application_id: string; p_note: string };
        Returns: undefined;
      };
      end_scholarship: {
        Args: { p_application_id: string; p_note: string };
        Returns: undefined;
      };
      enrolled_classes: { Args: Record<PropertyKey, never>; Returns: string[] };
      enrolled_sessions: { Args: Record<PropertyKey, never>; Returns: string[] };
      enrollments_with_readable_grade: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      evaluation_is_open: { Args: { p_class_id: string }; Returns: boolean };
      evaluation_results: {
        Args: Record<PropertyKey, never>;
        Returns: {
          academic_year: string;
          clarity: number;
          class_id: string;
          code: string;
          course: Json;
          fairness: number;
          is_published: boolean;
          lecturer_name: string;
          preparation: number;
          punctuality: number;
          responses: number;
          section: string;
          semester_id: string;
          starts_on: string;
          students: number;
          support: number;
          term: Database["public"]["Enums"]["semester_term"];
        }[];
      };
      event_seats: {
        Args: Record<PropertyKey, never>;
        Returns: {
          event_id: string;
          taken: number;
        }[];
      };
      examines_thesis: { Args: { p_thesis_id: string }; Returns: boolean };
      fill_groups: { Args: { p_assignment_id: string }; Returns: number };
      fill_orientation_groups: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      fill_seats: { Args: { p_class_id: string }; Returns: undefined };
      first_steps: {
        Args: Record<PropertyKey, never>;
        Returns: {
          attended: number;
          code: string;
          days: number;
          full_name: string;
          group_number: number;
          has_card: boolean;
          has_met_advisor: boolean;
          has_paid: boolean;
          krs_status: string;
          nim: string;
          program: Json;
          student_id: string;
        }[];
      };
      free_consultation_slots: {
        Args: Record<PropertyKey, never>;
        Returns: {
          ends_at: string;
          is_clash: boolean;
          mode: Database["public"]["Enums"]["session_mode"];
          room: string;
          slot_id: string;
          starts_at: string;
        }[];
      };
      give_back_consultation: {
        Args: { p_slot_id: string };
        Returns: undefined;
      };
      grade_as_json: { Args: { p_enrollment_id: string }; Returns: Json };
      grade_for: {
        Args: { p_score: number };
        Returns: {
          letter: string;
          points: number;
        }[];
      };
      grade_internship: {
        Args: {
          p_field_score: number;
          p_internship_id: string;
          p_supervisor_score: number;
        };
        Returns: undefined;
      };
      grade_mbkm: {
        Args: { p_mbkm_id: string; p_scores: Json };
        Returns: undefined;
      };
      graduation_candidates: {
        Args: Record<PropertyKey, never>;
        Returns: {
          bills_paid: boolean;
          full_name: string;
          gpa: number;
          graduated_at: string;
          has_failed: boolean;
          has_thesis_file: boolean;
          lab: boolean;
          library: boolean;
          missing: Json;
          nim: string;
          passed_sks: number;
          points: number;
          predicate: string;
          program: Json;
          registration: string;
          semesters: number;
          status: Database["public"]["Enums"]["student_status"];
          student_id: string;
          thesis: Database["public"]["Enums"]["thesis_status"];
        }[];
      };
      graduation_facts: {
        Args: { p_student_id: string };
        Returns: {
          bills_paid: boolean;
          gpa: number;
          has_failed: boolean;
          has_thesis_file: boolean;
          lab: boolean;
          library: boolean;
          missing: Json;
          passed_sks: number;
          points: number;
          semesters: number;
          thesis: Database["public"]["Enums"]["thesis_status"];
        }[];
      };
      graduation_predicate: {
        Args: { p_gpa: number; p_has_failed: boolean; p_semesters: number };
        Returns: string;
      };
      graduation_progress: {
        Args: { p_student_id: string };
        Returns: {
          bills_paid: boolean;
          gpa: number;
          graduated_at: string;
          has_failed: boolean;
          has_thesis_file: boolean;
          lab: boolean;
          library: boolean;
          missing: Json;
          passed_sks: number;
          points: number;
          predicate: string;
          registration: string;
          semesters: number;
          status: Database["public"]["Enums"]["student_status"];
          thesis: Database["public"]["Enums"]["thesis_status"];
        }[];
      };
      group_posts: {
        Args: { p_group_id: string };
        Returns: {
          author_name: string;
          body: string;
          is_mine: boolean;
          post_id: string;
          posted_at: string;
        }[];
      };
      has_answered_tracer: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      has_mbkm: {
        Args: { p_semester_id: string; p_student_id: string };
        Returns: boolean;
      };
      internship_overview: {
        Args: { p_internship_id?: string };
        Returns: {
          academic_year: string;
          confirmed_entries: number;
          course: Json;
          course_id: string;
          created_at: string;
          ends_on: string;
          enrollment_id: string;
          field_score: number;
          has_report: boolean;
          id: string;
          is_coordinator: boolean;
          is_supervisor: boolean;
          kind: Database["public"]["Enums"]["course_kind"];
          location: string;
          mentor_name: string;
          nim: string;
          note: string;
          pending_entries: number;
          place: string;
          plan: string;
          program: Json;
          starts_on: string;
          status: Database["public"]["Enums"]["internship_status"];
          student_id: string;
          student_name: string;
          supervisor_name: string;
          supervisor_score: number;
          term: Database["public"]["Enums"]["semester_term"];
        }[];
      };
      is_enrolled: { Args: { p_class_id: string }; Returns: boolean };
      is_first_year: { Args: { p_student_id: string }; Returns: boolean };
      is_group_member: { Args: { p_group_id: string }; Returns: boolean };
      is_localized: { Args: { value: Json }; Returns: boolean };
      is_parent_of: { Args: { p_student_id: string }; Returns: boolean };
      is_public_demo_account: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_short_semester: { Args: { p_semester_id: string }; Returns: boolean };
      is_waiting_to_graduate: {
        Args: { p_student_id: string };
        Returns: boolean;
      };
      issue_bill: {
        Args: {
          p_amount: number;
          p_due_at: string;
          p_is_demo: boolean;
          p_kind: Database["public"]["Enums"]["bill_kind"];
          p_quantity: number;
          p_semester_id: string;
          p_student_id: string;
        };
        Returns: boolean;
      };
      issue_registration_bills: {
        Args: { p_semester_id: string; p_study_program_id?: string };
        Returns: number;
      };
      join_group: { Args: { p_group_id: string }; Returns: undefined };
      join_waitlist: { Args: { p_class_id: string }; Returns: undefined };
      krs_class_ids: { Args: { p_krs_id: string }; Returns: string[] };
      leave_group: { Args: { p_assignment_id: string }; Returns: undefined };
      leave_waitlist: { Args: { p_class_id: string }; Returns: undefined };
      lecture_absences: {
        Args: { p_class_id: string; p_student_id: string };
        Returns: number;
      };
      lecturer_is_busy: {
        Args: { p_ends_at: string; p_lecturer_id: string; p_starts_at: string };
        Returns: boolean;
      };
      link_parent: {
        Args: {
          p_full_name?: string;
          p_parent_profile_id?: string;
          p_relationship: string;
          p_student_id: string;
        };
        Returns: string;
      };
      live_version: { Args: { p_id: string; p_kind: string }; Returns: string };
      lock_assistants: { Args: Record<PropertyKey, never>; Returns: undefined };
      lock_for_choosing: {
        Args: { p_assignment_id: string };
        Returns: {
          allow_late: boolean;
          attachment_path: string | null;
          class_id: string;
          created_at: string;
          due_at: string;
          group_max: number | null;
          group_min: number | null;
          group_mode: string | null;
          groups_close_at: string | null;
          id: string;
          instructions: string;
          is_demo: boolean;
          scores_published_at: string | null;
          session_id: string | null;
          title: string;
        };
        SetofOptions: {
          from: "*";
          to: "assignments";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      lock_for_group_change: {
        Args: { p_assignment_id: string };
        Returns: {
          allow_late: boolean;
          attachment_path: string | null;
          class_id: string;
          created_at: string;
          due_at: string;
          group_max: number | null;
          group_min: number | null;
          group_mode: string | null;
          groups_close_at: string | null;
          id: string;
          instructions: string;
          is_demo: boolean;
          scores_published_at: string | null;
          session_id: string | null;
          title: string;
        };
        SetofOptions: {
          from: "*";
          to: "assignments";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      lock_for_syllabus: {
        Args: { p_class_id: string };
        Returns: {
          capacity: number;
          course_id: string;
          created_at: string;
          grades_published_at: string | null;
          id: string;
          is_demo: boolean;
          lecturer_id: string;
          section: string;
          semester_id: string;
          weight_assignment: number;
          weight_uas: number;
          weight_uts: number;
        };
        SetofOptions: {
          from: "*";
          to: "classes";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      lock_gradable_class: {
        Args: { p_class_id: string };
        Returns: {
          capacity: number;
          course_id: string;
          created_at: string;
          grades_published_at: string | null;
          id: string;
          is_demo: boolean;
          lecturer_id: string;
          section: string;
          semester_id: string;
          weight_assignment: number;
          weight_uas: number;
          weight_uts: number;
        };
        SetofOptions: {
          from: "*";
          to: "classes";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      lock_internship: {
        Args: {
          p_duty: string;
          p_internship_id: string;
          p_steps: Database["public"]["Enums"]["internship_status"][];
        };
        Returns: {
          created_at: string;
          ends_on: string;
          enrollment_id: string;
          field_score: number | null;
          id: string;
          is_demo: boolean;
          location: string;
          mentor_name: string;
          note: string | null;
          place: string;
          plan: string;
          report_path: string | null;
          starts_on: string;
          status: Database["public"]["Enums"]["internship_status"];
          student_id: string;
          supervisor_id: string | null;
          supervisor_score: number | null;
        };
        SetofOptions: {
          from: "*";
          to: "internships";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      lock_lecturer_time: {
        Args: { p_lecturer_id: string };
        Returns: undefined;
      };
      lock_open_defense: {
        Args: { p_defense_id: string };
        Returns: {
          attempt: number;
          created_at: string;
          ends_at: string;
          id: string;
          is_demo: boolean;
          meeting_url: string | null;
          result: Database["public"]["Enums"]["defense_result"] | null;
          revision_notes: string | null;
          room: string | null;
          starts_at: string;
          thesis_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "thesis_defenses";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      lock_own_session: {
        Args: { p_session_id: string };
        Returns: {
          change_reason: string | null;
          class_id: string;
          created_at: string;
          ends_at: string;
          id: string;
          is_demo: boolean;
          meeting_url: string | null;
          mode: Database["public"]["Enums"]["session_mode"];
          number: number;
          original_starts_at: string | null;
          room: string | null;
          starts_at: string;
          status: Database["public"]["Enums"]["session_status"];
          topic: string | null;
          type: Database["public"]["Enums"]["session_type"];
        };
        SetofOptions: {
          from: "*";
          to: "class_sessions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      lock_seats: { Args: { p_semester_id: string }; Returns: undefined };
      lock_thesis: {
        Args: {
          p_duty: string;
          p_steps: Database["public"]["Enums"]["thesis_status"][];
          p_thesis_id: string;
        };
        Returns: {
          abstract: string;
          created_at: string;
          final_file_path: string | null;
          id: string;
          is_demo: boolean;
          note: string | null;
          preferred_supervisor_id: string;
          seminar_passed_at: string | null;
          status: Database["public"]["Enums"]["thesis_status"];
          student_id: string;
          title: string;
        };
        SetofOptions: {
          from: "*";
          to: "theses";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      lower_bill: {
        Args: {
          p_amount: number;
          p_bill: Omit<
            Database["public"]["Tables"]["bills"]["Row"],
            Database["public"]["Tables"]["bills"]["ComputedFields"]
          >;
          p_description: string;
          p_source: string;
        };
        Returns: undefined;
      };
      manages_vacancy: { Args: { p_vacancy_id: string }; Returns: boolean };
      may_message: { Args: { p_person_id: string }; Returns: boolean };
      mbkm_block: { Args: { p_student_id: string }; Returns: string };
      mbkm_overview: {
        Args: { p_student_id?: string };
        Returns: {
          academic_year: string;
          advisor_note: string;
          courses: Json;
          created_at: string;
          decided_at: string;
          has_started: boolean;
          id: string;
          is_advisor: boolean;
          is_supervisor: boolean;
          kind: string;
          location: string;
          nim: string;
          note: string;
          place: string;
          plan: string;
          program: Json;
          semester_id: string;
          sks: number;
          status: string;
          student_id: string;
          student_name: string;
          supervisor_name: string;
          term: Database["public"]["Enums"]["semester_term"];
        }[];
      };
      message_contacts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          course: Json;
          full_name: string;
          person_id: string;
          relation: string;
          section: string;
        }[];
      };
      message_partners: {
        Args: { p_profile_id: string };
        Returns: {
          class_id: string;
          person_id: string;
          relation: string;
        }[];
      };
      message_person: {
        Args: { p_person_id: string };
        Returns: {
          can_write: boolean;
          full_name: string;
          role: Database["public"]["Enums"]["user_role"];
        }[];
      };
      messages_with: {
        Args: { p_person_id: string };
        Returns: {
          body: string;
          is_mine: boolean;
          message_id: string;
          sent_at: string;
        }[];
      };
      my_advisees: {
        Args: Record<PropertyKey, never>;
        Returns: {
          entry_year: number;
          full_name: string;
          nim: string;
          status: Database["public"]["Enums"]["student_status"];
          student_id: string;
          study_program_id: string;
        }[];
      };
      my_children: {
        Args: Record<PropertyKey, never>;
        Returns: {
          full_name: string;
          nim: string;
          program: Json;
          relationship: string;
          status: Database["public"]["Enums"]["student_status"];
          student_id: string;
        }[];
      };
      my_consultations: {
        Args: Record<PropertyKey, never>;
        Returns: {
          cancel_reason: string;
          cancelled_at: string;
          ends_at: string;
          is_booked: boolean;
          meeting_url: string;
          mode: Database["public"]["Enums"]["session_mode"];
          note: string;
          person_name: string;
          room: string;
          slot_id: string;
          starts_at: string;
          topic: string;
        }[];
      };
      my_conversations: {
        Args: Record<PropertyKey, never>;
        Returns: {
          full_name: string;
          is_last_mine: boolean;
          last_at: string;
          last_body: string;
          person_id: string;
          unread: number;
        }[];
      };
      my_mbkm_block: { Args: Record<PropertyKey, never>; Returns: string };
      my_open_evaluations: {
        Args: Record<PropertyKey, never>;
        Returns: {
          academic_year: string;
          class_id: string;
          code: string;
          course: Json;
          lecturer_name: string;
          section: string;
          semester_id: string;
          term: Database["public"]["Enums"]["semester_term"];
        }[];
      };
      my_orientation_group: {
        Args: Record<PropertyKey, never>;
        Returns: {
          members: Json;
          mentor_name: string;
          mentor_program: Json;
          number: number;
        }[];
      };
      my_parents: {
        Args: Record<PropertyKey, never>;
        Returns: {
          full_name: string;
          relationship: string;
        }[];
      };
      my_request_options: {
        Args: Record<PropertyKey, never>;
        Returns: {
          block: string;
          kind: string;
        }[];
      };
      new_certificate_code: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      newest_entry_year: { Args: Record<PropertyKey, never>; Returns: number };
      notify_appeal: {
        Args: {
          p_appeal: Omit<
            Database["public"]["Tables"]["grade_appeals"]["Row"],
            Database["public"]["Tables"]["grade_appeals"]["ComputedFields"]
          >;
          p_message_key: string;
          p_to: string;
        };
        Returns: undefined;
      };
      notify_class: {
        Args: { p_class_id: string; p_message_key: string; p_params: Json };
        Returns: undefined;
      };
      notify_class_lecturer: {
        Args: {
          p_class_id: string;
          p_href: string;
          p_message_key: string;
          p_params: Json;
        };
        Returns: undefined;
      };
      notify_event: {
        Args: {
          p_event_id: string;
          p_has_page: boolean;
          p_message_key: string;
          p_params: Json;
        };
        Returns: undefined;
      };
      notify_family: {
        Args: {
          p_is_demo: boolean;
          p_message_key: string;
          p_page: string;
          p_params: Json;
          p_student_id: string;
        };
        Returns: undefined;
      };
      notify_first_years: {
        Args: { p_message_key: string; p_params: Json };
        Returns: undefined;
      };
      notify_graduates: {
        Args: { p_ceremony_id: string; p_message_key: string; p_params: Json };
        Returns: undefined;
      };
      notify_group_change: {
        Args: {
          p_assignment: Omit<
            Database["public"]["Tables"]["assignments"]["Row"],
            Database["public"]["Tables"]["assignments"]["ComputedFields"]
          >;
          p_student_id: string;
        };
        Returns: undefined;
      };
      notify_internship: {
        Args: {
          p_internship_id: string;
          p_message_key: string;
          p_params: Json;
          p_to: string;
        };
        Returns: undefined;
      };
      notify_mbkm: {
        Args: {
          p_mbkm_id: string;
          p_message_key: string;
          p_params: Json;
          p_to: string;
        };
        Returns: undefined;
      };
      notify_once: {
        Args: {
          p_href: string;
          p_is_demo: boolean;
          p_message_key: string;
          p_params: Json;
          p_profile_id: string;
        };
        Returns: undefined;
      };
      notify_parents: {
        Args: {
          p_is_demo: boolean;
          p_message_key: string;
          p_page: string;
          p_params: Json;
          p_student_id: string;
        };
        Returns: undefined;
      };
      notify_person: {
        Args: {
          p_href: string;
          p_is_demo: boolean;
          p_message_key: string;
          p_params: Json;
          p_profile_id: string;
        };
        Returns: undefined;
      };
      notify_students: {
        Args: {
          p_class_id: string;
          p_message_key: string;
          p_page: string;
          p_params: Json;
        };
        Returns: undefined;
      };
      notify_thesis: {
        Args: {
          p_message_key: string;
          p_params: Json;
          p_thesis_id: string;
          p_to: string[];
        };
        Returns: undefined;
      };
      open_attendance: { Args: { p_session_id: string }; Returns: undefined };
      open_consultation_slots: {
        Args: {
          p_count: number;
          p_meeting_url: string;
          p_minutes: number;
          p_mode: Database["public"]["Enums"]["session_mode"];
          p_room: string;
          p_starts_at: string;
        };
        Returns: number;
      };
      owns_internship: { Args: { p_internship_id: string }; Returns: boolean };
      owns_thesis: { Args: { p_thesis_id: string }; Returns: boolean };
      payment_problem: {
        Args: { p_semester_id: string; p_student_id: string };
        Returns: string;
      };
      place_first_year: {
        Args: { p_group_id: string; p_student_id: string };
        Returns: undefined;
      };
      place_in_group: {
        Args: {
          p_assignment_id: string;
          p_group_id: string;
          p_is_new: boolean;
          p_student_id: string;
        };
        Returns: undefined;
      };
      post_announcement: {
        Args: {
          p_body: string;
          p_class_id: string;
          p_scope: Database["public"]["Enums"]["announcement_scope"];
          p_study_program_id: string;
          p_title: string;
        };
        Returns: string;
      };
      post_to_group: {
        Args: { p_body: string; p_group_id: string };
        Returns: undefined;
      };
      posting_is_stopped: { Args: Record<PropertyKey, never>; Returns: boolean };
      project_groups_of: {
        Args: { p_assignment_id: string };
        Returns: {
          group_id: string;
          has_submitted: boolean;
          is_mine: boolean;
          members: Json;
          number: number;
          submitted_at: string;
          submitted_by_name: string;
        }[];
      };
      publish_grades: { Args: { p_class_id: string }; Returns: undefined };
      publish_scores: { Args: { p_assignment_id: string }; Returns: undefined };
      publish_thesis_grade: {
        Args: { p_thesis_id: string };
        Returns: undefined;
      };
      read_conversation: {
        Args: { p_person_id: string; p_until: string };
        Returns: undefined;
      };
      record_card_opening: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      record_ceremony_check_in: {
        Args: { p_ceremony_id: string; p_profile_id: string };
        Returns: {
          checked_in_at: string;
          is_new: boolean;
          seat_number: number;
        }[];
      };
      record_check_in: {
        Args: { p_profile_id: string; p_session_id: string };
        Returns: {
          checked_in_at: string;
          is_new: boolean;
          status: Database["public"]["Enums"]["attendance_status"];
        }[];
      };
      record_defense_score: {
        Args: { p_defense_id: string; p_score: number };
        Returns: undefined;
      };
      record_event_check_in: {
        Args: { p_event_id: string; p_profile_id: string };
        Returns: {
          checked_in_at: string;
          is_new: boolean;
        }[];
      };
      record_material_view: {
        Args: { p_material_id: string };
        Returns: undefined;
      };
      record_orientation_check_in: {
        Args: { p_day_id: string; p_profile_id: string };
        Returns: {
          checked_in_at: string;
          has_certificate: boolean;
          is_new: boolean;
        }[];
      };
      record_seminar: {
        Args: { p_is_passed: boolean; p_note: string; p_thesis_id: string };
        Returns: undefined;
      };
      refresh_orientation_certificate: {
        Args: { p_student_id: string };
        Returns: undefined;
      };
      register_ceremony: {
        Args: { p_ceremony_id: string; p_guests: number; p_toga_size: string };
        Returns: number;
      };
      register_defense: { Args: { p_thesis_id: string }; Returns: undefined };
      register_event: { Args: { p_event_id: string }; Returns: undefined };
      register_graduation: { Args: Record<PropertyKey, never>; Returns: string };
      remind_student: {
        Args: { p_class_id: string; p_note: string; p_student_id: string };
        Returns: undefined;
      };
      remind_unpaid_bills: {
        Args: { p_study_program_id?: string };
        Returns: number;
      };
      remove_group_member: {
        Args: { p_assignment_id: string; p_student_id: string };
        Returns: undefined;
      };
      reopen_grades: {
        Args: { p_class_id: string; p_reason: string };
        Returns: undefined;
      };
      replace_demo_data: {
        Args: { p_payload: Json; p_period: string };
        Returns: undefined;
      };
      request_block: {
        Args: { p_kind: string; p_student_id: string };
        Returns: string;
      };
      request_leave: {
        Args: { p_reason: string; p_session_id: string; p_upload_id: string };
        Returns: string;
      };
      request_list: {
        Args: Record<PropertyKey, never>;
        Returns: {
          academic_year: string;
          advisor_note: string;
          code: string;
          decided_at: string;
          kind: string;
          nim: string;
          note: string;
          program: Json;
          reason: string;
          recipient: string;
          recipient_city: string;
          request_id: string;
          sent_at: string;
          status: string;
          student_id: string;
          student_name: string;
          term: Database["public"]["Enums"]["semester_term"];
        }[];
      };
      request_relief: {
        Args: { p_bill_id: string; p_reason: string };
        Returns: string;
      };
      request_service: {
        Args: {
          p_kind: string;
          p_reason: string;
          p_recipient?: string;
          p_recipient_city?: string;
        };
        Returns: string;
      };
      require_admin: { Args: Record<PropertyKey, never>; Returns: undefined };
      require_can_request_leave: {
        Args: { p_session_id: string };
        Returns: {
          change_reason: string | null;
          class_id: string;
          created_at: string;
          ends_at: string;
          id: string;
          is_demo: boolean;
          meeting_url: string | null;
          mode: Database["public"]["Enums"]["session_mode"];
          number: number;
          original_starts_at: string | null;
          room: string | null;
          starts_at: string;
          status: Database["public"]["Enums"]["session_status"];
          topic: string | null;
          type: Database["public"]["Enums"]["session_type"];
        };
        SetofOptions: {
          from: "*";
          to: "class_sessions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      require_can_submit: {
        Args: { p_assignment_id: string };
        Returns: {
          allow_late: boolean;
          attachment_path: string | null;
          class_id: string;
          created_at: string;
          due_at: string;
          group_max: number | null;
          group_min: number | null;
          group_mode: string | null;
          groups_close_at: string | null;
          id: string;
          instructions: string;
          is_demo: boolean;
          scores_published_at: string | null;
          session_id: string | null;
          title: string;
        };
        SetofOptions: {
          from: "*";
          to: "assignments";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      require_collecting_student: {
        Args: Record<PropertyKey, never>;
        Returns: {
          advisor_id: string | null;
          created_at: string;
          entry_year: number;
          id: string;
          is_demo: boolean;
          nim: string;
          profile_id: string;
          status: Database["public"]["Enums"]["student_status"];
          study_program_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "students";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      require_group_member: {
        Args: { p_group_id: string };
        Returns: {
          assignment_id: string;
          created_at: string;
          file_path: string | null;
          id: string;
          is_demo: boolean;
          number: number;
          submitted_at: string | null;
          submitted_by: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "project_groups";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      reschedule_session: {
        Args: {
          p_ends_at: string;
          p_meeting_url: string;
          p_mode: Database["public"]["Enums"]["session_mode"];
          p_reason: string;
          p_room: string;
          p_session_id: string;
          p_starts_at: string;
        };
        Returns: undefined;
      };
      return_internship_report: {
        Args: { p_internship_id: string; p_note: string };
        Returns: undefined;
      };
      review_activity: {
        Args: { p_claim_id: string; p_is_approved: boolean; p_note: string };
        Returns: undefined;
      };
      review_assistant: {
        Args: {
          p_application_id: string;
          p_is_accepted: boolean;
          p_note: string;
        };
        Returns: undefined;
      };
      review_assistant_hours: {
        Args: {
          p_application_id: string;
          p_entry_ids: string[];
          p_feedback: string;
          p_is_confirmed: boolean;
        };
        Returns: undefined;
      };
      review_group: {
        Args: {
          p_feedback: string;
          p_group_id: string;
          p_points?: Json;
          p_score: number;
          p_scores: Json;
        };
        Returns: undefined;
      };
      review_guidance: {
        Args: { p_feedback: string; p_is_confirmed: boolean; p_log_id: string };
        Returns: undefined;
      };
      review_internship: {
        Args: {
          p_internship_id: string;
          p_is_approved: boolean;
          p_note: string;
          p_supervisor_id: string;
        };
        Returns: undefined;
      };
      review_krs: {
        Args: {
          p_decision: Database["public"]["Enums"]["krs_status"];
          p_krs_id: string;
          p_note?: string;
        };
        Returns: undefined;
      };
      review_leave: {
        Args: {
          p_decision: Database["public"]["Enums"]["leave_status"];
          p_note: string;
          p_request_id: string;
        };
        Returns: undefined;
      };
      review_logbook: {
        Args: {
          p_feedback: string;
          p_internship_id: string;
          p_is_confirmed: boolean;
          p_log_ids: string[];
        };
        Returns: undefined;
      };
      review_mbkm: {
        Args: {
          p_is_approved: boolean;
          p_mbkm_id: string;
          p_note: string;
          p_supervisor_id?: string;
        };
        Returns: undefined;
      };
      review_relief: {
        Args: {
          p_amount: number;
          p_is_approved: boolean;
          p_note: string;
          p_request_id: string;
        };
        Returns: undefined;
      };
      review_request: {
        Args: { p_is_approved: boolean; p_note: string; p_request_id: string };
        Returns: undefined;
      };
      review_scholarship: {
        Args: {
          p_application_id: string;
          p_is_approved: boolean;
          p_note: string;
        };
        Returns: undefined;
      };
      review_submission: {
        Args: {
          p_feedback: string;
          p_points?: Json;
          p_score: number;
          p_submission_id: string;
        };
        Returns: undefined;
      };
      review_thesis: {
        Args: {
          p_is_approved: boolean;
          p_note: string;
          p_supervisor_ids: string[];
          p_thesis_id: string;
        };
        Returns: undefined;
      };
      rubric_total: {
        Args: { p_assignment_id: string; p_points: Json };
        Returns: number;
      };
      save_assignment: {
        Args: {
          p_allow_late: boolean;
          p_assignment_id: string;
          p_class_id: string;
          p_due_at: string;
          p_group_max?: number;
          p_group_min?: number;
          p_group_mode?: string;
          p_groups_close_at?: string;
          p_instructions: string;
          p_remove_attachment: boolean;
          p_session_id: string;
          p_title: string;
          p_upload_id: string;
        };
        Returns: {
          assignment_id: string;
          unused_path: string;
        }[];
      };
      save_assistant_hours: {
        Args: {
          p_activity: string;
          p_application_id: string;
          p_entry_id: string;
          p_hours: number;
          p_worked_on: string;
        };
        Returns: undefined;
      };
      save_assistant_vacancy: {
        Args: {
          p_class_id: string;
          p_closes_at: string;
          p_description: string;
          p_location: string;
          p_places: number;
          p_shifts: string;
          p_unit: string;
          p_vacancy_id: string;
        };
        Returns: string;
      };
      save_campus_note: {
        Args: {
          p_body: string;
          p_kind: string;
          p_note_id: string;
          p_title: string;
        };
        Returns: string;
      };
      save_ceremony: {
        Args: {
          p_ceremony_id: string;
          p_ends_at: string;
          p_location: string;
          p_quota: number;
          p_registration_closes_at: string;
          p_starts_at: string;
        };
        Returns: string;
      };
      save_consultation_note: {
        Args: { p_note: string; p_slot_id: string };
        Returns: undefined;
      };
      save_course_plan: { Args: { p_items: Json }; Returns: undefined };
      save_event: {
        Args: {
          p_description: string;
          p_ends_at: string;
          p_event_id: string;
          p_kind: Database["public"]["Enums"]["event_kind"];
          p_location: string;
          p_quota: number;
          p_registration_closes_at: string;
          p_remove_poster: boolean;
          p_speaker: string;
          p_starts_at: string;
          p_title: string;
          p_upload_id: string;
        };
        Returns: string;
      };
      save_grades: {
        Args: { p_class_id: string; p_scores: Json };
        Returns: undefined;
      };
      save_graduation_period: {
        Args: { p_closes_at: string; p_opens_at: string };
        Returns: string;
      };
      save_group_task: {
        Args: {
          p_assignee_id: string;
          p_group_id: string;
          p_task_id: string;
          p_title: string;
        };
        Returns: undefined;
      };
      save_guidance: {
        Args: {
          p_log_id: string;
          p_met_on: string;
          p_notes: string;
          p_supervisor_id: string;
          p_thesis_id: string;
          p_upload_id: string;
        };
        Returns: string;
      };
      save_journal: {
        Args: { p_note: string; p_session_id: string; p_taught: string };
        Returns: undefined;
      };
      save_krs_draft: { Args: { p_class_ids: string[] }; Returns: string };
      save_logbook_entry: {
        Args: {
          p_activity: string;
          p_internship_id: string;
          p_log_id: string;
          p_worked_on: string;
        };
        Returns: undefined;
      };
      save_material: {
        Args: {
          p_is_published: boolean;
          p_material_id: string;
          p_session_id: string;
          p_title: string;
          p_upload_id: string;
          p_url: string;
        };
        Returns: string;
      };
      save_orientation_day: {
        Args: {
          p_bring: string;
          p_day_id: string;
          p_ends_at: string;
          p_location: string;
          p_starts_at: string;
          p_title: string;
          p_wear: string;
        };
        Returns: string;
      };
      save_orientation_group: {
        Args: { p_group_id: string; p_mentor_id: string };
        Returns: string;
      };
      save_person: {
        Args: {
          p_advisor_id?: string;
          p_entry_year?: number;
          p_faculty_id?: string;
          p_full_name: string;
          p_number: string;
          p_profile_id?: string;
          p_role: Database["public"]["Enums"]["user_role"];
          p_study_program_id?: string;
        };
        Returns: string;
      };
      save_push_subscription: {
        Args: {
          p_auth: string;
          p_endpoint: string;
          p_locale: string;
          p_p256dh: string;
          p_profile_id: string;
        };
        Returns: string;
      };
      save_rubric: {
        Args: { p_assignment_id: string; p_criteria: Json };
        Returns: undefined;
      };
      save_rubric_scores: {
        Args: { p_points: Json; p_review_ids: string[] };
        Returns: undefined;
      };
      save_scholarship: {
        Args: {
          p_closes_at: string;
          p_description: string;
          p_minimum_gpa: number;
          p_percent: number;
          p_quota: number;
          p_scholarship_id: string;
          p_title: string;
        };
        Returns: string;
      };
      save_syllabus: {
        Args: {
          p_class_id: string;
          p_description: string;
          p_is_published: boolean;
          p_outcomes: string[];
          p_readings: string[];
          p_sessions: Json;
        };
        Returns: undefined;
      };
      schedule_defense: {
        Args: {
          p_ends_at: string;
          p_examiner_ids: string[];
          p_meeting_url: string;
          p_room: string;
          p_starts_at: string;
          p_thesis_id: string;
        };
        Returns: string;
      };
      scholarship_places: {
        Args: Record<PropertyKey, never>;
        Returns: {
          scholarship_id: string;
          taken: number;
        }[];
      };
      scholarship_requests: {
        Args: Record<PropertyKey, never>;
        Returns: {
          application_id: string;
          decided_at: string;
          full_name: string;
          gpa: number;
          nim: string;
          note: string;
          reason: string;
          scholarship_id: string;
          sent_at: string;
          status: string;
          student_id: string;
        }[];
      };
      scholarship_taken: { Args: { p_scholarship_id: string }; Returns: number };
      search_app: {
        Args: { p_query: string };
        Returns: {
          academic_year: string;
          class_id: string;
          code: string;
          course: Json;
          id: string;
          kind: string;
          name: string;
          number: string;
          section: string;
          term: Database["public"]["Enums"]["semester_term"];
        }[];
      };
      seats_taken: {
        Args: { p_class_id: string; p_except_student_id?: string };
        Returns: number;
      };
      send_message: {
        Args: { p_body: string; p_person_id: string };
        Returns: undefined;
      };
      set_bill_discount: {
        Args: { p_amount: number; p_bill_id: string; p_description: string };
        Returns: undefined;
      };
      set_ceremony_presence: {
        Args: { p_is_present: boolean; p_registration_id: string };
        Returns: undefined;
      };
      set_class_weights: {
        Args: {
          p_assignment: number;
          p_class_id: string;
          p_uas: number;
          p_uts: number;
        };
        Returns: undefined;
      };
      set_clearance: {
        Args: {
          p_is_cleared: boolean;
          p_kind: string;
          p_note: string;
          p_student_id: string;
        };
        Returns: undefined;
      };
      set_event_presence: {
        Args: { p_is_present: boolean; p_registration_id: string };
        Returns: undefined;
      };
      set_group_task_done: {
        Args: { p_is_done: boolean; p_task_id: string };
        Returns: undefined;
      };
      set_orientation_presence: {
        Args: { p_day_id: string; p_is_present: boolean; p_student_id: string };
        Returns: undefined;
      };
      set_posting_stopped: {
        Args: { p_is_stopped: boolean };
        Returns: undefined;
      };
      set_student_status: {
        Args: {
          p_reason: string;
          p_status: Database["public"]["Enums"]["student_status"];
          p_student_id: string;
        };
        Returns: undefined;
      };
      simulate_payment: {
        Args: { p_profile_id: string; p_virtual_account_id: string };
        Returns: string;
      };
      sks_limit: {
        Args: { p_semester_id: string; p_student_id: string };
        Returns: number;
      };
      split_bill: {
        Args: { p_bill_id: string; p_parts: number };
        Returns: undefined;
      };
      standing_semester: {
        Args: Record<PropertyKey, never>;
        Returns: {
          academic_year: string;
          created_at: string;
          ends_on: string;
          id: string;
          is_active: boolean;
          is_demo: boolean;
          krs_closes_at: string;
          krs_opens_at: string;
          starts_on: string;
          term: Database["public"]["Enums"]["semester_term"];
        };
        SetofOptions: {
          from: "*";
          to: "semesters";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      start_live_class: {
        Args: { p_lecturer_profile_id: string; p_student_profile_id: string };
        Returns: string;
      };
      start_upload: {
        Args: { p_bucket: string; p_extension: string; p_target_id: string };
        Returns: {
          path: string;
          upload_id: string;
        }[];
      };
      status_history: {
        Args: { p_student_id: string };
        Returns: {
          academic_year: string;
          is_active: boolean;
          reason: string;
          semester_id: string;
          sks_taken: number;
          starts_on: string;
          status: Database["public"]["Enums"]["student_status"];
          term: Database["public"]["Enums"]["semester_term"];
        }[];
      };
      student_card: {
        Args: { p_student_id: string };
        Returns: {
          degree: string;
          entry_year: number;
          full_name: string;
          nim: string;
          program: Json;
          status: Database["public"]["Enums"]["student_status"];
        }[];
      };
      student_identity: {
        Args: { p_student_id: string };
        Returns: {
          advisor: string;
          degree: string;
          entry_year: number;
          faculty: Json;
          full_name: string;
          nim: string;
          program: Json;
        }[];
      };
      student_is_busy: {
        Args: { p_ends_at: string; p_starts_at: string; p_student_id: string };
        Returns: boolean;
      };
      student_record: {
        Args: { p_student_id: string };
        Returns: {
          academic_year: string;
          code: string;
          course_id: string;
          letter: string;
          name: Json;
          points: number;
          semester_id: string;
          sks: number;
          starts_on: string;
          term: Database["public"]["Enums"]["semester_term"];
        }[];
      };
      student_waitlist: {
        Args: { p_student_id: string };
        Returns: {
          class_id: string;
          place: number;
        }[];
      };
      studies_in: { Args: { p_study_program_id: string }; Returns: boolean };
      submit_activity: {
        Args: {
          p_held_on: string;
          p_kind: string;
          p_title: string;
          p_upload_id: string;
        };
        Returns: string;
      };
      submit_assignment: {
        Args: { p_assignment_id: string; p_upload_id: string };
        Returns: string;
      };
      submit_evaluation: {
        Args: {
          p_clarity: number;
          p_class_id: string;
          p_fairness: number;
          p_preparation: number;
          p_punctuality: number;
          p_support: number;
        };
        Returns: undefined;
      };
      submit_final_file: {
        Args: { p_thesis_id: string; p_upload_id: string };
        Returns: string;
      };
      submit_internship: {
        Args: {
          p_ends_on: string;
          p_enrollment_id: string;
          p_location: string;
          p_mentor_name: string;
          p_place: string;
          p_plan: string;
          p_starts_on: string;
        };
        Returns: string;
      };
      submit_internship_report: {
        Args: { p_internship_id: string; p_upload_id: string };
        Returns: string;
      };
      submit_krs: { Args: { p_krs_id: string }; Returns: undefined };
      submit_mbkm: {
        Args: {
          p_course_ids: string[];
          p_kind: string;
          p_location: string;
          p_place: string;
          p_plan: string;
        };
        Returns: string;
      };
      submit_thesis: {
        Args: {
          p_abstract: string;
          p_preferred_supervisor_id: string;
          p_title: string;
        };
        Returns: string;
      };
      submit_tracer: {
        Args: {
          p_occupation: string;
          p_preparation: number;
          p_relevance: number;
          p_waiting: string;
        };
        Returns: undefined;
      };
      supervises_internship: {
        Args: { p_internship_id: string };
        Returns: boolean;
      };
      supervises_thesis: { Args: { p_thesis_id: string }; Returns: boolean };
      take_push_messages: {
        Args: Record<PropertyKey, never>;
        Returns: {
          auth: string;
          endpoint: string;
          locale: string;
          message_key: string;
          notification_id: string;
          p256dh: string;
          params: Json;
          subscription_id: string;
        }[];
      };
      taught_assignments: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      taught_classes: { Args: Record<PropertyKey, never>; Returns: string[] };
      taught_sessions: { Args: Record<PropertyKey, never>; Returns: string[] };
      teaches: { Args: { p_class_id: string }; Returns: boolean };
      teaches_assignment: {
        Args: { p_assignment_id: string };
        Returns: boolean;
      };
      teaches_session: { Args: { p_session_id: string }; Returns: boolean };
      thesis_class: { Args: { p_thesis_id: string }; Returns: string };
      thesis_in_progress: {
        Args: { p_student_id: string };
        Returns: {
          academic_year: string;
          code: string;
          course_id: string;
          name: Json;
          semester_id: string;
          sks: number;
          starts_on: string;
          term: Database["public"]["Enums"]["semester_term"];
        }[];
      };
      thesis_is_registered: { Args: { p_thesis_id: string }; Returns: boolean };
      thesis_overview: {
        Args: { p_thesis_id?: string };
        Returns: {
          abstract: string;
          confirmed_meetings: number;
          defense: Json;
          has_final_file: boolean;
          id: string;
          is_coordinator: boolean;
          is_examiner: boolean;
          is_registered: boolean;
          is_supervisor: boolean;
          my_lecturer_id: string;
          nim: string;
          note: string;
          pending_meetings: number;
          preferred_supervisor: string;
          program: Json;
          semesters: number;
          seminar_passed_at: string;
          status: Database["public"]["Enums"]["thesis_status"];
          student_id: string;
          student_name: string;
          supervisors: Json;
          title: string;
          waiting_for_me: number;
        }[];
      };
      tracer_results: {
        Args: Record<PropertyKey, never>;
        Returns: {
          graduates: number;
          occupations: Json;
          preparation: number;
          relevance: number;
          responses: number;
          waits: Json;
        }[];
      };
      unlink_parent: { Args: { p_link_id: string }; Returns: undefined };
      update_class: {
        Args: {
          p_capacity: number;
          p_class_id: string;
          p_lecturer_id: string;
          p_section: string;
        };
        Returns: undefined;
      };
      use_upload: {
        Args: { p_bucket: string; p_target_id: string; p_upload_id: string };
        Returns: string;
      };
      vacancy_name: { Args: { p_vacancy_id: string }; Returns: Json };
      verify_assistant: {
        Args: { p_code: string };
        Returns: {
          academic_year: string;
          course: Json;
          degree: string;
          ended_on: string;
          full_name: string;
          hours: number;
          program: Json;
          section: string;
          term: Database["public"]["Enums"]["semester_term"];
          unit: string;
        }[];
      };
      verify_certificate: {
        Args: { p_code: string };
        Returns: {
          full_name: string;
          kind: Database["public"]["Enums"]["event_kind"];
          location: string;
          starts_at: string;
          title: string;
        }[];
      };
      verify_graduation: {
        Args: { p_code: string };
        Returns: {
          degree: string;
          full_name: string;
          graduated_at: string;
          predicate: string;
          program: Json;
        }[];
      };
      verify_letter: {
        Args: { p_code: string };
        Returns: {
          academic_year: string;
          full_name: string;
          issued_at: string;
          kind: string;
          program: Json;
          recipient: string;
          term: Database["public"]["Enums"]["semester_term"];
        }[];
      };
      verify_orientation: {
        Args: { p_code: string };
        Returns: {
          degree: string;
          entry_year: number;
          full_name: string;
          issued_at: string;
          program: Json;
        }[];
      };
      waitlist_totals: {
        Args: { p_semester_id: string };
        Returns: {
          class_id: string;
          waiting: number;
        }[];
      };
      was_assistant: {
        Args: { p_class_id: string; p_profile_id: string };
        Returns: boolean;
      };
      withdraw_activity: { Args: { p_claim_id: string }; Returns: string };
      withdraw_assistant_application: {
        Args: { p_application_id: string };
        Returns: undefined;
      };
      withdraw_graduation: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      withdraw_mbkm: { Args: { p_mbkm_id: string }; Returns: undefined };
      withdraw_relief: { Args: { p_request_id: string }; Returns: undefined };
      withdraw_request: { Args: { p_request_id: string }; Returns: undefined };
      withdraw_scholarship_application: {
        Args: { p_application_id: string };
        Returns: undefined;
      };
      write_audit: {
        Args: {
          p_action: string;
          p_after: Json;
          p_before: Json;
          p_entity: string;
          p_entity_id: string;
          p_is_demo: boolean;
          p_reason: string;
        };
        Returns: undefined;
      };
    };
    Enums: {
      announcement_scope: "class" | "program" | "all";
      attendance_method: "qr" | "manual" | "leave" | "closing";
      attendance_status: "present" | "late" | "excused" | "absent";
      bill_kind: "registration" | "sks";
      calendar_kind:
        "registration" | "krs" | "lectures" | "uts" | "uas" | "grades" | "thesis_defense" | "graduation" | "holiday";
      course_kind: "regular" | "thesis" | "internship" | "community";
      defense_result: "failed" | "passed" | "revisions";
      event_kind: "seminar" | "workshop" | "ukm";
      guidance_status: "pending" | "confirmed" | "returned";
      internship_status: "submitted" | "returned" | "active" | "report" | "finished";
      krs_status: "draft" | "submitted" | "approved" | "rejected";
      leave_status: "pending" | "approved" | "rejected";
      panel_role: "supervisor" | "examiner";
      semester_term: "ganjil" | "genap" | "antara";
      session_mode: "onsite" | "online";
      session_status: "scheduled" | "cancelled";
      session_type: "lecture" | "uts" | "uas";
      student_status: "active" | "on_leave" | "inactive" | "graduated" | "withdrawn";
      thesis_status: "submitted" | "returned" | "guidance" | "defense" | "revision" | "final" | "finished";
      user_role: "student" | "lecturer" | "parent" | "admin";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      announcement_scope: ["class", "program", "all"],
      attendance_method: ["qr", "manual", "leave", "closing"],
      attendance_status: ["present", "late", "excused", "absent"],
      bill_kind: ["registration", "sks"],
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
      course_kind: ["regular", "thesis", "internship", "community"],
      defense_result: ["failed", "passed", "revisions"],
      event_kind: ["seminar", "workshop", "ukm"],
      guidance_status: ["pending", "confirmed", "returned"],
      internship_status: ["submitted", "returned", "active", "report", "finished"],
      krs_status: ["draft", "submitted", "approved", "rejected"],
      leave_status: ["pending", "approved", "rejected"],
      panel_role: ["supervisor", "examiner"],
      semester_term: ["ganjil", "genap", "antara"],
      session_mode: ["onsite", "online"],
      session_status: ["scheduled", "cancelled"],
      session_type: ["lecture", "uts", "uas"],
      student_status: ["active", "on_leave", "inactive", "graduated", "withdrawn"],
      thesis_status: ["submitted", "returned", "guidance", "defense", "revision", "final", "finished"],
      user_role: ["student", "lecturer", "parent", "admin"],
    },
  },
} as const;
