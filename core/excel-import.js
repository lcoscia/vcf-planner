// Excel workbook import — maps cells from the official Broadcom "VCF Planning &
// Preparation Workbook" onto our `form` state keys (as declared in ALL_PAGES,
// core/reference.js). Pure ES module, no DOM/Alpine/XLSX coupling — the caller is
// expected to parse the .xlsx file (e.g. with the SheetJS `xlsx` package) and pass in
// a plain `workbook` object shaped like `{ SheetNames: string[], Sheets: { [name]:
// WorkSheet } }`, where a WorkSheet is indexable by cell address
// (`worksheet['D12'] === { v: <value>, t: <type>, f?: <formula string> }`).
//
// ────────────────────────────────────────────────────────────────────────────
// CALIBRATION STATUS (2026-09-03): the workbook's row layout is NOT stable across
// releases — VMware inserts rows mid-sheet as fields are added (confirmed by diffing
// a real 9.1.0 export against a real 9.1.1 export: the same field can land dozens of
// rows apart, and the drift isn't a constant offset). So `IMPORT_MAPS` below is keyed
// by workbook version family ('9.1.0' | '9.1.1' | '9.1.2'), each with its own `cell:`
// addresses, independently verified label-by-label against:
//   - 9.1.0: a real "vcf-9.1-planning-and-preparation-workbook-25june2026.xlsx" export
//   - 9.1.1: a real "vcf-9.1.1-planning-and-preparation-workbook.xlsx" export (v1.9.1.101)
//   - 9.1.2: a real "vcf-9.1.1-9.1.2-planning-and-preparation-workbook.xlsx" export
//     (v1.9.1.200, 24-Nov-2026 — one workbook for VCF 9.1.1.0 and 9.1.2.0)
// 'Configure Management Domain' has an identical row layout in 9.1.0 and 9.1.1 (one
// shared entry list); v1.9.1.200 inserted a "Deploy HCX" row at row 16, shifting every
// field of that sheet down by one row (CONFIGURE_MANAGEMENT_DOMAIN_ENTRIES_912). Anything not listed here is
// deliberately NOT mapped rather than guessed — see the "NOT MAPPED" notes below each
// sheet. applyExcelWorkbook() picks the map version via resolveMapVersion(), which
// reads the release number out of the 'Version History' sheet (see below).
//
// Long-term robustness note: the workbook exposes hundreds of Excel Named Ranges
// (e.g. `input_mgmt_vc_fqdn`) that VMware's own `VCF.JSONGenerator` PowerShell module
// reads instead of fixed A1 coordinates — named ranges survive row/column insertions
// across workbook revisions, fixed cell addresses do not. Migrating IMPORT_MAPS to
// reference names is the recommended next step (tracked separately); until then,
// re-run the calibration below (per version family) against any new workbook
// revision before trusting it.
// ────────────────────────────────────────────────────────────────────────────

// Shared by the 9.1.0 and 9.1.1 maps — 'Configure Management Domain' has an identical
// row layout in both exports (the 9.1.2 map shifts it, see below).
const CONFIGURE_MANAGEMENT_DOMAIN_ENTRIES = [
  // SFTP Backup Configuration
  { key: 'sftpHost', cell: 'D22', type: 'text' },
  { key: 'sftpPort', cell: 'D23', type: 'number' },
  { key: 'sftpPath', cell: 'D27', type: 'text' },

  // Certificate Authority
  { key: 'caFqdn', cell: 'D34', type: 'text' },
  { key: 'caAdminUser', cell: 'D35', type: 'text' },
  { key: 'caTemplate', cell: 'D46', type: 'text' },
  { key: 'caOrg', cell: 'D60', type: 'text' },      // workbook label: "Organization"
  { key: 'caOrgUnit', cell: 'D61', type: 'text' },  // workbook label: "Organizational Unit"
  { key: 'caCountry', cell: 'D62', type: 'text' },
  { key: 'caState', cell: 'D63', type: 'text' },
  { key: 'caLocality', cell: 'D64', type: 'text' },
  { key: 'certKeySize', cell: 'D66', type: 'select' },

  // NOT MAPPED — the previous draft guessed coordinates for sftpBackupInclude,
  // caType, the NSX Network Connectivity block (nsxConnectivity,
  // nsxRoutingProtocol, nsxT0Name, nsxT0Asn, nsxUpstreamAsn, nsxUpstreamIp1/2,
  // nsxExtIpBlock) and the vSphere Supervisor block (supervisorInclude,
  // supervisorCluster, supervisorStoragePolicy, supervisorContentLib,
  // supervisorCidr, supervisorEgressCidr, supervisorName, supervisorServiceCidr).
  // Those guesses were confirmed WRONG: rows 12-17 of this sheet are a
  // "Select Option / Feature / Final Result" summary table (computed toggle
  // results, not free-form inputs), and writing its "Final Result" column into
  // e.g. supervisorCidr produced garbage ("Microsoft", a certsrv URL fragment).
  // Deliberately left unmapped until the real input cells for these sections are
  // located and verified the same way as the fields above — do not re-add
  // guessed coordinates here.
]

