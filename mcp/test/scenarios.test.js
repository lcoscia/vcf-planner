// Regression oracle for the extracted core: replays the Excel-verified
// scenarios from tools/sizing_scenarios.md and asserts computeSizing() matches.
// Run: node --test  (from the mcp/ dir, or `node --test mcp/test/scenarios.test.js`)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  computeSizing, calcRawCPU, calcRawRAM, calcRawDisk,
  calcHosts, calcTotalDisk, calcDiskPerHost, vcfmsAggregate, vsanRedundancyFactor,
} from '../../core/sizing.js'

// Baseline sizing state mirroring the index.html defaults; each scenario overrides.
function baseSizing() {
  return {
    hostCores: 36, hostRAM: 512, cpuOverSub: '1',
    storageType: 'vSAN-ESA', growthPct: 10, opsReservePct: 30,
    clusterModel: 'High Availability (Three-Node)',
    instanceProfileSize: 'Medium', vcfInstanceModel: 'First Instance',
    logReplicaCount: 1, wldCount: 0,
    components: {
      sddc_manager: false, vcenter: false, nsx_manager: false, nsx_edge: false,
      vcf_operations: false, vcf_logs: false, avi_lb: false, vcfa: false, ssp: false,
      vcf_svc_runtime: false, cloud_proxy: false, license_server: false,
      vcf_ops_networks: false, vcf_ops_networks_collector: false, realtime_metrics: false,
      identity_broker: false, software_depot: false, vrms: false, srm: false,
      hvm: false, cloud_ransomware: false, hcx_connector: false,
    },
    compSizes: {
      vcenter: 'Medium', vcenterStorage: 'Large', wldVcSize: 'Small',
      wldNsxModel: 'Dedicated - HA Cluster', wldNsxSize: 'Large',
      nsx_manager: 'Medium', nsx_manager_model: 'Mandatory - HA Cluster',
      nsx_edge: 'NSX Edge Medium', vcf_operations: 'Small', vcf_logs: 'Small',
      avi_lb: 'Small', vcfa: 'Small', cloud_proxy: 'Medium', ssp: 'Excluded',
      identity_broker: 'Small', vcf_ops_networks: 'Small', vcf_ops_networks_collector: 'Small',
      vrms: 'Light', srm: 'Light',
    },
  }
}

function assertScenario(s, expected) {
  assert.equal(calcRawCPU(s), expected.rawCPU, 'rawCPU')
  assert.equal(calcRawRAM(s), expected.rawRAM, 'rawRAM')
  assert.equal(calcRawDisk(s), expected.rawDisk, 'rawDisk')
  assert.equal(calcHosts(s), expected.hosts, 'hosts')
  assert.equal(calcTotalDisk(s), expected.totalDisk, 'totalDisk')
  assert.equal(calcDiskPerHost(s), expected.diskPerHost, 'diskPerHost')
  // computeSizing() must agree with the individual calculators
  const c = computeSizing(s)
  assert.equal(c.hostCount, expected.hosts, 'computeSizing.hostCount')
  assert.equal(c.totalDisk, expected.totalDisk, 'computeSizing.totalDisk')
  assert.equal(c.diskPerHost, expected.diskPerHost, 'computeSizing.diskPerHost')
}

test('Scenario 1 — Management Domain HA vSAN-ESA standard (Excel default)', () => {
  const s = baseSizing()
  Object.assign(s, { hostCores: 128, hostRAM: 1024, storageType: 'vSAN-ESA', instanceProfileSize: 'Medium' })
  Object.assign(s.components, { sddc_manager: true, vcenter: true, nsx_manager: true, vcf_svc_runtime: true })
  // = the 25-Jun-2026 workbook's own default state, read from its cached results:
  // Management Domain Sizing K33/L33/M33 (114 vCPU / 292 GB / 7647 GB), R8 = 4,
  // R20 = 17031, R21 = 5677. rawDisk was 7072 before v1.1.4 (58f28e5) recalibrated
  // vcenter_disk_tiers.Medium.Large 1658 → 2233 (workbook G40).
  assertScenario(s, { rawCPU: 114, rawRAM: 292, rawDisk: 7647, hosts: 4, totalDisk: 17031, diskPerHost: 5677 })
})

