export type Trip = {
  id: string;
  share_code: string;
  title: string;
  destination: string;
  maps_url: string | null;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  created_at: string;
};

export type Participant = {
  id: string;
  trip_id: string;
  name: string;
  allocation_note: string | null;
  created_at: string;
};

export type ItineraryCategory =
  | "activity"
  | "food"
  | "stay"
  | "transport"
  | "chill";

export type ItineraryStatus = "confirmed" | "optional" | "backup";

export type Itinerary = {
  id: string;
  trip_id: string;
  day_number: number;
  time: string | null; // HH:MM
  title: string;
  category: ItineraryCategory;
  status: ItineraryStatus;
  estimated_cost: number | null;
  maps_url: string | null;
  notes: string | null;
  is_completed: boolean;
  created_at: string;
};

export type Expense = {
  id: string;
  trip_id: string;
  title: string;
  amount: number;
  paid_by: string; // participant.id
  split_among: string[]; // participant.id[]
  receipt_url: string | null;
  is_settlement: boolean;
  created_at: string;
};

export type ChecklistItem = {
  id: string;
  trip_id: string;
  item_name: string;
  assigned_to: string | null; // participant.id | null
  is_checked: boolean;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      trips: {
        Row: Trip;
        Insert: {
          id?: string;
          share_code: string;
          title: string;
          destination: string;
          maps_url?: string | null;
          start_date: string;
          end_date: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          share_code?: string;
          title?: string;
          destination?: string;
          maps_url?: string | null;
          start_date?: string;
          end_date?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      participants: {
        Row: Participant;
        Insert: {
          id?: string;
          trip_id: string;
          name: string;
          allocation_note?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          trip_id?: string;
          name?: string;
          allocation_note?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "participants_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      itineraries: {
        Row: Itinerary;
        Insert: {
          id?: string;
          trip_id: string;
          day_number: number;
          time?: string | null;
          title: string;
          category?: ItineraryCategory;
          status?: ItineraryStatus;
          estimated_cost?: number | null;
          maps_url?: string | null;
          notes?: string | null;
          is_completed?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          trip_id?: string;
          day_number?: number;
          time?: string | null;
          title?: string;
          category?: ItineraryCategory;
          status?: ItineraryStatus;
          estimated_cost?: number | null;
          maps_url?: string | null;
          notes?: string | null;
          is_completed?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "itineraries_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      expenses: {
        Row: Expense;
        Insert: {
          id?: string;
          trip_id: string;
          title: string;
          amount: number;
          paid_by: string;
          split_among: string[];
          receipt_url?: string | null;
          is_settlement?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          trip_id?: string;
          title?: string;
          amount?: number;
          paid_by?: string;
          split_among?: string[];
          receipt_url?: string | null;
          is_settlement?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "expenses_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_paid_by_fkey";
            columns: ["paid_by"];
            isOneToOne: false;
            referencedRelation: "participants";
            referencedColumns: ["id"];
          },
        ];
      };
      checklists: {
        Row: ChecklistItem;
        Insert: {
          id?: string;
          trip_id: string;
          item_name: string;
          assigned_to?: string | null;
          is_checked?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          trip_id?: string;
          item_name?: string;
          assigned_to?: string | null;
          is_checked?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "checklists_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checklists_assigned_to_fkey";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "participants";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