// Workbook v1.9.1.200 (9.1.1 + 9.1.2): a "Deploy HCX" row was inserted at row 16 of
// 'Configure Management Domain', so every entry above moves down exactly one row —
// verified label-by-label against the real export (e.g. D47 "Template Name", D23 "Host
// FQDN or IP"). Without this shift a v1.9.1.200 import read the CA password (D46) into
// caTemplate. Cell addresses rather than the workbook's defined names on purpose:
// v1.9.1.200 swaps input_ca_organization (D62) / input_ca_organization_unit (D61)
// relative to the row labels, so the names can't be trusted blindly either.
const shiftRow = (cell, by) => cell.replace(/\d+$/, n => String(Number(n) + by))
const CONFIGURE_MANAGEMENT_DOMAIN_ENTRIES_912 =
  CONFIGURE_MANAGEMENT_DOMAIN_ENTRIES.map(e => ({ ...e, cell: shiftRow(e.cell, 1) }))

// 'VCF & VVF Planning'!J16 (named range vcf_version_chosen) = the workbook's selected VCF
// version ('9.1.0.0' / '9.1.1.0' / '9.1.2.0'), at the same address in all three exports.
// type 'vcfVersion': applied only when it looks like a release number (the workbook's
// own placeholder is "No Version Selected").
const VCF_AND_VVF_PLANNING_ENTRIES = [
  { key: 'vcfVersion', cell: 'J16', type: 'vcfVersion' },
]