test('Scenario 2 — Simple deployment (1-node, minimal, vSAN-OSA)', () => {
  const s = baseSizing()
  Object.assign(s, {
    hostCores: 36, hostRAM: 512, storageType: 'vSAN-OSA',
    clusterModel: 'Simple', instanceProfileSize: 'Small',
  })
  Object.assign(s.components, { sddc_manager: true, vcenter: true, nsx_manager: true, vcf_svc_runtime: true })
  Object.assign(s.compSizes, { vcenter: 'Small', vcenterStorage: 'Default', nsx_manager: 'Small', nsx_manager_model: 'Mandatory - Single Node' })
  // vCenter Small / Default disk 694 → 734 since v1.1.4 (58f28e5, Static Reference Tables,
  // checked by tools/check_lt_constants.py): rawDisk 4908 → 4948, chain re-derived in tools/sizing_scenarios.md.
  assertScenario(s, { rawCPU: 52, rawRAM: 135, rawDisk: 4948, hosts: 3, totalDisk: 14538, diskPerHost: 7269 })
})

test('Scenario 3 — Fleet/VCFMS + additional components (HA vSAN-ESA Large)', () => {
  const s = baseSizing()
  Object.assign(s, { hostCores: 128, hostRAM: 1024, storageType: 'vSAN-ESA', instanceProfileSize: 'Large', logReplicaCount: 3 })
  Object.assign(s.components, {
    sddc_manager: true, vcenter: true, nsx_manager: true, vcf_operations: true,
    vcf_logs: true, ssp: true, cloud_proxy: true, vcf_svc_runtime: true,
  })
  // SSP has a single 'Include' tier since v1.1.4 (58f28e5: 8 nodes / 96 vCPU / 350 GB / 3867 GB —
  // the old 'Medium' tier no longer exists and silently counted 0), License Hub disk 710 → 725,
  // vCenter Medium/Large disk 1658 → 2233.
  Object.assign(s.compSizes, { vcf_operations: 'Medium', vcf_logs: 'Medium', ssp: 'Include', cloud_proxy: 'Medium' })
  assertScenario(s, { rawCPU: 344, rawRAM: 956, rawDisk: 15304, hosts: 4, totalDisk: 34878, diskPerHost: 11626 })
})

test('Scenario 4 — Workload Domain vCenter + NSX Manager (default Dedicated - HA Cluster), independent of the Management Domain NSX toggle', () => {
  const s = baseSizing()
  Object.assign(s, { hostCores: 128, hostRAM: 1024, storageType: 'vSAN-ESA', instanceProfileSize: 'Medium', wldCount: 2 })
  // Management Domain's own NSX Manager toggle is OFF — the WLD NSX contribution must not depend on it.
  Object.assign(s.components, { sddc_manager: true, vcenter: true, nsx_manager: false, vcf_svc_runtime: true })
  Object.assign(s.compSizes, { wldVcSize: 'Medium' })
  assertScenario(s, { rawCPU: 184, rawRAM: 568, rawDisk: 10413, hosts: 4, totalDisk: 23556, diskPerHost: 7852 })

  const [vcRow, nsxRow] = computeSizing(s).breakdown.filter(r => r.name.includes('Workload Domain'))
  assert.equal(vcRow.excluded, false, 'WLD vCenter row is not excluded when wldCount > 0')
  assert.deepEqual({ vcpu: vcRow.vcpu, ram: vcRow.ram, disk: vcRow.disk }, { vcpu: 16, ram: 60, disk: 1866 })
  assert.equal(nsxRow.excluded, false, 'WLD NSX Manager row is not excluded for Dedicated models')
  assert.deepEqual({ vcpu: nsxRow.vcpu, ram: nsxRow.ram, disk: nsxRow.disk }, { vcpu: 72, ram: 288, disk: 1800 })
})

