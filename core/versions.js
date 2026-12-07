// VCF version helpers — pure, shared by the form schema (reference.js), the sizing
// engine (sizing.js), the site (index.html) and the MCP server.
//
// Version checks used to be exact string matches (`f.vcfVersion === '9.1.1.0'`),
// so every new maintenance release (9.1.2.0, …) silently fell back to 9.1.0
// behaviour. Compare numerically instead.

// Sizing workbook families, oldest first. Each one has its own LT_TABLES entry in
// core/data.js ('9.1.2' reuses the 9.1.1 lookup tables, only the VCF services
// runtime worker-node formula / Day-0 values and the vSAN redundancy factor changed).
export const SIZING_WORKBOOK_VERSIONS = ['9.1.0', '9.1.1', '9.1.2']

// Compares two dotted version strings numerically ('9.1.10' > '9.1.2').
// Missing segments count as 0, so '9.1' === '9.1.0.0'. Non-numeric input → 0.
export function compareVersions(a, b) {
  const pa = String(a || '').split('.').map(n => parseInt(n, 10) || 0)
  const pb = String(b || '').split('.').map(n => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d) return d < 0 ? -1 : 1
  }
  return 0
}

export function versionAtLeast(v, min) {
  return !!v && compareVersions(v, min) >= 0
}

// True for VCF 9.1.1.0 and every later release (9.1.2.0, …) — the fields and
// sheets introduced/dropped by the 9.1.1 workbook still apply to later ones.
export function isGe911(v) {
  return versionAtLeast(v, '9.1.1')
}

// form.vcfVersion ('9.1.2.0') or a family key ('9.1.2') → sizing workbook family.
// Anything newer than the last known family uses the last one; anything older
// than 9.1.1 (or empty) uses 9.1.0.
export function sizingWorkbookFamily(v) {
  if (!v) return '9.1.0'
  let fam = '9.1.0'
  for (const f of SIZING_WORKBOOK_VERSIONS) if (compareVersions(v, f) >= 0) fam = f
  return fam
}