// IMPORT_MAPS: workbook version family -> { sheet name -> list of entries }.
// Two entry shapes:
//   { key, cell, type }                      — one workbook cell -> one form.* key.
//   { gatewayKey, cidrKey, cell, type:'gatewayCidr' } — the workbook stores a single
//     "gateway IP (CIDR notation)" cell (e.g. "10.11.11.1/24"); the form instead has
//     two separate keys (`${prefix}Gateway` = the gateway IP itself, `${prefix}Cidr`
//     = the network address in CIDR notation, e.g. "10.11.11.0/24") — see
//     splitGatewayCidr() below for how the network address is derived.
export const IMPORT_MAPS = {
  '9.1.0': {
    'Deploy Management Domain': [
    // DNS / NTP
    { key: 'dnsServer1', cell: 'L72', type: 'ip' },
    { key: 'dnsServer2', cell: 'L73', type: 'ip' },
    { key: 'ntpServer1', cell: 'L75', type: 'text' },
    { key: 'ntpServer2', cell: 'L76', type: 'text' },

    // Networks — Management / vMotion / vSAN / Overlay (VLAN IDs; gateway+CIDR are
    // a single combined workbook cell, see the gatewayCidr entries below)
    { key: 'esxMgmtVlan', cell: 'L102', type: 'number' },
    { gatewayKey: 'esxMgmtGateway', cidrKey: 'esxMgmtCidr', cell: 'L104', type: 'gatewayCidr' },
    { key: 'vmMgmtVlan', cell: 'L107', type: 'number' },
    { gatewayKey: 'vmMgmtGateway', cidrKey: 'vmMgmtCidr', cell: 'L109', type: 'gatewayCidr' },
    { key: 'vmotionVlan', cell: 'L125', type: 'number' },
    { key: 'vsan1Vlan', cell: 'L133', type: 'number' },
    { key: 'overlayVlan', cell: 'L147', type: 'number' },

    // vCenter Server
    { key: 'vcMgmtFqdn', cell: 'L181', type: 'text' },
    { key: 'vcDatacenter', cell: 'L182', type: 'text' },
    { key: 'vcCluster', cell: 'L183', type: 'text' },
    { key: 'vcSsoDomain', cell: 'L184', type: 'text' },
    { key: 'vcDatastore', cell: 'L190', type: 'text' },
    { key: 'vcMgmtSize', cell: 'L327', type: 'select' },

    // Distributed Switch Profile
    { key: 'dvsName', cell: 'L206', type: 'text' },
    { key: 'dvsMtu', cell: 'L207', type: 'number' },

    // NSX Manager Cluster
    { key: 'nsxVipFqdn', cell: 'L278', type: 'text' },
    { key: 'nsxMgr1Fqdn', cell: 'L279', type: 'text' },
    { key: 'nsxMgr2Fqdn', cell: 'L280', type: 'text' },
    { key: 'nsxMgr3Fqdn', cell: 'L281', type: 'text' },
    { key: 'nsxMgrSize', cell: 'L330', type: 'select' },

    // SDDC Manager
    { key: 'sddcLocation', cell: 'L291', type: 'select' },
    { key: 'vcfSddcFqdn', cell: 'L292', type: 'text' },

    // Reference IP Address block (a separate section ~100 rows below the FQDN
    // fields above — confirmed by row order matching the sample IPs, not adjacency)
    { key: 'vcfSddcIp', cell: 'L387', type: 'ip' },
    { key: 'vcMgmtIp', cell: 'L388', type: 'ip' },
    { key: 'nsxVipIp', cell: 'L390', type: 'ip' },
    { key: 'nsxMgr1Ip', cell: 'L391', type: 'ip' },
    { key: 'nsxMgr2Ip', cell: 'L392', type: 'ip' },
    { key: 'nsxMgr3Ip', cell: 'L393', type: 'ip' },

    // NOT MAPPED (no direct workbook equivalent found as of v1.9.1.005 — do not
    // guess a coordinate for these, leave them for manual entry after import):
    //   domainName, subDomainName — no distinct "DNS Domain Name" input cell found;
    //     the closest candidate (row 68, "Management domain name") is a short SDDC
    //     code like "sfo-m01", not the domain name the form expects.
    //   sddcHostname — only the SDDC Manager FQDN (L292) exists; no separate
    //     short-hostname input cell.
    //   evcMode — no EVC field found on this sheet for the management domain (an
    //     EVC selector exists only for workload domains, sheet 'Dumping Ground').
    //
    // TODO: dynamic per-host arrays (makeHostFields: m01Host1Fqdn..m01Host16Ip) are
    // not mapped in this first pass — the workbook lays these out as a repeating
    // table rather than fixed labelled cells, so they need a row-scanning strategy
    // (iterate down a column until an empty row is hit) instead of a static
    // { key, cell } entry per host. Same applies to NSX Edge nodes / uplink NIC
    // lists (makeUplinkFields) and per-portgroup blocks (makePortGroupFields) —
    // left out here on purpose, revisit once the row-scan helper exists.
    ],

    'Configure Management Domain': CONFIGURE_MANAGEMENT_DOMAIN_ENTRIES,
    'VCF & VVF Planning': VCF_AND_VVF_PLANNING_ENTRIES,
  },

  // 9.1.1 (v1.9.1.101, "Initial Release") re-flowed 'Deploy Management Domain':
  // new IPv6 gateway rows, per-host FQDN rows, a new "VCF Automation" section, and
  // NFS / VCF Management Network blocks were inserted at various points, shifting
  // every field below by a different amount — verified label-by-label against a
  // real export, same method as the 9.1.0 map above.
  '9.1.1': {
    'Deploy Management Domain': [
      // DNS / NTP
      { key: 'dnsServer1', cell: 'L73', type: 'ip' },
      { key: 'dnsServer2', cell: 'L74', type: 'ip' },
      { key: 'ntpServer1', cell: 'L76', type: 'text' },
      { key: 'ntpServer2', cell: 'L77', type: 'text' },

      // Networks — Management / vMotion / vSAN / Overlay (VLAN IDs; gateway+CIDR are
      // a single combined workbook cell, see the gatewayCidr entries below)
      { key: 'esxMgmtVlan', cell: 'L107', type: 'number' },
      { gatewayKey: 'esxMgmtGateway', cidrKey: 'esxMgmtCidr', cell: 'L109', type: 'gatewayCidr' },
      { key: 'vmMgmtVlan', cell: 'L112', type: 'number' },
      { gatewayKey: 'vmMgmtGateway', cidrKey: 'vmMgmtCidr', cell: 'L114', type: 'gatewayCidr' },
      { key: 'vmotionVlan', cell: 'L130', type: 'number' },
      { key: 'vsan1Vlan', cell: 'L138', type: 'number' },
      { key: 'overlayVlan', cell: 'L152', type: 'number' },

      // vCenter Server
      { key: 'vcMgmtFqdn', cell: 'L196', type: 'text' },
      { key: 'vcDatacenter', cell: 'L197', type: 'text' },
      { key: 'vcCluster', cell: 'L198', type: 'text' },
      { key: 'vcSsoDomain', cell: 'L199', type: 'text' },
      { key: 'vcDatastore', cell: 'L207', type: 'text' },
      { key: 'vcMgmtSize', cell: 'L325', type: 'select' },

      // Distributed Switch Profile
      { key: 'dvsName', cell: 'L223', type: 'text' },
      { key: 'dvsMtu', cell: 'L224', type: 'number' },

      // NSX Manager Cluster
      { key: 'nsxVipFqdn', cell: 'L295', type: 'text' },
      { key: 'nsxMgr1Fqdn', cell: 'L296', type: 'text' },
      { key: 'nsxMgr2Fqdn', cell: 'L297', type: 'text' },
      { key: 'nsxMgr3Fqdn', cell: 'L298', type: 'text' },
      { key: 'nsxMgrSize', cell: 'L328', type: 'select' },

      // SDDC Manager
      { key: 'sddcLocation', cell: 'L311', type: 'select' },
      { key: 'vcfSddcFqdn', cell: 'L312', type: 'text' },

      // Reference IP Address block
      { key: 'vcfSddcIp', cell: 'L385', type: 'ip' },
      { key: 'vcMgmtIp', cell: 'L386', type: 'ip' },
      { key: 'nsxVipIp', cell: 'L388', type: 'ip' },
      { key: 'nsxMgr1Ip', cell: 'L389', type: 'ip' },
      { key: 'nsxMgr2Ip', cell: 'L390', type: 'ip' },
      { key: 'nsxMgr3Ip', cell: 'L391', type: 'ip' },

      // NOT MAPPED — same reasoning as the 9.1.0 map: no corresponding form field
      // exists yet for domainName/subDomainName, sddcHostname, evcMode. 9.1.1 also
      // adds a handful of genuinely new sections (VCF Automation FQDN/passwords,
      // IPv6 gateway/range fields, per-host FQDN rows, NFS Network, VCF Management
      // Network) that have no form field counterpart at all — left unmapped, same
      // as the pre-existing per-host/uplink/portgroup TODO below.
      //
      // TODO: dynamic per-host arrays (makeHostFields: m01Host1Fqdn..m01Host16Ip) are
      // not mapped in this first pass — the workbook lays these out as a repeating
      // table rather than fixed labelled cells, so they need a row-scanning strategy
      // (iterate down a column until an empty row is hit) instead of a static
      // { key, cell } entry per host. Same applies to NSX Edge nodes / uplink NIC
      // lists (makeUplinkFields) and per-portgroup blocks (makePortGroupFields) —
      // left out here on purpose, revisit once the row-scan helper exists.
    ],

    'Configure Management Domain': CONFIGURE_MANAGEMENT_DOMAIN_ENTRIES,
    'VCF & VVF Planning': VCF_AND_VVF_PLANNING_ENTRIES,
  },
}