test('Scenario 5 — Workload Domain "Shared" NSX model contributes zero NSX cost', () => {
  const s = baseSizing()
  Object.assign(s, { hostCores: 128, hostRAM: 1024, storageType: 'vSAN-ESA', instanceProfileSize: 'Medium', wldCount: 2 })
  Object.assign(s.components, { sddc_manager: true, vcenter: true, nsx_manager: true, vcf_svc_runtime: true })
  Object.assign(s.compSizes, { wldVcSize: 'Medium', wldNsxModel: 'Shared (use Management NSX)' })
  assertScenario(s, { rawCPU: 130, rawRAM: 352, rawDisk: 9513, hosts: 4, totalDisk: 21162, diskPerHost: 7054 })

  const [vcRow, nsxRow] = computeSizing(s).breakdown.filter(r => r.name.includes('Workload Domain'))
  assert.equal(vcRow.excluded, false, 'WLD vCenter still counts when NSX is Shared')
  assert.equal(nsxRow.excluded, true, 'WLD NSX Manager row is excluded when Shared')
  assert.deepEqual({ vcpu: nsxRow.vcpu, ram: nsxRow.ram, disk: nsxRow.disk }, { vcpu: 0, ram: 0, disk: 0 })
})

test('Scenario 6 — Workload Domain "Dedicated - Single Node" NSX model uses 1 node, not 3', () => {
  const s = baseSizing()
  Object.assign(s, { hostCores: 128, hostRAM: 1024, storageType: 'vSAN-ESA', instanceProfileSize: 'Medium', wldCount: 2 })
  Object.assign(s.components, { sddc_manager: true, vcenter: true, nsx_manager: false, vcf_svc_runtime: true })
  Object.assign(s.compSizes, { wldVcSize: 'Medium', wldNsxModel: 'Dedicated - Single Node', wldNsxSize: 'Medium' })
  assertScenario(s, { rawCPU: 124, rawRAM: 328, rawDisk: 9213, hosts: 4, totalDisk: 20467, diskPerHost: 6823 })

  const [, nsxRow] = computeSizing(s).breakdown.filter(r => r.name.includes('Workload Domain'))
  assert.equal(nsxRow.name, 'Workload Domain NSX Manager ×2 (Dedicated - Single Node, Medium)')
  assert.deepEqual({ vcpu: nsxRow.vcpu, ram: nsxRow.ram, disk: nsxRow.disk }, { vcpu: 12, ram: 48, disk: 600 })
})

test('Scenario 7 — wldCount 0 excludes both Workload Domain breakdown rows', () => {
  const s0 = baseSizing()
  Object.assign(s0.components, { sddc_manager: true })
  const rows = computeSizing(s0).breakdown.filter(r => r.name.includes('Workload Domain'))
  assert.equal(rows.length, 2, 'both WLD vCenter and WLD NSX Manager rows are present (just excluded)')
  assert.ok(rows.every(r => r.excluded), 'both Workload Domain rows are excluded when wldCount is 0')
})

