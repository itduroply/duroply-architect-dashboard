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