// 9.1.2 (v1.9.1.200, covers VCF 9.1.1.0 and 9.1.2.0): 'Deploy Management Domain' keeps
// the exact 9.1.1 row layout (every mapped cell re-verified label + sample value);
// 'Configure Management Domain' is shifted by the new "Deploy HCX" row (see above).
IMPORT_MAPS['9.1.2'] = {
  'Deploy Management Domain': IMPORT_MAPS['9.1.1']['Deploy Management Domain'],
  'Configure Management Domain': CONFIGURE_MANAGEMENT_DOMAIN_ENTRIES_912,
  'VCF & VVF Planning': VCF_AND_VVF_PLANNING_ENTRIES,
}

// getMappedSheetNames() — small helper for UI/debug surfaces (e.g. "this importer
// currently understands N of the workbook's 27 sheets"). Sheet names are the same
// across every version family, so any one map is representative.
export function getMappedSheetNames() {
  return Object.keys(IMPORT_MAPS['9.1.0'])
}

// Normalizes a raw cell value into the string the form expects. Trims and collapses
// internal whitespace runs — Excel cells routinely carry trailing spaces / line
// wraps that would otherwise silently break FQDN/IP validation downstream.
function normalizeValue(raw) {
  return String(raw).trim().replace(/\s+/g, ' ')
}

