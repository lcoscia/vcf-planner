# Management Domain Sizing — verification scenarios

These three scenarios exercise the disk-sizing chain (`calcRawCPU/RAM/Disk`,
`calcHosts`, `calcTotalDisk`, `calcDiskPerHost`, `vcfmsAggregate`) in
`index.html` and were verified against the Excel workbook
`vcf-9.1-planning-and-preparation-workbook-25june2026.xlsx` (v1.9.1.005; re-baselined in v1.2.1 —
the expected values had gone stale when v1.1.4 / commit 58f28e5 aligned the lookup tables on
workbook v1.9.1.004: vCenter disk tiers, SSP single "Include" tier, License Hub 725 GB)
(`Management Domain Sizing` rows R8/R15-R21 and `Static Reference Tables`
Lookup Tables).

Replay them in the browser (Management Domain Sizing page) by setting the
listed Sizing inputs and component selections, then compare the displayed
"Required Hosts", "Total Storage Required" and "Disk per host" values
against the expected results below.

To re-derive these numbers programmatically, see
`python3 tools/check_lt_constants.py` (which parses the same `const LT` used
here) — the formula chain itself (R15-R21) is implemented in
`calcTotalDisk()`/`calcDiskPerHost()`/`calcHosts()` in `index.html`.

---

## Scenario 1 — Management Domain HA vSAN-ESA standard (Excel default)

This matches the Excel workbook's own default state for the Management
Domain Sizing tab.

**Sizing inputs:**
- `hostCores`: 128, `hostRAM`: 1024, `cpuOverSub`: 1
- `storageType`: `vSAN-ESA`
- `opsReservePct`: 30, `growthPct`: 10
- `clusterModel`: `High Availability (Three-Node)`
- `instanceProfileSize`: `Medium`
- `vcfInstanceModel`: `First Instance`
- `wldCount`: 0

**Components enabled:**
- SDDC Manager
- vCenter Server — Medium, storage tier Large (vcenter_disk_tiers.Medium.Large = 2233, workbook G40)
- NSX Manager — Medium, model "Mandatory - HA Cluster" (×3)
- VCF Services Runtime (Control + Worker) — via `vcfInstanceModel`/`instanceProfileSize`/`clusterModel` above

All other components excluded.

**Expected results (= Excel R8/R15-R21):**
| Metric | Value |
|---|---|
| `calcRawCPU()` (K33 vCPU total)  | 114 |
| `calcRawRAM()` (R16 / L33 RAM total) | 292 |
| `calcRawDisk()` (R15 / M33) | 7647 |
| `calcHosts()` (R8) | 4 |
| `calcTotalDisk()` (R20) | 17031 |
| `calcDiskPerHost()` (R21) | 5677 |

These are the cached results of the 25-Jun-2026 workbook itself in its default state (cells
K33/L33/M33, R8, R15–R21 of `Management Domain Sizing`).

**Disk chain detail:**
- R17 (Interim Total) = 7647 + 292 = 7939
- R18 (Redundancy, ×1.5 for vSAN-ESA) = ROUNDUP(7939×1.5) = 11909
- R19 (Ops Reserve, ×1.3) = ROUNDUP(11909×1.3) = 15482
- R20 (Growth, ×1.1) = ROUNDUP(15482×1.1) = 17031
- R21 = ROUNDUP(17031 / (4-1)) = 5677

`vcfmsAggregate()` for this scenario: `ctrlNodes=3`, `workerNodes=3`,
`{vcpu:84, ram:174, disk:3600}` — the disk figure includes the
`vcfms_extra_disk['First Instance']['Medium'] = 3000` extra allotment from
the Excel M21 formula (3×100 control + 3×100 worker + 3000 = 3600).

---

## Scenario 2 — Simple deployment (1-node, minimal)

**Sizing inputs:**
- `hostCores`: 36, `hostRAM`: 512, `cpuOverSub`: 1
- `storageType`: `vSAN-OSA`
- `opsReservePct`: 30, `growthPct`: 10
- `clusterModel`: `Simple` (forces `instanceProfileSize` = `Small`)
- `vcfInstanceModel`: `First Instance`
- `wldCount`: 0

**Components enabled:**
- SDDC Manager
- vCenter Server — Small, storage tier Default (vcenter_disk_tiers.Small.Default = 734)
- NSX Manager — Small, model "Mandatory - Single Node" (×1)
- VCF Services Runtime (Control + Worker) — Simple/Small/First Instance

All other components excluded.

**Expected results (= Excel R8/R21 for these inputs):**
| Metric | Value |
|---|---|
| `calcRawCPU()` | 52 |
| `calcRawRAM()` | 135 |
| `calcRawDisk()` | 4948 |
| `calcHosts()` | 3 |
| `calcTotalDisk()` | 14538 |
| `calcDiskPerHost()` | 7269 |