test('Scenario 8 — 9.1.1 VCF Services Runtime uses the new capacity-driven worker-node formula', () => {
  // The only 9.1.1 combo with real ground truth: verified directly against
  // 'Management Domain Sizing'!J22:M23 in a real vcf-9.1.1-planning-and-preparation-workbook.xlsx
  // export (First Instance / High Availability / Medium, Log Management and
  // Real-time Metrics both Excluded) — control 3×{4,10,100} + worker 2×{12,24},
  // disk 300+3300. 9.1.0's formula would give 3 worker nodes / 72 vCPU / 144 GB
  // RAM for the same inputs (see vcfmsAggregate910) — 9.1.1 genuinely differs, not
  // a bug. Other (Instance Model × Availability × Size) combos are formula-derived
  // from the same live Excel formula but not independently re-verified — see
  // core/data.js's VCFMS_911 comment.
  const s = baseSizing()
  Object.assign(s, { workbookVersion: '9.1.1', instanceProfileSize: 'Medium', vcfInstanceModel: 'First Instance', clusterModel: 'High Availability (Three-Node)' })
  Object.assign(s.components, { vcf_svc_runtime: true, vcf_logs: false, realtime_metrics: false })
  assert.deepEqual(
    vcfmsAggregate(s),
    { vcpu: 36, ram: 78, disk: 3600, ctrlNodes: 3, workerNodes: 2 },
  )
})

test('Scenario 9 — 9.1.2 workbook default state (ground truth = cached values of workbook v1.9.1.200)', () => {
  // Same inputs as Scenario 1, sized with the 9.1.2 workbook family. Cached results of
  // vcf-9.1.1-9.1.2-planning-and-preparation-workbook.xlsx (v1.9.1.200, 24-Nov-2026) in its
  // default state: 'Management Domain Sizing' K32/L32/M32 = 78 vCPU / 220 GB / 7647 GB,
  // R8 = 4, R18 = 11801 (×1.5, 4 hosts), R20 = 16877, R21 = 5626; J22:M23 = control
  // 3 × {4, 10, 100} + worker 3 × {12, 24} (Static Reference Tables J394 = 3), disk 300 + 3300.
  const s = baseSizing()
  Object.assign(s, { workbookVersion: '9.1.2', hostCores: 128, hostRAM: 1024, storageType: 'vSAN-ESA', instanceProfileSize: 'Medium' })
  Object.assign(s.components, { sddc_manager: true, vcenter: true, nsx_manager: true, vcf_svc_runtime: true })
  assertScenario(s, { rawCPU: 78, rawRAM: 220, rawDisk: 7647, hosts: 4, totalDisk: 16877, diskPerHost: 5626 })
  assert.deepEqual(vcfmsAggregate(s), { vcpu: 48, ram: 102, disk: 3600, ctrlNodes: 3, workerNodes: 3 })
  // A full release string ('9.1.2.0', as stored in form.vcfVersion) resolves to the same family.
  assert.deepEqual(vcfmsAggregate({ ...s, workbookVersion: '9.1.2.0' }), vcfmsAggregate(s))
})

test('Scenario 10 — 9.1.2 vSAN redundancy factor follows the host count (R18)', () => {
  // Formula-derived from 'Management Domain Sizing'!R18 of workbook v1.9.1.200:
  // ESA 3-5 hosts 1.5, 6 hosts 1.25, >= 7 hosts 1.5; OSA 3-4 hosts 2, >= 5 hosts 1.33.
  const mk = (hostCores, storageType, workbookVersion = '9.1.2') => {
    const s = baseSizing()
    Object.assign(s, { workbookVersion, hostCores, hostRAM: 1024, storageType, instanceProfileSize: 'Medium' })
    Object.assign(s.components, { sddc_manager: true, vcenter: true, nsx_manager: true, vcf_svc_runtime: true })
    return s
  }
  // R17 = 7647 + 220 = 7867 in all cases below
  let s = mk(13, 'vSAN-ESA') // ROUNDUP(78/13) = 6 hosts
  assert.equal(calcHosts(s), 6)
  assert.equal(vsanRedundancyFactor(s), 1.25)
  assert.equal(calcTotalDisk(s), 14064) // 7867×1.25 → 9834 → ×1.3 12785 → ×1.1 14064
  s = mk(12, 'vSAN-ESA') // 7 hosts → RAID-6
  assert.equal(calcHosts(s), 7)
  assert.equal(vsanRedundancyFactor(s), 1.5)
  assert.equal(calcTotalDisk(s), 16877)
  s = mk(16, 'vSAN-OSA') // 5 hosts → RAID-5
  assert.equal(calcHosts(s), 5)
  assert.equal(vsanRedundancyFactor(s), 1.33)
  assert.equal(calcTotalDisk(s), 14965) // 7867×1.33 → 10464 → 13604 → 14965
  // 9.1.0 / 9.1.1 keep the fixed factors (1.5 ESA / 2.0 otherwise) whatever the host count
  assert.equal(vsanRedundancyFactor(mk(13, 'vSAN-ESA', '9.1.1')), 1.5)
  assert.equal(vsanRedundancyFactor(mk(16, 'vSAN-OSA', '9.1.0')), 2)
})