function ipToInt(ip) {
  const parts = ip.split('.').map(n => parseInt(n, 10))
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0
}

function intToIp(int) {
  return [(int >>> 24) & 255, (int >>> 16) & 255, (int >>> 8) & 255, int & 255].join('.')
}

// splitGatewayCidr("10.11.11.1/24") -> { gateway: "10.11.11.1", cidr: "10.11.11.0/24" }
// The workbook stores the gateway's own IP + prefix length in one cell; the form
// wants the gateway IP and the network address (host bits zeroed) as two fields.
// Returns null if the value doesn't match "<ip>/<prefix>".
function splitGatewayCidr(raw) {
  const m = /^(\d{1,3}(?:\.\d{1,3}){3})\s*\/\s*(\d{1,2})$/.exec(raw)
  if (!m) return null
  const [, ip, prefixStr] = m
  const prefix = parseInt(prefixStr, 10)
  if (prefix < 0 || prefix > 32 || ip.split('.').some(o => Number(o) > 255)) return null
  const mask = prefix === 0 ? 0 : (0xFFFFFFFF << (32 - prefix)) >>> 0
  const network = intToIp(ipToInt(ip) & mask)
  return { gateway: ip, cidr: `${network}/${prefix}` }
}

// detectWorkbookVersion(workbook) — the "Version History" sheet lists revisions
// newest-first immediately below a "Version" / "Date" header row (verified against
// v1.9.1.004 and v1.9.1.005: a new row is inserted right after the header on every
// release, pushing older rows down). Scanning for the header instead of a fixed row
// number survives that insertion. Returns null if the sheet/header/pattern isn't
// found rather than guessing.
function detectWorkbookVersion(workbook) {
  const sheetNames = (workbook && workbook.SheetNames) || []
  if (!sheetNames.includes('Version History')) return null
  const ws = workbook.Sheets['Version History']
  if (!ws) return null

  const ref = ws['!ref']
  const maxRow = ref ? parseInt(ref.split(':')[1].replace(/[A-Z]/g, ''), 10) : 50
  for (let row = 1; row <= Math.min(maxRow, 50); row++) {
    const label = ws[`B${row}`]
    if (label && String(label.v).trim() === 'Version') {
      const versionCell = ws[`B${row + 1}`]
      const dateCell = ws[`C${row + 1}`]
      const version = versionCell ? String(versionCell.v).trim() : ''
      if (/^v\d+(\.\d+)*$/.test(version)) {
        return dateCell ? `${version} (${String(dateCell.v).trim()})` : version
      }
      return null
    }
  }
  return null
}

// resolveMapVersion(detectedVersion) — classifies a detectWorkbookVersion() string
// (e.g. "v1.9.1.101 (August-28-2026)") into the IMPORT_MAPS key whose row layout it
// matches. Broadcom's numbering keeps 9.1.0 releases in the v1.9.1.0xx range, started
// 9.1.1 at v1.9.1.101 and the combined 9.1.1/9.1.2 workbook at v1.9.1.200 — so the
// trailing numeric segment reliably tells the families apart without hardcoding exact
// version strings (a future v1.9.1.102 / v1.9.1.201 etc. still resolves correctly). Returns null if it can't parse a version at all
// (missing/unrecognized Version History sheet) — callers should fall back to a
// default map version in that case, not guess.
function resolveMapVersion(detectedVersion) {
  if (!detectedVersion) return null
  const m = /^v(\d+(?:\.\d+)*)/.exec(detectedVersion)
  if (!m) return null
  const segments = m[1].split('.').map(n => parseInt(n, 10))
  const last = segments[segments.length - 1]
  if (Number.isNaN(last)) return null
  return last >= 200 ? '9.1.2' : last >= 100 ? '9.1.1' : '9.1.0'
}

// applyExcelWorkbook(workbook, form)
// workbook: SheetJS-shaped { SheetNames: string[], Sheets: { [name]: WorkSheet } }.
// form: plain reactive object, MUTATED in place — a matched, non-empty cell wins,
// but only ever a real value overwrites an existing form field (never blanks it out).
export { resolveMapVersion, detectWorkbookVersion }