**Notes:**
- `calcHosts()`: `byCpu = ceil(52/36) = 2`, `byRam = ceil(135/512)+1 = 2`,
  `min = 3` (the Excel R8 vSAN quorum floor applies even under the Simple
  deployment model — there is no min-1 path in the workbook) →
  `hosts = max(3,2,2) = 3`, and `diskPerHost = ROUNDUP(14538/(3-1)) = 7269`.
- `vcfmsAggregate()` for Simple/Small/First Instance: `ctrlNodes=1`
  (`vcfms_control_nodes.Simple`), `workerNodes=3` (Simple deployment model
  forces 3 worker nodes per the Excel J21 formula, regardless of size),
  `{vcpu:40, ram:82, disk:3000}` (disk = 1×100 + 3×100 +
  `vcfms_extra_disk['First Instance']['Small']` 2600 = 3000).
- Disk chain (vSAN-OSA → overhead ×2.0): R17=5083, R18=ROUNDUP(5083×2)=10166,
  R19=ROUNDUP(10166×1.3)=13216, R20=ROUNDUP(13216×1.1)=14538.

---

## Scenario 3 — Fleet/VCFMS + additional components

**Sizing inputs:**
- `hostCores`: 128, `hostRAM`: 1024, `cpuOverSub`: 1
- `storageType`: `vSAN-ESA`
- `opsReservePct`: 30, `growthPct`: 10
- `clusterModel`: `High Availability (Three-Node)`
- `instanceProfileSize`: `Large`
- `vcfInstanceModel`: `First Instance`
- `logReplicaCount`: 3
- `wldCount`: 0

**Components enabled:**
- SDDC Manager
- vCenter Server — Medium, storage tier Large (2233)
- NSX Manager — Medium, "Mandatory - HA Cluster" (×3)
- VCF Operations — Medium
- Log Management (vcf_logs) — Medium, 3 replicas
- vDefend SSP — Include (single tier since workbook v1.9.1.004: 8 nodes / 96 vCPU / 350 GB / 3867 GB;
  + "vDefend/AVI Licensing Hub" `ssp_license` 10 / 30 / 725 auto-added since `ssp !== 'Excluded'`)
- Cloud Proxy — Medium
- VCF Services Runtime (Control + Worker) — HA/Large/First Instance

All other components excluded.

**Expected results:**
| Metric | Value |
|---|---|
| `calcRawCPU()` | 344 |
| `calcRawRAM()` | 956 |
| `calcRawDisk()` | 15304 |
| `calcHosts()` | 4 |
| `calcTotalDisk()` | 34878 |
| `calcDiskPerHost()` | 11626 |

**Notes:**
- `vcfmsAggregate()` for HA/Large/First Instance: `ctrlNodes=3`,
  `workerNodes=4` (`vcfms_worker_nodes.Large`), `{vcpu:120, ram:234,
  disk:4402}` (disk = 3×100 + 4×100 +
  `vcfms_extra_disk['First Instance']['Large']` 3702 = 4402).
- `logMgmtAggregate()` for Medium × 3 replicas (Excel row 26): nodes = 3
  (no ×2 — that only applies to the Large size), CPU/RAM per node = VCFMS
  worker Medium tier (24/48), disk = 3 × 575 → `{vcpu:72, ram:144, disk:1725}`.
- `calcRawDisk()` breakdown: SDDC Manager 914 + vCenter 2233 + NSX Manager
  ×3 900 + VCF Operations 274 + Log Management 1725 + SSP 3867 +
  SSP License 725 + Cloud Proxy 264 + VCF Services Runtime 4402 = 15304.
- Disk chain: R17 = 15304+956 = 16260, R18 = ROUNDUP(16260×1.5) = 24390,
  R19 = ROUNDUP(24390×1.3) = 31707, R20 = ROUNDUP(31707×1.1) = 34878,
  R21 = ROUNDUP(34878/(4-1)) = 11626.

## Scenario 8 — 9.1.1 VCF Services Runtime worker-node formula (`mcp/test/scenarios.test.js`)