test('Scenario 11 — 9.1.2 VCF Services Runtime worker-node formula (formula-derived combos)', () => {
  // Transcribed from 'Static Reference Tables'!D388:D398, F393:G393, J394 of workbook
  // v1.9.1.200 and cross-checked against an independent Python re-implementation that
  // reads the lookup tables and per-node formulas straight from the workbook (640 combos).
  const mk = (o, comps = {}, sizes = {}) => {
    const s = baseSizing()
    Object.assign(s, { workbookVersion: '9.1.2', ...o })
    Object.assign(s.components, { vcf_svc_runtime: true, ...comps })
    Object.assign(s.compSizes, sizes)
    return s
  }
  // First Instance / HA / Medium + Log Management Medium × 3 replicas: worker size 24/48,
  // RAM 28.14 + 96 → 125 / 40 → 4, CPU 18.8 + 48 → 67 / 20 → 4, minimum 5 (J394)
  assert.deepEqual(vcfmsAggregate(mk({ logReplicaCount: 3 }, { vcf_logs: true }, { vcf_logs: 'Medium' })),
    { vcpu: 132, ram: 270, disk: 3600, ctrlNodes: 3, workerNodes: 5 })
  // First Instance / Simple / Small + Log Management Small × 1: worker 16/32, minimum 4 (Simple)
  assert.deepEqual(vcfmsAggregate(mk({ clusterModel: 'Simple', instanceProfileSize: 'Small', logReplicaCount: 1 }, { vcf_logs: true }, { vcf_logs: 'Small' })),
    { vcpu: 68, ram: 138, disk: 3000, ctrlNodes: 1, workerNodes: 4 })
  // First Instance / HA / Large, no options: MAX(D388, D389) + 1
  assert.deepEqual(vcfmsAggregate(mk({ instanceProfileSize: 'Large' })),
    { vcpu: 88, ram: 170, disk: 4302, ctrlNodes: 3, workerNodes: 4 })
  // Additional Instance / HA / Medium + Real-time Metrics: fixed 5 workers
  assert.deepEqual(vcfmsAggregate(mk({ vcfInstanceModel: 'Additional Instance' }, { realtime_metrics: true })),
    { vcpu: 72, ram: 150, disk: 1502, ctrlNodes: 3, workerNodes: 5 })
})

test('Scenario 12 — 9.1.1 First Instance Day-0 includes Identity Broker + Software Depot (C398/D398)', () => {
  // v1.5.0 fix: the 9.1.1 engine left Identity Broker / Software Depot out of the First
  // Instance Day-0 baseline, while the workbook sums all 7 services (its cached default
  // D390 = 32 / D391 = 22 only add up with them). First Instance / HA / Small, no options:
  // RAM (5+2+3.5+1.5+2.6+2+3.5)×1.2 → 25 / 16 → 2 + 1 = 3 workers (was 2).
  const s = baseSizing()
  Object.assign(s, { workbookVersion: '9.1.1', instanceProfileSize: 'Small' })
  Object.assign(s.components, { vcf_svc_runtime: true })
  assert.deepEqual(vcfmsAggregate(s), { vcpu: 42, ram: 78, disk: 3100, ctrlNodes: 3, workerNodes: 3 })
})
