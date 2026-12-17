import { applyArchitectView, showsCutoffLabel } from './claimCutoff';

// Same rules as the admin dashboard (ArchitectAccounts.fetchLedgerData), so
// both screens show the same payout for an architect:
//  - a ledger row counts only while its lead is still linked to this
//    architect in leads_master;
//  - a lead transferred to this architect counts for them, even when the
//    ledger row carries the old architect's name;
//  - rows with zero sheets (conversion markers) are ignored.
// The claim cutoff (01 Sep 2026, cutoff branches only) is applied last.

const CHUNK = 200;
const PAGE = 1000;

// Leads pinned to one architect until the database is cleaned up. Keep this the
// same as PRIMARY_ARCHITECT_BY_LEAD in the admin dashboard
// (architect-dashboard/src/components/pages/ArchitectAccounts.jsx).
// Such a lead carries two tags, e.g. "2504004363 | A, 2512000769 | B"; its sheets
// count only for the pinned account, and the other tag is ignored.
const PRIMARY_ARCHITECT_BY_LEAD = { LD2608000057: '2512000769' };

// A lead can carry more than one tag. Each tag starts with a digit run and "|".
const architectTagsOf = (linkedArchitect) => String(linkedArchitect || '')
  .split(/,\s*(?=\d+\s*\|)/)
  .map((tag) => tag.trim())
  .filter(Boolean);

// The account a lead counts for: the pinned account if the lead has one,
// otherwise the first tag (same as the admin dashboard).
const linkedAccountOf = (linkedArchitect, leadId) => {
  const pinned = PRIMARY_ARCHITECT_BY_LEAD[String(leadId || '').trim()];
  if (pinned && architectTagsOf(linkedArchitect).some((tag) => tag.split('|')[0].trim() === pinned)) {
    return pinned;
  }
  return String(linkedArchitect || '').split('|')[0].trim();
};

const chunked = (list, size) => {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

const rowKey = (row) => `${row.lead_id}|${row.claim_no}|${row.product_sku}`;

// `columns` is a comma list of ledger columns the screen needs. The columns
// this helper needs itself are added to it.
export const fetchArchitectLedger = async (supabase, accountNumber, columns) => {
  const account = String(accountNumber || '').trim();
  const wanted = new Set(
    String(columns).split(',').map((c) => c.trim()).filter(Boolean)
  );
  ['lead_id', 'claim_no', 'product_sku', 'total_eligible_sheets', 'architect_name', 'branch_name', 'claim_date',
    'status_date', 'payout_status']
    .forEach((c) => wanted.add(c));
  const select = Array.from(wanted).join(', ');

  // 1. Rows carrying this architect's name.
  const byName = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('commission_ledger')
      .select(select)
      .ilike('architect_name', `${account}%`)
      .range(from, from + PAGE - 1);
    if (error) throw error;
    byName.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }

  // 2. Leads linked to this architect right now (includes transfers in).
  const { data: linkedLeads, error: linkedError } = await supabase
    .from('leads_master')
    .select('lead_id, linked_architect')
    .ilike('linked_architect', `${account}%`);
  if (linkedError) throw linkedError;
  const myLeadIds = new Set((linkedLeads || []).map((l) => String(l.lead_id || '').trim()).filter(Boolean));
  // A lead pinned to this account counts even when this account is not its first tag.
  Object.entries(PRIMARY_ARCHITECT_BY_LEAD)
    .filter(([, pinned]) => pinned === account)
    .forEach(([leadId]) => myLeadIds.add(leadId));

  // 3. Ledger rows of those leads that do not carry this architect's name.
  const known = new Set(byName.map(rowKey));
  const missingLeadIds = [...myLeadIds].filter(
    (id) => !byName.some((r) => String(r.lead_id || '').trim() === id)
  );
  const transferredIn = [];
  for (const ids of chunked(missingLeadIds, CHUNK)) {
    const { data, error } = await supabase.from('commission_ledger').select(select).in('lead_id', ids);
    if (error) throw error;
    (data || []).forEach((row) => { if (!known.has(rowKey(row))) transferredIn.push(row); });
  }

  const allRows = [...byName, ...transferredIn];

  // 4. Current link of every lead seen, to drop unlinked and moved-away leads.
  const leadIds = [...new Set(allRows.map((r) => String(r.lead_id || '').trim()).filter(Boolean))];
  const linkedByLead = new Map();
  for (const ids of chunked(leadIds, CHUNK)) {
    const { data, error } = await supabase.from('leads_master').select('lead_id, linked_architect').in('lead_id', ids);
    if (error) throw error;
    (data || []).forEach((l) => {
      const key = String(l.lead_id || '').trim();
      const linked = linkedAccountOf(l.linked_architect, key);
      if (linked && !linkedByLead.has(key)) linkedByLead.set(key, linked);
    });
  }

  const kept = allRows.filter((row) => {
    if (Number(row.total_eligible_sheets || 0) <= 0) return false;
    const linked = linkedByLead.get(String(row.lead_id || '').trim());
    return Boolean(linked) && linked.startsWith(account);
  });

  return {
    // Every row of the architect, before any filter. Used for the display name.
    allRows: byName,
    // Rows the architect may see: lead still linked, cutoff applied.
    rows: applyArchitectView(kept, account),
    // Rows after the link check, before the cutoff. Used to decide labels.
    linkedRows: kept,
    // True when the screen should label totals as "since 01 Sep 2026".
    showsCutoff: showsCutoffLabel(kept, account),
  };
};
