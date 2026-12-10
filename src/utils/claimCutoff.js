// Architects of these branches see only product lines approved on or after
// the cutoff date. Other branches show all claims, as before.
// Same rule as the admin Architect Accounts page
// (architect-dashboard/src/components/pages/ArchitectAccounts.jsx).
export const CLAIM_CUTOFF_DATE = '2026-09-01';
export const CLAIM_CUTOFF_LABEL = '01 Sep 2026';

const normalizeBranch = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Compared after removing spaces and symbols, so "Tamil Nadu" and
// "Tamilnadu" both match. Keep this list the same as the admin dashboard
// (architect-dashboard/src/utils/claimCutoff.js).
const CUTOFF_BRANCHES = new Set(
  ['Tamilnadu', 'North Karnataka', 'Central UP', 'East UP', 'Telangana', 'Punjab'].map(normalizeBranch)
);

export const isCutoffBranch = (branchName) => CUTOFF_BRANCHES.has(normalizeBranch(branchName));

// A product line on a lead: one line per SKU per lead, except converted
// Nature's Signature rows, which get one line per claim.
export const lineKeyOf = (row) => {
  const lead = String(row?.lead_id || '').trim();
  const sku = row?.product_sku || 'UNKNOWN';
  const converted = row?.payout_status === 'Converted Nature Signature Target' ||
    (/NATURESIGNATURE/i.test(sku) && !/NATURES[\s_]+SIGNATURE/i.test(sku));
  return converted ? `${lead}|${sku}|${row?.claim_no || ''}` : `${lead}|${sku}`;
};

// Keep only the rows the architect may see. A cutoff-branch line counts only
// if its latest Last Approved Date (status_date) is on or after the cutoff.
// Once it counts, all of its claims count, including older ones. A line with
// no status date is hidden, because it cannot be shown to be after the cutoff.
export const applyClaimCutoff = (rows) => {
  const list = rows || [];
  const latest = {};
  list.forEach((row) => {
    if (!isCutoffBranch(row?.branch_name)) return;
    const key = lineKeyOf(row);
    const date = String(row?.status_date || '').slice(0, 10);
    if (!latest[key] || date > latest[key]) latest[key] = date;
  });
  return list.filter((row) => !isCutoffBranch(row?.branch_name)
    || (latest[lineKeyOf(row)] || '') >= CLAIM_CUTOFF_DATE);
};

// True when any row belongs to a cutoff branch, so screens can show the
// "since 01 Sep 2026" label.
export const hasCutoffBranch = (rows) => (rows || []).some((row) => isCutoffBranch(row?.branch_name));

// Architects who always see their actual data, with no cutoff.
// Vinod Sharma and Shubham Gupta (Central U.P.).
// Keep this list the same as the admin dashboard.
export const CUTOFF_EXEMPT_ACCOUNTS = ['2512002042', '2601000583'];
export const isCutoffExempt = (accountNumber) =>
  CUTOFF_EXEMPT_ACCOUNTS.includes(String(accountNumber || '').trim());

// True when the screen should show the "since 01 Sep 2026" label.
export const showsCutoffLabel = (rows, accountNumber) =>
  !isCutoffExempt(accountNumber) && hasCutoffBranch(rows);

// What the architect sees. An architect with claims in any cutoff branch sees
// only those branches' claims, from the cutoff date. This matches the admin
// dashboard with that branch selected and the date range starting at the
// cutoff. Claims in other branches are not shown to such an architect.
// An architect with no cutoff-branch claim sees all claims, as before.
export const applyArchitectView = (rows, accountNumber) => {
  const list = rows || [];
  if (isCutoffExempt(accountNumber) || !hasCutoffBranch(list)) return list;
  return applyClaimCutoff(list.filter((row) => isCutoffBranch(row?.branch_name)));
};
