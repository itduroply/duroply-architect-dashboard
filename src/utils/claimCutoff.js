// Architects of these branches see only claims made on or after the cutoff
// date. Other branches show all claims, as before.
export const CLAIM_CUTOFF_DATE = '2026-09-01';
export const CLAIM_CUTOFF_LABEL = '01 Sep 2026';

const normalizeBranch = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Compared after removing spaces and symbols, so "Tamil Nadu" and
// "Tamilnadu" both match.
const CUTOFF_BRANCHES = new Set(
  ['Tamilnadu', 'North Karnataka', 'Central UP', 'East UP', 'Telangana'].map(normalizeBranch)
);

export const isCutoffBranch = (branchName) => CUTOFF_BRANCHES.has(normalizeBranch(branchName));

// True when the ledger row must be hidden from the architect.
// A cutoff-branch row with a missing or invalid claim date is hidden too,
// because it cannot be shown to be on or after the cutoff.
export const isBeforeCutoff = (row) => {
  if (!isCutoffBranch(row?.branch_name)) return false;
  const claimDate = String(row?.claim_date || '').slice(0, 10);
  return !claimDate || claimDate < CLAIM_CUTOFF_DATE;
};

// Keep only the rows the architect may see.
export const applyClaimCutoff = (rows) => (rows || []).filter((row) => !isBeforeCutoff(row));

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