9.1.1 replaced the flat per-size `vcfms_worker_node`/`vcfms_extra_disk` lookup with a
capacity-driven formula (`vcfmsAggregate91x()` in `core/sizing.js`, tables in
`core/data.js`'s `VCFMS_911`) — see that file's comments for the full transcription.
This scenario (`workbookVersion: '9.1.1'`, First Instance / High Availability /
Medium, Log Management and Real-time Metrics both Excluded) is the **only** 9.1.1
combo directly verified against a real cached value in
`vcf-9.1.1-planning-and-preparation-workbook.xlsx` (`Management Domain Sizing`!J22:M23,
v1.9.1.101):

| Metric | Value |
|---|---|
| `vcfmsAggregate(s).ctrlNodes` | 3 |
| `vcfmsAggregate(s).workerNodes` | 2 (9.1.0's formula would give 3 for the same inputs) |
| `vcfmsAggregate(s).vcpu` | 36 (control 3×4 + worker 2×12) |
| `vcfmsAggregate(s).ram` | 78 (control 3×10 + worker 2×24) |
| `vcfmsAggregate(s).disk` | 3600 (control 3×100 + worker flat 3300) |

**Every other `(Instance Model × Availability × Size)` combination, and every combo
with Log Management / Real-time Metrics enabled, is formula-derived from the same
live Excel formula (read via openpyxl with `data_only=False`) but has NOT been
independently re-verified against a live Excel recalculation** — re-run this
calibration (open the real workbook in Excel, toggle each combo, read
`Management Domain Sizing`!J22:M23) before trusting those numbers in a customer
delivery.

v1.5.0 fixed four transcription gaps in the 9.1.1 engine, all read from the 9.1.1
workbook's own formulas (and checked by an independent re-implementation, see below):
First Instance Day-0 now includes Identity Broker + Software Depot (C398/D398 — the
cached default D390 = 32 / D391 = 22 only add up with them); a First Instance with Log
Management or Real-time Metrics uses the larger per-node worker size (C341:C344 /
C350:C353: 16/32 or 24/48); Log Management Day-N uses the replica count, not the node
count (C393/D393); an Additional Instance with Software Depot / Identity Broker adds
their Day-N CPU/RAM (C395:D396). Scenario 8 is unchanged; Scenario 12 pins the Day-0 fix.

## Scenario 9 — 9.1.2 workbook default state (`mcp/test/scenarios.test.js`)

Same inputs as Scenario 1 with `workbookVersion: '9.1.2'`. Ground truth = cached values
of `vcf-9.1.1-9.1.2-planning-and-preparation-workbook.xlsx` (v1.9.1.200, 24-Nov-2026) in
its default state:

| Metric | Value |
|---|---|
| `calcRawCPU()` (K32) | 78 |
| `calcRawRAM()` (L32 / R16) | 220 |
| `calcRawDisk()` (M32 / R15) | 7647 |
| `calcHosts()` (R8) | 4 |
| `calcTotalDisk()` (R20) | 16877 |
| `calcDiskPerHost()` (R21) | 5626 |
| `vcfmsAggregate(s)` (J22:M23) | control 3 × {4, 10, 100} + worker 3 × {12, 24}, disk 300 + 3300 → {48, 102, 3600} |

Disk chain: R17 = 7647 + 220 = 7867, R18 = ROUNDUP(7867 × 1.5) = 11801 (vSAN-ESA, 4 hosts),
R19 = ROUNDUP(11801 × 1.3) = 15342, R20 = ROUNDUP(15342 × 1.1) = 16877, R21 = ROUNDUP(16877 / 3) = 5626.

9.1.2 worker nodes ('Static Reference Tables'!D388:D398, F393:G393, J394): Day-0 (First
Instance, HA Medium) = 18.8 vCPU / 28.14 GB → D391 = 19, D390 = 29; per-node worker
12 vCPU / 24 GB minus the 4 vCPU / 8 GB worker overhead → MAX(ROUNDUP(29/16), ROUNDUP(19/8))
= MAX(2, 3) = 3 workers (no minimum applies without Log Management / Real-time Metrics).

## Scenarios 10–12 — formula-derived (`mcp/test/scenarios.test.js`)

- **10** — 9.1.2 vSAN redundancy factor (R18) follows the computed host count: ESA 6 hosts
  → 1.25 (R20 = 14064), ESA 7 hosts → 1.5, OSA 5 hosts → 1.33 (R20 = 14965); 9.1.0 / 9.1.1
  keep the fixed 1.5 / 2.0.
- **11** — 9.1.2 worker-node combos: First/HA/Medium + Log Management Medium × 3 → 5
  workers (minimum 5); First/Simple/Small + Log Management Small × 1 → 4 workers of
  16 vCPU / 32 GB; First/HA/Large without options → MAX + 1 = 4; Additional/HA/Medium +
  Real-time Metrics → 5.
- **12** — 9.1.1 First/HA/Small without options → 3 workers (Day-0 fix above).

Every 9.1.1 / 9.1.2 worker-node result was also cross-checked against an independent
Python re-implementation that reads the lookup tables and the per-node worker formulas
straight from each workbook (640 combos per version: Instance Model × Availability × Size
× Log Management size × replicas × Real-time Metrics × Software Depot × Identity Broker,
0 mismatches). These are still formula-derived — only the default state has a cached
value in the workbooks.