export function applyExcelWorkbook(workbook, form) {
  const detectedVersion = detectWorkbookVersion(workbook)
  // Default to '9.1.0' (the longest-calibrated map) when the version can't be
  // determined — preserves pre-existing behavior for older/unversioned files.
  const mapVersion = resolveMapVersion(detectedVersion) || '9.1.0'

  const report = {
    detectedVersion,
    mapVersion,
    applied: [],
    skipped: [],
    ambiguous: [],
  }

  const sheetNames = (workbook && workbook.SheetNames) || []
  const sheets = (workbook && workbook.Sheets) || {}

  for (const [sheetName, entries] of Object.entries(IMPORT_MAPS[mapVersion])) {
    const sheetPresent = sheetNames.includes(sheetName)
    const worksheet = sheetPresent ? sheets[sheetName] : undefined

    for (const entry of entries) {
      const { cell } = entry

      if (!sheetPresent) {
        const keys = entry.type === 'gatewayCidr' ? [entry.gatewayKey, entry.cidrKey] : [entry.key]
        for (const key of keys) report.skipped.push({ key, sheet: sheetName, cell, reason: 'sheet not found in workbook' })
        continue
      }

      // Known pitfall: a cell can carry a cached formula result (`.v`) alongside its
      // formula source (`.f`, e.g. "=CONCATENATE(...)"). We deliberately only ever
      // read `.v` — the value Excel computed and cached at save time — because `.f`
      // is an uninterpreted formula string, not a value, and this module has no
      // spreadsheet formula engine to evaluate it.
      const cellObj = worksheet ? worksheet[cell] : undefined
      const rawValue = cellObj ? cellObj.v : undefined

      if (entry.type === 'gatewayCidr') {
        const { gatewayKey, cidrKey } = entry
        if (rawValue === undefined || rawValue === null || rawValue === '') {
          report.skipped.push({ key: gatewayKey, sheet: sheetName, cell, reason: 'empty cell' })
          report.skipped.push({ key: cidrKey, sheet: sheetName, cell, reason: 'empty cell' })
          continue
        }
        const split = splitGatewayCidr(normalizeValue(rawValue))
        if (!split) {
          report.ambiguous.push({
            key: `${gatewayKey}/${cidrKey}`, sheet: sheetName, cell, rawValue,
            reason: 'expected "<ip>/<prefix>" (e.g. 10.11.11.1/24), could not parse',
          })
          continue
        }
        form[gatewayKey] = split.gateway
        form[cidrKey] = split.cidr
        report.applied.push({ key: gatewayKey, sheet: sheetName, cell, value: split.gateway })
        report.applied.push({ key: cidrKey, sheet: sheetName, cell, value: split.cidr })
        continue
      }

      const { key, type } = entry

      if (type === 'vcfVersion') {
        const v = rawValue === undefined || rawValue === null ? '' : normalizeValue(rawValue)
        if (!/^\d+\.\d+\.\d+\.\d+$/.test(v)) {
          report.skipped.push({ key, sheet: sheetName, cell, reason: v ? `not a VCF version ("${v}")` : 'empty cell' })
          continue
        }
        form[key] = v
        report.applied.push({ key, sheet: sheetName, cell, value: v })
        continue
      }

      if (rawValue === undefined || rawValue === null || rawValue === '') {
        report.skipped.push({ key, sheet: sheetName, cell, reason: 'empty cell' })
        continue
      }

      const value = normalizeValue(rawValue)
      if (value === '') {
        report.skipped.push({ key, sheet: sheetName, cell, reason: 'empty cell' })
        continue
      }

      if (type === 'select' || type === 'toggle') {
        // First-pass behaviour: apply the raw (trimmed) value as-is. We don't have
        // access to the field's option list here (it lives in ALL_PAGES, coupled to
        // the full form state via optionsFn for some fields) — strict validation
        // against the known options is deferred to a later iteration once the UI
        // import-report surface exists to show these as warnings rather than
        // silently rejecting them. For now we still record it in `applied`, but flag
        // it in `ambiguous` too so the caller can cross-check.
        form[key] = value
        report.applied.push({ key, sheet: sheetName, cell, value })
        report.ambiguous.push({
          key, sheet: sheetName, cell, rawValue: value,
          reason: 'select/toggle value applied without validation against known options (deferred to a later iteration)',
        })
        continue
      }

      // 'text' | 'ip' | 'cidr' | 'number' — plain string cast, already trimmed above.
      form[key] = value
      report.applied.push({ key, sheet: sheetName, cell, value })
    }
  }

  return report
}
