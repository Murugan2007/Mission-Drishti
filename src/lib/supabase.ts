import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isBackendConfigured = Boolean(url && anonKey);

export const supabase = isBackendConfigured
  ? createClient(url, anonKey)
  : null;

export interface AuditEventRow {
  id: string;
  incident_id: string;
  actor: string;
  action: string;
  detail: string;
  created_at: string;
}

export interface PlanDecisionRow {
  id: string;
  incident_id: string;
  status: 'accepted' | 'overridden';
  commander: string;
  zone_assignments: { team_id: string; zone_id: string; eta_min: number }[];
  created_at: string;
}
