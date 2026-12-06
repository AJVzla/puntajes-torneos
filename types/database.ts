/**
 * Tipos de la base de datos.
 *
 * Escritos a mano a partir de supabase/migrations/20261205150000_esquema_inicial.sql
 * con la misma forma que genera `supabase gen types`. Después de aplicar las
 * migraciones en tu proyecto, regeneralos con `pnpm db:types` y este archivo
 * se reemplaza entero.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type TeamType = "club" | "national";
type TeamCategory = "senior" | "u23" | "u21" | "u20" | "u19" | "u17";
type TournamentScope = "domestic" | "continental" | "intercontinental" | "global";
type TournamentKind =
  | "liga"
  | "torneo_corto"
  | "copa"
  | "copa_liga"
  | "supercopa"
  | "final_campeones"
  | "triangular";
type TournamentStatus = "pending" | "scored" | "revealed";
type StreamPhase = "idle" | "presenting" | "revealing" | "revealed";

type ConfederationRow = { id: number; code: string; name: string };
type CountryRow = { id: number; code: string; name: string; confederation_id: number };
type TeamRow = {
  id: number;
  slug: string;
  name: string;
  short_name: string | null;
  type: TeamType;
  country_id: number;
  category: TeamCategory;
  crest_url: string | null;
  created_at: string;
  updated_at: string;
};
type TournamentRow = {
  id: number;
  slug: string;
  name: string;
  short_name: string | null;
  team_type: TeamType;
  scope: TournamentScope;
  organizer: string;
  country_id: number | null;
  category: TeamCategory;
  kind: TournamentKind;
  frequency: string | null;
  first_year: number | null;
  last_year: number | null;
  active: boolean;
  logo_url: string | null;
  description: string | null;
  queue_order: number | null;
  status: TournamentStatus;
  revealed_at: string | null;
  revealed_in_session_id: number | null;
  created_at: string;
  updated_at: string;
};
type TournamentScoreRow = {
  tournament_id: number;
  points: number;
  updated_at: string;
  updated_by: string | null;
};
type EditionRow = {
  id: number;
  tournament_id: number;
  season_label: string;
  year_end: number;
  champion_team_id: number | null;
  runner_up_team_id: number | null;
  shared: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
};
type PlayerRow = {
  id: number;
  slug: string;
  name: string;
  search: string;
  wikipedia: string | null;
  country_id: number | null;
  birth_date: string | null;
  created_at: string;
  updated_at: string;
};
type EditionPlayerRow = {
  edition_id: number;
  player_id: number;
  source: string;
  created_at: string;
};
type StreamSessionRow = {
  id: number;
  title: string;
  platform_note: string | null;
  started_at: string;
  ended_at: string | null;
};
type StreamStateRow = {
  id: number;
  session_id: number | null;
  current_tournament_id: number | null;
  phase: StreamPhase;
  revealed_points: number | null;
  updated_at: string;
};
type ScoreEventRow = {
  id: number;
  tournament_id: number;
  session_id: number | null;
  old_points: number | null;
  new_points: number | null;
  changed_by: string | null;
  created_at: string;
};

/** Columnas con default o generadas pasan a ser opcionales al insertar. */
type Insert<Row, Optional extends keyof Row, Omitted extends keyof Row = never> = Omit<
  Row,
  Optional | Omitted
> &
  Partial<Pick<Row, Optional>>;

type Table<Row, I, Relationships = []> = {
  Row: Row;
  Insert: I;
  Update: Partial<I>;
  Relationships: Relationships;
};

export type Database = {
  public: {
    Tables: {
      confederation: Table<ConfederationRow, Insert<ConfederationRow, never, "id">>;
      country: Table<CountryRow, Insert<CountryRow, never, "id">>;
      team: Table<
        TeamRow,
        Insert<TeamRow, "short_name" | "category" | "crest_url" | "created_at" | "updated_at", "id">
      >;
      tournament: Table<
        TournamentRow,
        Insert<
          TournamentRow,
          | "short_name"
          | "country_id"
          | "category"
          | "frequency"
          | "first_year"
          | "last_year"
          | "active"
          | "logo_url"
          | "description"
          | "queue_order"
          | "status"
          | "revealed_at"
          | "revealed_in_session_id"
          | "created_at"
          | "updated_at",
          "id"
        >
      >;
      tournament_score: Table<
        TournamentScoreRow,
        Insert<TournamentScoreRow, "updated_at" | "updated_by">
      >;
      edition: Table<
        EditionRow,
        Insert<
          EditionRow,
          "champion_team_id" | "runner_up_team_id" | "shared" | "notes" | "created_at" | "updated_at",
          "id"
        >
      >;
      player: Table<
        PlayerRow,
        Insert<PlayerRow, "search" | "wikipedia" | "country_id" | "birth_date" | "created_at" | "updated_at", "id">
      >;
      edition_player: Table<EditionPlayerRow, Insert<EditionPlayerRow, "created_at">>;
      stream_session: Table<
        StreamSessionRow,
        Insert<StreamSessionRow, "platform_note" | "started_at" | "ended_at", "id">
      >;
      stream_state: Table<
        StreamStateRow,
        Insert<
          StreamStateRow,
          "id" | "session_id" | "current_tournament_id" | "phase" | "revealed_points" | "updated_at"
        >
      >;
      score_event: Table<
        ScoreEventRow,
        Insert<ScoreEventRow, "session_id" | "old_points" | "new_points" | "changed_by" | "created_at", "id">
      >;
    };
    Views: {
      tournament_public: {
        Row: Omit<TournamentRow, "created_at" | "updated_at"> & { points: number | null };
        Relationships: [];
      };
      team_summary: {
        Row: { team_id: number; titles: number; scored_titles: number; points: number };
        Relationships: [];
      };
      player_summary: {
        Row: {
          player_id: number;
          slug: string;
          name: string;
          search: string;
          country_code: string | null;
          titles: number;
          scored_titles: number;
          points: number;
        };
        Relationships: [];
      };
      ranking_entries: {
        Row: {
          edition_id: number;
          season_label: string;
          year_end: number;
          shared: boolean;
          tournament_id: number;
          tournament_slug: string;
          tournament_name: string;
          scope: TournamentScope;
          kind: TournamentKind;
          tournament_category: TeamCategory;
          team_id: number;
          team_slug: string;
          team_name: string;
          team_type: TeamType;
          team_category: TeamCategory;
          country_id: number;
          points: number;
        };
        Relationships: [];
      };
    };
    Functions: {
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      reveal_tournament: { Args: { p_tournament_id: number }; Returns: undefined };
      undo_reveal: { Args: { p_tournament_id: number }; Returns: undefined };
    };
    Enums: {
      team_type: TeamType;
      team_category: TeamCategory;
      tournament_scope: TournamentScope;
      tournament_kind: TournamentKind;
      tournament_status: TournamentStatus;
      stream_phase: StreamPhase;
    };
    CompositeTypes: Record<string, never>;
  };
};

type PublicSchema = Database["public"];

export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Update"];
export type Views<T extends keyof PublicSchema["Views"]> = PublicSchema["Views"][T]["Row"];
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T];
