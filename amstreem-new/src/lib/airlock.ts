import { supabase } from './supabase';

export type AirlockRisk = 'low' | 'medium' | 'high';
export type AirlockProposalStatus = 'pending' | 'approved' | 'rejected';
export type AirlockProposal = {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  diff: Record<string, unknown>;
  risk: AirlockRisk;
  status: AirlockProposalStatus;
  created_at: string;
  decided_at: string | null;
};
export type AirlockLedgerEntry = {
  id: string;
  proposal_id: string | null;
  result: Record<string, unknown>;
  undo_payload: Record<string, unknown>;
  actor: string;
  created_at: string;
};
export type AirlockProposalInput = {
  userId: string;
  kind: string;
  table: string;
  entityId: string;
  before: unknown;
  after: unknown;
  diff: Record<string, unknown>;
  risk: AirlockRisk;
  payloadExtras?: Record<string, unknown>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export function isAirlockProposal(value: unknown): value is AirlockProposal {
  if (!isRecord(value)) return false;
  return typeof value.id === 'string' &&
    typeof value.kind === 'string' &&
    isRecord(value.payload) &&
    isRecord(value.diff) &&
    (value.risk === 'low' || value.risk === 'medium' || value.risk === 'high') &&
    (value.status === 'pending' || value.status === 'approved' || value.status === 'rejected') &&
    typeof value.created_at === 'string' &&
    (value.decided_at === null || typeof value.decided_at === 'string');
}

export function isAirlockLedgerEntry(value: unknown): value is AirlockLedgerEntry {
  if (!isRecord(value)) return false;
  return typeof value.id === 'string' &&
    (value.proposal_id === null || typeof value.proposal_id === 'string') &&
    isRecord(value.result) &&
    isRecord(value.undo_payload) &&
    typeof value.actor === 'string' &&
    typeof value.created_at === 'string';
}

export async function createAirlockProposal(input: AirlockProposalInput): Promise<AirlockProposal> {
  if (!supabase) throw new Error('Your secure account connection is unavailable.');
  const { data, error } = await supabase.schema('public').from('proposals').insert({
    user_id: input.userId,
    kind: input.kind,
    payload: {
      table: input.table,
      entity_id: input.entityId,
      before: input.before,
      after: input.after,
      ...(input.payloadExtras ?? {}),
    },
    diff: input.diff,
    risk: input.risk,
    status: 'pending',
  }).select('id,kind,payload,diff,risk,status,created_at,decided_at').single();
  if (error) throw new Error(error.message);
  if (!isAirlockProposal(data)) throw new Error('The proposal response was incomplete or invalid.');
  return data;
}

async function runLedgerRpc(name: 'apply_airlock_proposal' | 'reject_airlock_proposal' | 'undo_airlock_entry', id: string): Promise<AirlockLedgerEntry> {
  if (!supabase) throw new Error('Your secure account connection is unavailable.');
  const args = name === 'undo_airlock_entry' ? { p_ledger_id: id } : { p_proposal_id: id };
  const { data, error } = await supabase.schema('public').rpc(name, args);
  if (error) throw new Error(error.message);
  const entry = Array.isArray(data) ? data[0] : data;
  if (!isAirlockLedgerEntry(entry)) throw new Error('The Ledger response was incomplete or invalid.');
  return entry;
}

export const applyAirlockProposal = (proposalId: string) =>
  runLedgerRpc('apply_airlock_proposal', proposalId);
export const rejectAirlockProposal = (proposalId: string) =>
  runLedgerRpc('reject_airlock_proposal', proposalId);
export const undoAirlockEntry = (ledgerId: string) =>
  runLedgerRpc('undo_airlock_entry', ledgerId);
