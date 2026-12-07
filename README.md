# VCF 9.1 Planning & Preparation Workbook — Web Edition

A browser-only interactive replacement for Broadcom's official **VMware Cloud Foundation 9.1 Planning & Preparation Workbook** (27-sheet Excel). No build step and no application backend — `index.html` plus a small set of static ES modules under `core/`.

The shared sizing logic and reference tables now live in `core/` so they can be reused by both the website and an optional **MCP server** (`mcp/`) that exposes the same calculator and reference data to AI assistants (Claude, ChatGPT). See [`mcp/README.md`](mcp/README.md).

---

## Quick Start

`index.html` loads its logic from `./core/*.js` as native ES modules. Browsers block ES-module imports over the `file://` protocol, so serve the folder over HTTP instead of double-clicking the file:

```bash
# From the project root, serve over a local HTTP server, then open the printed URL
python3 -m http.server 8000
# → http://localhost:8000/index.html
```

The published site (GitHub Pages, served over HTTPS at `vcfplanning.lcoscia.fr`) works the same way — nothing to install. Any static web server works; only the `file://` double-click shortcut is no longer supported.

---

## Features

| Category | Details |
|---|---|
| **Coverage** | 19 pages · 600+ fields across all 27 original sheets |
| **Deployment modes** | VCF and VVF · New Fleet, Additional Instance, Workload Domain, Additional Cluster |
| **Sizing calculator** | Live host count + disk-per-host formulas aligned with the Excel workbook, per workbook version 9.1.0 / 9.1.1 / 9.1.2 (lookup tables checked by `tools/check_lt_constants.py` against all three workbooks, scenarios in `tools/sizing_scenarios.md`; 9.1.2 = workbook v1.9.1.200 with its new VCF Services Runtime worker-node formula and host-count-dependent vSAN redundancy factor) · Advanced Sizer (vCenter Storage Size tier, NSX Manager Model ×1/×3, Cloud Proxy Small/Medium/Large) · WLD vCenter sizing (Shared/Dedicated with size & storage tier) · Instance Profile Size coupled to Cluster Model (Simple → forced Small), VCF Services Instance Model (First/Additional Instance) and Log Management replica count (per-replica node & disk scaling) · VCF Management Services, Fleet Components & Site Protection/DR components included in component inclusions |
| **Persistence** | Auto-save to `localStorage` · Export/Import JSON |
| **Export** | JSON · Markdown As-Built · CSV IPAM table · VCF Installer `SddcSpec` JSON |
| **Validation** | VLAN conflict detection · IP conflict detection · CIDR overlap detection · FQDN format check · Constrained dropdowns derived from the official Excel data-validation lists (appliance sizes, vSAN FTT, storage types, subnet masks /32–/0, …) |
| **Help bubbles** | Inline "ⓘ" tooltips on key sizing fields linking out to the official Broadcom VCF 9 design documentation |
| **As-Built** | VLAN topology table · DNS pre-flight checklist · Completion dashboard |
| **UX** | Dark mode · Keyboard nav (`Alt+→` / `Alt+←`) · Expand/Collapse all · Jump to first missing · Auto-fill host IPs · Copy section |

---

## Pages Covered

| # | Page | Description |
|---|---|---|
| 01 | VCF & VVF Planning | Master selectors — deployment type, mode, version |
| 02 | Prerequisite Checklist | Hardware, network, software, certificate requirements |
| 03 | Management Domain Sizing | Live sizing calculator (CPU / RAM / disk per host) |
| 04 | Deploy Management Domain | SDDC Manager, vCenter, NSX, hosts, networking |
| 05 | Configure Management Domain | NSX Federation, AVI LB, vSphere Supervisor, Cloud Proxy |
| 06 | Fleet Management Day-N | VCF Operations, Automation, Logs, VCFA, vDefend SSP · expanded IP/FQDN coverage for the VCF Operations cluster (Primary/Replica/Data/Load Balancer nodes), VCF Automation IP pool, and VCF Operations for Networks Platform/Collector nodes |
| 07 | Active Directory Inputs | AD groups, service accounts, LDAP settings |
| 08 | Deploy Workload Domain | WLD hosts, NSX, storage, networking · WLD vCenter sizing (Shared/Dedicated, size, storage tier) |
| 09 | Configure Workload Domain | WLD-level configuration |
| 10 | Deploy Additional Cluster | Extra vSphere cluster deployment |
| 11 | Additional Racks | Multi-Rack L3 topology (up to 8 racks) |
| 12 | Site Protection & DR | VMware Live Recovery / SRM |
| 13 | Cyber Recovery | Isolated recovery environment |
| 14 | Ransomware Recovery (On-Prem) | On-premises ransomware protection |
| 15 | Ransomware Recovery (Cloud) | Cloud-based DRaaS connectors |
| 16 | Cross Cloud Mobility (HCX) | HCX deployment and network profiles |
| 17 | Private AI Ready Infrastructure | GPU operator, vGPU, TKG, K8s CIDRs |
| 18 | Ports & Protocols | Searchable/filterable port matrix (1694 flows, 21 components) with a VCF 9.0 / 9.1 / 9.1.1 / 9.1.2 selector and an "Only components in my plan" filter, plus an "Upgrade from VCF 5.2" view (flows to open / change / close for 5.2 → 9.1 / 9.1.1 / 9.1.2) — source: Broadcom Ports and Protocols Tool |
| 19 | As-Built / Summary | Full recap, validation panels, export buttons |

---

## Architecture

```
core/                       ← shared source of truth (native ES modules, no build) — also consumed by mcp/
├── data.js                 LT lookup tables + SUBNET_MASKS (verified by tools/check_lt_constants.py)
├── ports.js                PORTS_DATA — Ports & Protocols matrix, GENERATED by tools/refresh_ports.mjs from ports.broadcom.com
├── ports-meta.js           Ports categories, VCF version buckets, plan predicates, role label → form field map
├── ports-5x.js             PORTS_5X_DATA — VCF 5.2 ports (legacy listings of the 5.2 BOM), GENERATED by tools/refresh_ports_legacy.mjs
├── ports-upgrade.js        VCF 5.2 → 9.x comparison (matching, upgrade-only flows, pitfalls) — loaded on demand, not in index.js
├── reference.js            PREREQ_DATA + ALL_PAGES form schema + field-factory helpers (makeNetFields/makeHostFields/makeRackFields/…)
├── sizing.js               Pure sizing calculator (calcHosts/calcTotalDisk/… + computeSizing) — mirrors the Excel formulas
├── validation.js           isValidIp/isValidCidr/isFqdn + VLAN/IP/CIDR conflict detection
└── index.js                Barrel re-export

index.html                  ← the website (imports from ./core/)
├── <head>
│   └── Tailwind CSS CDN    (play CDN, darkMode: 'class')
├── <body>
│   ├── Topbar              fixed header — nav + toolbar buttons
│   ├── Sidebar             nav groups + per-page progress bars
│   ├── Main content        page router (x-show per page)
│   ├── <script type=module> import * as Core from './core/index.js'  → window.vcfPlanner (Alpine methods delegate to Core.*)
│   └── Alpine.js 3.14.1 + @alpinejs/collapse  (CDN, defer — loaded AFTER the module so window.vcfPlanner exists first)
└── (NAV_GROUPS, the VCF-Installer import/export helpers, and vcfPlanner() stay inline in index.html)

mcp/                        ← optional remote MCP server (Node + @modelcontextprotocol/sdk) — imports ../core/
```

> **Single source of truth:** the sizing math and reference tables exist once, in `core/`. `index.html`'s Alpine methods are thin wrappers (`calcHosts() { return Core.calcHosts(this.sizing) }`) and the MCP server calls the same functions, so the website and the AI tools can never drift apart.

### Key patterns

- **`ALL_PAGES`** — Array of `{ id, title, sections[] }`. Each section has `fields[]` with `type`, `showWhen`, `required`, `optionsFn`, etc.
- **`showWhen: f => ...`** — Conditional visibility at page / section / field level, driven by `form.*` values.
- **`optionsFn: f => [...]`** — Dynamic dropdown options based on current form state (e.g., DVS profile options differ for VCF vs VVF; EDR installer package name depends on the chosen EDR product).
- **`docLink` / `docLabel`** — Optional on any field; renders an "ⓘ" help bubble next to the label that links to the official Broadcom VCF design documentation for that choice (see e.g. `vcMgmtSize`, `nsxEdgeSize`, `vsanFtt`).
- **`calcHosts()`** — `MAX(min, ROUNDUP(rawCPU/overSub/hostCores), ROUNDUP(rawRAM/hostRAM)+1)` with storage-aware minimums (HA=4, vSAN=3 — the vSAN quorum floor applies even under the Simple deployment model, non-vSAN=2), using the un-reserved raw CPU/RAM totals (aligned with the Excel `Management Domain Sizing` R8 formula).
- **Disk-sizing chain** (`calcTotalDisk()` / `calcDiskPerHost()`) — follows the Excel `Management Domain Sizing` R15-R21 order of operations: Virtual Machine Capacity (`calcRawDisk()`) + Swap File Requirements (`calcRawRAM()`) → FTT1 redundancy (×1.5 for vSAN-ESA, ×2.0 for vSAN-OSA) → host-rebuild/ops-reserve (× `1 + opsReservePct`) → estimated growth (× `1 + growthPct`), then divided across `hosts - 1` for the per-host figure. FC and NFSv3 skip both the redundancy multiplier and the ops reserve — growth is applied directly to the interim total, as in the Excel R20 branch.
- **`roundUp()`** — a small `Math.ceil(x - 1e-9)` helper used everywhere the Excel uses `ROUNDUP()`, to avoid floating-point artifacts (e.g. `14360 * 1.1 === 15796.000000000002` in JS) pushing an exact integer result up by one.
- **Persistence key** — `localStorage` key `vcf-planner-v1` stores `{ form, sizing, currentPage, openGroups, openSections }`.

### Sizing calculator — web-only additions

A few details in the sizing calculator are intentional web-side additions or simplifications with no direct 1:1 equivalent in the Excel workbook:

- **`calcTotalCPU()` / `calcTotalRAM()`** ("Total vCPU/RAM (with reserve)") apply the operations-reserve percentage to CPU and RAM for display purposes. The Excel workbook only applies the operations-reserve percentage to the disk-sizing chain (R19) — it has no equivalent "+reserve" CPU/RAM total. Treat these two figures as supplementary web-only metrics.
- **`vcfInstanceModel`** ("VCF Services Instance Model" — First Instance / Additional Instance) is a new selector added to drive the VCFMS worker-node-count and extra-disk formulas (Excel `Static Reference Tables` J21/M21), aligned with the Excel's "Deployment Size" × "Instance Model" lookup.
- **Component toggles are not gated on `vcfInstanceModel`** — in the Excel, License Server only counts for a First Instance, while Identity Broker and Software Depot only count for an Additional Instance. The web calculator leaves all three freely toggleable (their labels carry the "(Additional Instance)" hint); the toggle expresses the user's intent directly.

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Alt + →` | Navigate to next visible page |
| `Alt + ←` | Navigate to previous visible page |
| `Tab` | Focus skip-nav link (accessibility) |

---

## Toolbar Buttons

| Button | Action |
|---|---|
| **Import ▾** — Import JSON | Load a previously exported JSON file |
| **Import ▾** — Import VCF Installer JSON | Best-effort import of a VCF Installer `SddcSpec` JSON back into the form |
| **Import ▾** — Import VCF Network Planner JSON | Pre-fills the form from a [VCF Network Planner](https://github.com/lcoscia) project export (`vcf9_plan_*.json`): topology (single-site / vSAN stretched / vMSC), host counts, VLANs/subnets/gateways/ranges, host and appliance FQDNs/IPs, Management Services & VCF Automation ranges — post-import report lists what was applied, skipped and derived. A Network Planner file picked via *Import JSON* is detected and routed here automatically. Mapping: see [Network Planner import mapping](#network-planner-import-mapping) |
| **Import ▾** — Import Excel Workbook | Parses an official Broadcom `.xlsx` workbook file **entirely client-side** (SheetJS, loaded via CDN with SRI) and pre-fills the form from the recognized cells; shows a post-import report (applied / ignored / ambiguous fields) — see [Privacy & Data Handling](#privacy--data-handling) and [Development](#development) |
| **Export ▾** — Export JSON | Export current form state as JSON |
| **Export ▾** — Export Markdown | Export As-Built report as Markdown |
| **Export ▾** — Export CSV | Export all IP/text fields as CSV (IPAM) |
| **Export ▾** — Export VCF Installer JSON | Export a VCF Installer `SddcSpec` JSON (`POST /v1/sddcs` payload) |
| 🔌 Ports | Jump to the Ports & Protocols reference page |
| ℹ️ About | Jump to the About page |
| 💬 Feedback | Opens a pre-filled GitHub issue (app version, current page, browser user-agent) in a new tab to report a problem or missing feature |
| 🌙 / ☀️ | Toggle dark / light mode |
| 🧪 DEMO | Fill all Management Domain fields with example data (4-node vSAN-ESA cluster + NSX Edge) — confirmation required |
| ↺ Reset | Clear all form data (with confirmation) |

---

## MCP Server (use the planner from Claude / ChatGPT)

The `mcp/` folder contains an optional [Model Context Protocol](https://modelcontextprotocol.io) server that exposes the same sizing calculator and reference data (it imports `../core/`, so it can never drift from the website). It lets an AI assistant answer questions like *"how many hosts for this management domain?"* or *"which ports does NSX Manager need?"* without the web UI.

It is a **remote (HTTP) server, read-only, no authentication** — the one transport that works for both Claude and ChatGPT. Full tool list and setup details are in [`mcp/README.md`](mcp/README.md).

### Fastest way to use it (2 commands, local)

No checkout, no build — run the **pre-built image** from GitHub Container Registry, then add it to Claude Code:

```bash
docker run -d -p 3000:3000 ghcr.io/lcoscia/vcf-planner-mcp:latest   # 1. start the server
claude mcp add --transport http vcf-planner http://localhost:3000/  # 2. register it in Claude Code
```

Now ask Claude things like *"use vcf-planner to size an HA vSAN-ESA management domain"*. From the **Docker Desktop GUI** you can instead search `ghcr.io/lcoscia/vcf-planner-mcp`, hit **Run**, and map port `3000`.

### Run from source instead

```bash
cd mcp
npm install && npm start            # → http://localhost:3000/   (or: docker compose up -d --build)
```

### Point a client at it — local vs. cloud

Whether plain `http://localhost:3000/` works depends on **who opens the connection**. Local clients run on your machine and can reach localhost directly; the web/cloud clients connect from the provider's servers and cannot.

| Client | Connects from | `http://localhost:3000` works? |
|---|---|---|
| **Claude Code** (CLI) | your machine | ✅ yes, directly |
| **Claude Desktop** (app) | your machine | ✅ yes (local HTTP allowed) |
| **claude.ai** (web) | Anthropic's servers | ❌ needs a public HTTPS URL |
| **ChatGPT** | OpenAI's servers | ❌ needs a public HTTPS URL |

**Local Claude (no domain, no TLS):**

```bash
claude mcp add --transport http vcf-planner http://localhost:3000/      # Claude Code
```

For Claude Desktop, add the same URL under Settings → Connectors (or via `claude_desktop_config.json`).

**claude.ai web or ChatGPT, without hosting a server** — keep the container local and expose it through a temporary HTTPS tunnel, then paste the `https://…` URL it prints into the connector settings (claude.ai → Settings → Connectors; ChatGPT → Developer Mode → Connectors, auth *None*):

```bash
cloudflared tunnel --url http://localhost:3000      # → https://<random>.trycloudflare.com
# or: ngrok http 3000
```

The tunnel URL lives only while the command runs and changes on each restart (unless you use a named cloudflare/ngrok tunnel). For a **stable, permanent** URL, deploy the container behind a domain with automatic TLS — see `mcp/Caddyfile.example` and [`mcp/README.md`](mcp/README.md).

---

## Privacy & Data Handling

This tool makes **zero network requests containing your data**. All processing happens client-side; the only network traffic is the one-time load of the Alpine.js / Tailwind CDN scripts on page load (none of which receive form data). Your configuration is saved only to your browser's `localStorage` (key `vcf-planner-v1`), which other websites cannot read due to the browser's same-origin policy.

The Alpine.js and `@alpinejs/collapse` scripts are loaded with **Subresource Integrity (SRI)** hashes (pinned to v3.14.1), so the browser refuses to run them if the CDN ever serves a modified file.

**Import Excel Workbook** (see Toolbar Buttons) follows the same guarantee: the `.xlsx` file you select is parsed entirely in the browser via SheetJS (also CDN-loaded with an SRI hash) — its content is never uploaded or sent over the network, only read locally to pre-fill the form.

⚠️ **Password fields are stored in plaintext** in `localStorage` and are included unencrypted in **Export JSON** backups (root/SSO/SSH passwords, API keys/tokens) and, where applicable, in the **VCF Installer JSON** export (ESXi root and vCenter root passwords only). Treat exported `.json` files as sensitive credentials — don't commit them to public repos or share over unencrypted channels. Anyone with access to the same browser profile/device can also read this data via DevTools, as with any localStorage-based app.

---

## Development

No npm, no build step for the website. Edit `index.html` for the UI, or the `core/*.js` modules for the sizing logic and reference data (shared with the MCP server). Serve over HTTP while developing (see Quick Start) — `file://` will not load the ES modules.

To add a new field, add an entry to the relevant `sections[].fields[]` array in `ALL_PAGES` (now in `core/reference.js`):

```javascript
{
  key: 'myNewField',          // unique camelCase key → stored in form.myNewField
  label: 'My Field Label',
  type: 'text',               // text | number | ip | cidr | select | toggle | password | textarea | readonly | calculated
  sample: 'example-value',    // shown in Sample column and used as placeholder
  required: true,             // marks field with * and shows orange if empty
  notes: 'Helpful tip',       // shown in Notes column
  showWhen: f => f.someKey === 'someValue',  // optional — hides field when false
  optionsFn: f => [...],      // for select: dynamic options based on form state
  docLink: 'https://techdocs.broadcom.com/...',  // optional — adds an "ⓘ" help bubble linking to official docs
  docLabel: 'Link text shown in the bubble',     // optional — defaults to "Ouvrir la documentation"
}
```

To add a new page, add an entry to `ALL_PAGES` (`core/reference.js`) and a corresponding item to `NAV_GROUPS` (still in `index.html`).

### Excel import mapping

The Import Excel Workbook feature's cell→field mapping lives in `core/excel-import.js`, in an `IMPORT_MAPS` structure keyed by workbook version family (`'9.1.0'` | `'9.1.1'` | `'9.1.2'`), each a sheet name + cell reference → form field `key` map (mirroring the `ALL_PAGES` field keys from `core/reference.js`). The row layout of the "Deploy Management Domain" sheet is **not stable across releases** — VMware inserts rows as fields are added, and the drift isn't a constant offset — so each version family has its own independently-calibrated cell map, verified label-by-label against a real export of that version. "Configure Management Domain" has an identical layout in 9.1.0 and 9.1.1 (one shared entry list); the combined 9.1.1 / 9.1.2 workbook v1.9.1.200 inserted a "Deploy HCX" row at row 16, so its map shifts that sheet by one row ("Deploy Management Domain" is unchanged from 9.1.1). The selected VCF version (`'VCF & VVF Planning'!J16`) is imported into `vcfVersion`. `applyExcelWorkbook()` picks the map automatically from the release number already read off the workbook's own "Version History" sheet (`v1.9.1.0xx` → 9.1.0, `v1.9.1.1xx` → 9.1.1, `v1.9.1.2xx` → 9.1.2), defaulting to the 9.1.0 map if the version can't be determined. As of v1.1.12 (and re-verified for the 9.1.1 map added in v1.1.22), every entry has been verified directly against a real workbook export (label + sample value checked per cell) — but only for the "Deploy Management Domain" and "Configure Management Domain" sheets, and only for the subset of fields listed there (see the "NOT MAPPED" / TODO comments in the file for what's deliberately excluded: SFTP/CA toggles, NSX connectivity, vSphere Supervisor, per-host/per-uplink/per-portgroup repeating tables, and a few fields with no workbook equivalent — including 9.1.1-only additions like VCF Automation and IPv6 fields, which have no form field yet). To extend coverage or re-validate after a new workbook revision, place a real copy of the relevant `vcf-9.1*-planning-and-preparation-workbook*.xlsx` next to `index.html` (same gitignored location already used by `tools/check_lt_constants.py`), run an import through the UI, and compare the post-import report's applied/skipped/ambiguous fields (and the reported field map version) against the workbook's actual cell contents before adjusting `IMPORT_MAPS` — never guess a coordinate from the form's field order alone, that's exactly what produced the wrong-column bug fixed in v1.1.12.

### FQDN auto-proposal

`core/fqdn.js` (`proposeFqdns` / `applyFqdnProposals`) builds every FQDN from **Region / Site Code** (`deploymentRegion`; `primarySiteName` is its read-only mirror since v1.2.1), **Instance Name** (`deploymentInstance`, default `m01`) and **DNS Domain Name** (`domainName`; child zone = `subDomainName` or `<site>.<domain>`), following the workbook sample naming (25-Jun-2026 revision):

| Scope | Pattern | Example |
|---|---|---|
| Instance components | `<site>-<instance>-<role>NN.<site>.<domain>` | `sfo-m01-vc01`, `sfo-m01-nsx01a/b/c` + VIP `sfo-m01-nsx01`, edges `sfo-m01-en01` |
| Instance services | `<site>-<role>NN.<site>.<domain>` | SDDC Manager `sfo-vcf01`, `sfo-ic01`, `sfo-sr01`, collector `sfo-cp01` |
| Fleet components | `flt-<role>NN.<domain>` | `flt-ops01a/b/c`, `flt-fc01`, `flt-lc01`, `flt-idb01`, `flt-logs01`, `flt-auto01`, `flt-vcfa-sr01` |
| ESXi hosts | `<site>0<az>-<instance>-r01-esxNN.<site>.<domain>` | AZ1 `sfo01-m01-r01-esx01`, AZ2 `sfo02-m01-r01-esx01` |

It runs on every save (toggle *Auto-propose FQDNs* on the Planning page): it fills empty, visible FQDN fields and fields still holding a previous proposal (tracked in `form._fqdnAuto`), so proposals follow later Site Code / Domain / host-count changes — a value you typed is never overwritten. The number of ESXi FQDNs proposed (and of host rows shown) follows *Management Cluster — Number of Hosts* (+ *Number of Hosts in AZ2* for vSAN stretched / vMSC).

### Network Planner import mapping

`core/np-import.js` — `isNetworkPlannerExport(d)` / `applyNetworkPlannerJson(d, form)`. Only non-empty Network Planner (NP) values are applied. NP v1.31.0+ exports are detected by `meta.tool === 'VCF Network Planner'` (the report title shows `meta.version` / `meta.schema`); older exports (no `meta`) are recognised by their shape and fall back to deriving site / domain from `fqdnSuffix`.

| NP JSON | P&P field(s) |
|---|---|
| `project.vcfVersion` 9.1 / 9.1.1 / 9.1.2 | `vcfVersion` 9.1.0.0 / 9.1.1.0 / 9.1.2.0 (9.0 skipped) |
| `project.scenario` (`vvf*`) | `deploymentType`, `deploymentMode` (if empty) |
| `meta` `{tool, version, schema, exported}` (NP ≥ v1.31.0) | detection + report title |
| `project.siteCode` (NP ≥ v1.31.0) | `deploymentRegion` (`primarySiteName` is a read-only mirror of it) |
| `project.instanceName` (NP ≥ v1.31.0) | `deploymentInstance` |
| `project.parentDomain` (NP ≥ v1.31.0) | `domainName` |
| `project.dnsServers[0..1]` / `project.ntpServers[0..1]` (NP ≥ v1.31.0) | `dnsServer1/2` / `ntpServer1/2` (extra entries reported as skipped) |
| `project.fqdnSuffix` (e.g. `sfo.rainpole.io`) | `subDomainName` (else `<siteCode>.<parentDomain>`); **fallback for NP < v1.31.0**: `domainName` = suffix minus 1st label, `deploymentRegion` = 1st label (only if empty — reported as derived) |
| `project.fqdnPrefix` `sfo-m01` (NP < v1.31.0) | `deploymentRegion` / `deploymentInstance` (only if empty and no `siteCode` / `instanceName`) |
| `managementDomain.topologyMode` `vsan-stretched` / `stretched` (vMSC) / `single-site` | `deploymentScale` (vSAN stretched / vMSC / Standard) + `vsanStretchInclude` |
| `managementDomain.hostCount` or `az1HostCount`, `az2HostCount` | `mgmtHostCount`, `mgmtAz2HostCount` |
| `managementDomain.storageType` | `principalStorage` |
| `managementDomain.nsxManagerMode`, `nsxEdgeDeployed` | `nsxMgrCount`, `nsxEdgeInclude` |
| `managementDomain.fleetPlacement` (dedicated) | `vcfMgmtInclude` |
| `managementDomain.vcfOperations.mode` / `.cloudProxyEnabled` | `vcfOpsHaMode` / `vcfOpsCollectorInclude` (Cloud Proxy = VCF Operations Collector, single entry) |
| `managementDomain.vcfOperationsForLogs.enabled`, `logMgmtExtraReplicas` | `vcfLogsInclude`, `vcfLogsReplicaCount` (= 1 + extra) |
| `vcfOperationsForNetworks.enabled`, `vcfIdentityBroker` (appliance), `aviDeployed` | `vcfNetOpsInclude`, `idBrokerInclude`, `aviInclude` |
| `managementDomain.svcRuntimeRangeStart/End` | `vcfSvcRangeStart` / `vcfSvcRangeEnd` |
| `managementDomain.vcfaRangeStart` / `vcfaRangeEnd` | `vcfAutoRangeStart` / `vcfAutoRangeEnd` |
| `vlans[]` Mgmt: `ESXi Management[ — AZ1]`, `Management VM Network`, `VCF Management Services Runtime`, `vMotion`, `vSAN`, `NSX Host TEP`, `NFS Storage` | `esxMgmt*`, `vmMgmt*`, `vcfMgmt*`, `vmotion*`, `vsan1*`, `overlay*`, `nfs*` (`vlanId`→`Vlan`, `gateway`, `cidr`, `rangeStart/End`→`IpStart/IpEnd`, `recommendedMTU`→`Mtu` if empty) |
| `vlans[]` `… — AZ2` | `az2EsxMgmt*`, `az2Vmotion*`, `az2Vsan*`, `az2OverlayVlan` |
| `vlans[]` `NSX Edge TEP`, `NSX Edge Uplink 1/2` | `edgeTepVlan/IpStart/IpEnd`, `nsxEdgeUplink{n}Vlan` + `edge{1,2}UplinkVlan{n}` |
| `vlans[]` first WLD | `wldEsxMgmt*`, `wldVmMgmt*`, `wldVmotion*`, `wldVsan*`, `wldOverlay*`, `wldNfs*` |
| `hosts[]` Mgmt (`AZ1`/single, and `AZ2` under vMSC — global numbering) | `m01Host{i}Fqdn/Ip` |
| `hosts[]` Mgmt `AZ2` (vSAN stretched) | `az2Host{azIndex}Fqdn/Ip` (`index − az1` for NP < v1.31.0) |
| `hosts[]` first WLD | `w01Host{i}Fqdn/Ip` |
| `appliances[]` `sddc-manager-01`, `vcenter-mgmt-01`, `nsx-manager-mgmt-0N`, `nsx-edge-mgmt-0N` (≤2) | `vcfSddcFqdn/Ip` (+ `sddcHostname`), `vcMgmtFqdn/Ip`, `nsxMgr{N}Fqdn/Ip`, `nsxEdge{N}Fqdn/Ip` |
| `appliances[]` `vcf-ops-01/02/03`, `vcf-ops-cloud-proxy-01` | `vcfOpsPrimary*`, `vcfOpsReplica*`, `vcfOpsData*`, `vcfOpsCollector*` (Cloud Proxy) |
| `appliances[]` `fleet-01`, `mgmt-instance-01`, `vcf-svc-runtime`, `vcf-license-server-01`, `vcf-identity-broker-01` | `fleetComponents*`, `instanceComponents*`, `vcfSvcRuntime*`, `licenseServer*`, `idBroker*` |
| `appliances[]` `vcf-automation-01` (if no VIP), `vcf-automation-svcruntime-01` | `vcfAuto*`, `vcfAutoSvcRuntime*` |
| `appliances[]` `vcf-nets-platform-01` / `vcf-nets-collector-01` | `vcfNetOpsFqdn` + `vcfNetOpsIp`/`vcfNetOpsPlatformIpv4` / `vcfNetOpsCollectorIpv4` |
| `appliances[]` `vsan-witness-mgmt`, `avi-controller-0N`, `vcenter-wld-01-01` | `vsanWitnessHost/Ip`, `aviCtrl{N}*`, `wldVc*` |
| `vips[]` `NSX Manager VIP`, `VCF Operations VIP`, `VCF Log Management VIP`, `VCF Automation VIP`, `AVI Controller Cluster VIP`, `WLD-01 NSX Manager VIP` | `nsxVip*`, `vcfOpsLb*`, `vcfLogsFqdn/Ip`, `vcfAuto*`, `aviCluster*`, `wldNsxVip*` |
| `workloadDomains[0]` | `wldInclude`, `wldName` (if empty), `wldStorageType` |

Not in a NP export (to fill in P&P): DNS/NTP servers (NP < v1.31.0), passwords, VDS/portgroups, BGP, witness DNS/NTP, vCenter inventory names. NP values with no P&P equivalent (reported as skipped): stretched-per-network choices under vSAN stretched, witness VLAN, edge TEP/uplink subnets, edges 3+, workload domains 2+, VPC external VLAN, VKS/SSP networks, Real-time Metrics (a sizing component here).

### Verification

The sizing calculator's lookup tables (`const LT`) and `SUBNET_MASKS` (now in `core/data.js`) are checked
against the official `vcf-9.1-planning-and-preparation-workbook-updated.xlsx` workbook ("Static Reference
Tables" sheet) by:

```bash
python3 tools/check_lt_constants.py
```

The workbook itself is gitignored (not redistributed with this repo) — place a copy next to `index.html`
to run the check. It prints a ✓/✗ report per component/tier and exits non-zero on any divergence.

`tools/sizing_scenarios.md` documents 3 end-to-end Management Domain Sizing scenarios (inputs +
expected "Required Hosts" / "Total Storage Required" / "Disk per Host" results, cross-checked against
the Excel's `Management Domain Sizing` sheet). These same three scenarios are now also locked in as an
automated regression test against `core/sizing.js`:

```bash
node --test mcp/test/scenarios.test.js
```

---

## Stack

| Library | Version | Purpose |
|---|---|---|
| [Alpine.js](https://alpinejs.dev) | 3.14.1 | Reactivity, templating, state |
| [@alpinejs/collapse](https://alpinejs.dev/plugins/collapse) | 3.x | Animated accordion sections |
| [Tailwind CSS](https://tailwindcss.com) | CDN (play) | Utility-first styling, dark mode |

### Refreshing the Ports & Protocols matrix

`core/ports.js` is generated — do not edit it by hand. From the repo root (Node 18+, no dependencies):

```bash
node tools/refresh_ports.mjs --dry-run --report   # fetch, print counts per component / VCF version and unmapped role labels
node tools/refresh_ports.mjs                      # rewrite core/ports.js
node --test mcp/test/ports.test.js                # integrity checks
```

The script reads the public JSON API behind https://ports.broadcom.com/ (products flagged VCF, their releases and the VCF ↔ release mappings), normalizes protocols/directions, merges duplicate rows and tags each row with `vcfVersions` (`9.0` / `9.1` / `9.1.1` / `9.1.2`) and the product `releases`. Broadcom only tags the flows that change with a maintenance release, so the 9.1 buckets are cumulative (9.1 ⊂ 9.1.1 ⊂ 9.1.2): the 9.1.2 bucket is populated even while no flow carries a 9.1.2 release. It never writes a broken extract (fetch error, empty version, missing Avi/vDefend, > 20 % drop of 9.1 rows unless `--force`). Flows Broadcom no longer lists but the planner keeps (NSX 5671/TCP) live in `SUPPLEMENTS`; each is re-added only while the API has no matching row. New role labels reported by `--report` can be mapped to form fields in `PORTS_ENDPOINT_MAP` (`core/ports-meta.js`); new products need a `PORTS_CATEGORY_MAP` and a `PORTS_PLAN_PREDICATES` entry (the tests enforce it), and a `PORTS_UPGRADE_FAMILY` entry (`core/ports-upgrade.js`).

The VCF 5.2 side of the *Upgrade from VCF 5.2* view, `core/ports-5x.js`, is generated the same way:

```bash
node tools/refresh_ports_legacy.mjs --dry-run      # fetch, print the row count per VCF 5.2 product
node tools/refresh_ports_legacy.mjs                # rewrite core/ports-5x.js
```

The API has no VCF 5.x mapping, so the script carries a hand-maintained VCF 5.2 bill of materials (legacy product → releases: VMware Cloud Foundation 5.2 / 5.2.1, vSphere 8.0, vSAN 8.0, NSX 4.2, Aria Operations / for Logs 8.18, Aria Automation, Aria Suite Lifecycle, Workspace ONE Access 22.09, HCX 4.11, Aria Operations for Networks 6.13 / 6.14, vSphere Replication 8.8) and splits the multi-port fields of the legacy listings. Matching rules, upgrade-only flows, when-to-close notes and pitfalls are hand-maintained in `core/ports-upgrade.js` (`PORTS_UPGRADE_OVERRIDES` settles rows the automatic matching gets wrong).

---

## Changelog

- **v1.5.0** (2026-12-07) — VCF 9.1.2 support (workbook v1.9.1.200, 24-Nov-2026, covering 9.1.1.0 and 9.1.2.0): `9.1.2.0` in the VCF Version selector; fields/sections tied to 9.1.1 now apply to every later release (version comparison instead of exact match). **Sizing** gains a 9.1.2 workbook version — same lookup tables as 9.1.1, new VCF Services Runtime Day-0 values (Identity Broker RAM, Software Depot CPU/RAM, Telemetry Acceptor RAM), rewritten worker-node formula (no ×1.2/×1.09 factors, 4 vCPU / 8 GB worker overhead, minimum node counts with Log Management / Real-time Metrics, 16/32 or 24/48 workers with Log Management) and a vSAN redundancy factor that depends on the host count (ESA 6 hosts 1.25; OSA ≥ 5 hosts 1.33); workbook default state reproduced exactly (78 vCPU / 220 GB / 7647 GB, 4 hosts, 16877 GB, 5626 GB per host). Fixed in the 9.1.1 engine (read from the 9.1.1 workbook's formulas): First Instance Day-0 now includes Identity Broker + Software Depot, larger per-node workers with Log Management / Real-time Metrics, Log Management Day-N per replica, Additional Instance Software Depot / Identity Broker Day-N — 9.1.1 worker counts change for most non-default combos. **Excel import** recognises the v1.9.1.200 workbook (fixes a shifted "Configure Management Domain" map that read the CA password into the CA template name) and imports the selected VCF version. **Ports & Protocols** refreshed (1694 flows) with a cumulative 9.1.2 bucket; NSX 5671/TCP (NSX RPC over AMQP — dropped from ports.broadcom.com) kept through a `SUPPLEMENTS` list in `tools/refresh_ports.mjs` and 9.1.2 as default upgrade target. **MCP**: `calculate_management_domain_sizing` exposes `workbookVersion` (default 9.1.2 — it was stripped by schema validation, so the MCP always sized with 9.1.0), version-aware component lookups, 9.1.2 in the ports tools.

- **v1.4.0** (2026-10-30) — Ports & Protocols *Upgrade from VCF 5.2* view: firewall flows to open, change or close when upgrading VCF 5.2 to 9.1 / 9.1.1, tagged New in 9.x / Changed (with the 5.2 flow it replaces) / Upgrade only (VCF Installer, legacy Log Insight migration, VCF Download Tool) / Needs review / Removed (with when to close it) / Unchanged. Matching on port + protocol + normalized endpoints across the 5.x → 9.x renames; internal / loopback and ICMP hidden by default; plan filter and configured values apply; "Before you upgrade" panel (paths, VCF Management Services / License Server IPs, 9.1 depot URLs, licensing, syslog, AD Global Catalog) with Broadcom sources; CSV export with status, 5.2 equivalent and action. New generated `core/ports-5x.js` (`tools/refresh_ports_legacy.mjs`, 1037 VCF 5.2 rows), `core/ports-upgrade.js` (loaded on demand), shared `tools/ports-api.mjs`, MCP tool `compare_ports_upgrade`, tests in `mcp/test/ports.test.js`.
- **v1.3.0** (2026-10-12) — Ports & Protocols refreshed from ports.broadcom.com: 1679 flows / 21 components (adds Identity Broker and VCF Operations Fleet Manager; up-to-date Avi Load Balancer and VMware vDefend flows), VCF version selector 9.0 / 9.1 / 9.1.1 (9.1.1 is cumulative over 9.1; Avi and vDefend apply to every version), "Only components in my plan" filter, release tooltips, CSV *VCF Versions* / *Releases* columns, more endpoints resolved by "Show my configured values" (VCF Installer, fleet management, VCF Management Services + IP range, VCFA, Identity Broker, Cloud Proxy, License Server, SFTP/NFS, DR, Cyber Recovery) and the NSX Manager Node 1 IP fix. New `tools/refresh_ports.mjs` regenerates `core/ports.js` from the tool's public JSON API (guards: aborts without writing on fetch errors, empty versions, missing Avi/vDefend or a > 20 % drop); metadata moved to `core/ports-meta.js`; MCP `search_ports_protocols` gains `vcfVersion`; new `mcp/test/ports.test.js`.
- **v1.2.1** (2026-10-09) — Fixed the Alpine console error "Cannot read properties of undefined (reading 'after')" raised whenever a select changed the visible field set: the As-Built DNS checklist `x-for` was keyed on the field *label*, which repeats across pages ("Host 1 FQDN" on Mgmt / WLD / Cluster) — duplicate keys break Alpine 3.14's keyed reorder. It is now keyed on the field key (and lists a field declared on two pages once); the VLAN-warning / IP-conflict / CIDR-overlap lists are keyed by index. Sizing regression tests (`mcp/test/scenarios.test.js` Scenarios 1-3, `tools/sizing_scenarios.md`) re-baselined: their expected values pre-dated v1.1.4 (58f28e5, workbook v1.9.1.004 lookup tables — vCenter disk tiers, SSP single `Include` tier, License Hub 725 GB) and Scenario 3 still used the removed SSP `Medium` tier; Scenario 1 now equals the 25-Jun-2026 workbook's own cached default results (Management Domain Sizing K33/L33/M33, R8, R15-R21). Calculator unchanged; Alpine stays pinned at 3.14.1 with SRI. **Primary Site Name** (duplicate of Region / Site Code) is now a read-only mirror of `deploymentRegion` — kept in the saved form, the JSON export (`globalSettings.siteName`) and the As-Built summary; saved / imported plans are migrated (empty Region takes the old Primary Site Name; if both differ, Region wins and a notice is shown).
- **v1.2.0** (2026-10-08) — Field feedback (Philippe Chéron, 29/09): **FQDN auto-proposal** from Region / Site Code + Instance + DNS Domain Name, workbook naming (`core/fqdn.js`), never overwrites typed values; **Deployment Scale** gains *vSAN stretched* and *vMSC (stretch all L2, KB 417356)*, plus *Number of Hosts* (and AZ2) driving the host rows shown and the ESXi FQDNs proposed; **Deploy Management Domain samples & DEMO realigned on the 25-Jun-2026 workbook** (ESX Mgmt 1111 / VM Mgmt 1110 were swapped, VCF Mgmt 1199, vMotion 1112, vSAN 1113, Host TEP 1114, Edge TEP 1119, uplinks 1117/1118, NSX VIP .71 / nodes .72-.74, vCenter .70, SDDC Manager `sfo-vcf01` .13, hosts `sfo01-m01-r01-esxNN` on 10.11.11.101+, DNS .4/.5, NTP ntp0/ntp1, VDS `vds01`, AZ2 overlay 1214, BGP ASNs 65101/65111); **Log Management** now asks what the 9.1 workbook asks (Installation Type, 1 FQDN, Node Size, Number Of Replicas 1-19 with per-size minimum, Cluster VIP IP) — per-replica FQDN/IP and HA mode removed; **VCF Management Services** gets the workbook *IP Range From / To* (`vcfSvcRangeStart/End`, exported as `vspClusterSpec.ipv4Pool`) separate from the runtime FQDN's own IP — that range and the **VCF Automation IP Range From / To** (`vcfAutoRangeStart/End`, replacing the 5 discrete pool fields) now live on **Deploy Management Domain** as in the workbook (J116–J123), with read-only reminders on Fleet Management Day-N — a range-size check (12 / VVF 10 + 6 Log Mgmt + 2/extra replica + 6 RTM, 30 recommended), the overlapping "Additional IP #1-3" removed, and VCFA/IdB/Ops samples aligned (`flt-auto01`, `flt-vcfa-sr01`, `flt-idb01`, `flt-ops01a`, VCFA range = 4 active + 1 spare); **Cloud Proxy merged** into a single *Cloud Proxy (VCF Operations Collector)* entry (workbook `sfo-cp01`, Installer `vcfOperationsCollectorSpec` unchanged) — the former separate Cloud Proxy section is gone; *Dedicated VCF Management Network* stays your choice, its help now says the workbook samples use a dedicated network (L46); saved/imported plans are migrated automatically (Cloud Proxy: a single filled value is kept, if both were filled the Collector wins and a notice is shown); **Import VCF Network Planner JSON** (`core/np-import.js`, mapping documented above); VCF Installer import now restores `vspClusterSpec`. Minor version bump because of the new import format and the migrated field keys.
- **v1.1.28** (2026-09-04) — Removed the Welcome page's stale "Version History" mini-table: it duplicated the About page's actively-maintained changelog with 2 old, unrelated workbook-revision entries under the same heading — confusing. The About page remains the single source of truth for release notes.
- **v1.1.27** (2026-09-04) — Fixed stale version/date on the Welcome page cartouche, made it a single source of truth: the Welcome page's hero banner had been stuck at "v1.1.12 · Updated July 13, 2026" since before this workbook-version-tracking work started — the topbar/About-page strings got bumped each release but this one didn't, since all three were separate hardcoded literals. Introduced reactive `appVersion`/`appUpdated` fields on the Alpine root state, bound via `x-text` in all three spots — a version bump now only needs updating one place.
- **v1.1.26** (2026-09-03) — Added 3 fields new to the 9.1.1 workbook: HCL pre-check toggles + Autogenerate Password: confirmed genuinely new (not reworded) by checking both sheets' exact row content — `Skip HCL Compatibility Disk Pre-Check` and `Allow Auto-Claim of HCL-Incompatible Disks` (in "Deploy Cluster" and "Deploy Workload Domain", next to the vSAN storage type selector), and `Autogenerate Password` (in "Deploy Fleet Management Day-N"'s Scale Options section). Added to `core/reference.js`'s `deploy-wld`, `deploy-cluster` and `fleet-day-n` pages, each gated to only show when VCF Version 9.1.1.0 is selected.
- **v1.1.25** (2026-09-03) — Flagged 4 sections that have no corresponding sheet in the 9.1.1 workbook: diffing the real 9.1.1 export against 9.1.0 sheet-by-sheet found 5 sheets present in 9.1.0 with zero trace anywhere in 9.1.1 — Active Directory Inputs, Cloud-Based Ransomware Recovery, Cross Cloud Mobility, Private AI Ready Infrastructure, and Public Reference Sheet (a pure computed recap with no app equivalent). Added a page-level `droppedInWorkbook` flag (`core/reference.js`) and an amber advisory banner (`pageMissingFromWorkbook()` in `index.html`) on the 4 corresponding app pages when VCF Version 9.1.1.0 is selected — fields stay fully usable, the banner just notes there's no official 9.1.1 worksheet backing them. The sizing calculator's own Cloud-Based Ransomware Recovery / HCX Connector constants are unaffected (identical between versions in "Static Reference Tables") — only the dedicated planning sheets are gone.
- **v1.1.24** (2026-09-03) — VCF Version is now selectable up front, and drives the Sizing calculator's default: the "VCF Version" field on the VCF & VVF Planning page (the first field of the first section) only ever offered `9.1.0.0`, even after 9.1.1 support landed elsewhere (Excel import in v1.1.22, Sizing calculator in v1.1.23). Added `9.1.1.0` as a second option. The Sizing page's Workbook Version selector now defaults from this global choice on load and whenever it changes (`syncSizingWorkbookVersion()` in `index.html`, called from `init()` and a `$watch('form.vcfVersion', ...)`), so picking 9.1.1.0 up front is the one decision that sets the Sizing calculator's tables correctly — its own selector still works as a local override afterwards.
- **v1.1.23** (2026-09-03) — Made the Management Domain Sizing calculator workbook-version-aware (9.1.0 vs 9.1.1): the built-in sizing calculator always used 9.1.0-calibrated constants, even though Broadcom changed several sizing tables in the 9.1.1 workbook — SSP retiered from a single "Include" tier to Medium/Large/XLarge (with a cheaper Licensing Hub), Cloud Proxy's Medium/Large merged into one "Standard" tier, VCF Operations for Networks gained XL/XXL tiers, and — most significantly — the VCF Services Runtime worker-node formula was replaced entirely: 9.1.0 sized worker nodes from a flat per-size table, 9.1.1 derives node count from a capacity model (a fixed per-instance platform-services baseline plus whichever of Log Management / Real-time Metrics are enabled, independently rounded for RAM and CPU, then taking the larger of the two). Added a **Workbook Version** selector to the Sizing page; `core/data.js` now keeps version-keyed lookup tables (`LT_TABLES['9.1.0']` / `['9.1.1']`) and `core/sizing.js` picks the right one, transcribed and cross-checked directly against the real 9.1.1 workbook's live Excel formulas (not just cached values — see `tools/sizing_scenarios.md` Scenario 8 for what's independently verified vs. formula-derived). `tools/check_lt_constants.py` now verifies both workbook versions.
- **v1.1.22** (2026-09-03) — Added support for the VCF 9.1.1 Planning & Preparation Workbook: Excel import only understood the 9.1.0 workbook's cell layout — dropping in a 9.1.1 export (`v1.9.1.101`) silently imported wrong or blank values, because VMware re-flowed the "Deploy Management Domain" sheet (new IPv6 gateway rows, per-host FQDN rows, a "VCF Automation" section, and more), shifting every mapped field by a different amount rather than a constant offset. `core/excel-import.js` now keeps a separate, independently-calibrated cell map per workbook version family (`IMPORT_MAPS['9.1.0']` / `IMPORT_MAPS['9.1.1']`) and picks the right one automatically from the release number already read off the workbook's own "Version History" sheet — no version picker needed. The Excel Import Report now also shows which field map was used, so a misdetected version is visible immediately rather than producing a silent bad import.
- **v1.1.21** (2026-08-31) — Fixed missing ESXi credentials block in exported hostSpecs: the ESXi root password wasn't appearing in the export at all — `buildHostSpecs()` only attached a `credentials` block when **Skip ESXi SSL Thumbprint Validation** was set to Exclude, on the assumption (documented in the field's own notes) that skipping thumbprint validation meant credentials weren't needed either. That's backwards from what VCF Installer actually wants — the reference export (`Examples/VCF-site1.json`) includes a `credentials` block on every host regardless, and doesn't even set this flag. Host credentials are now always included whenever a password is available, independent of the thumbprint-validation toggle (which only ever controlled thumbprint checking, not credentials).
- **v1.1.20** (2026-08-31) — Fixed generated passwords rejected by VCF Installer's character whitelist: VCF Installer rejected passwords produced by the "🎲 Generate Passwords" button (added in v1.1.17) for NSX Root, VSP system user, and VCF Operations Admin with "Password must contain only letters, numbers and the following special characters" — the generator's special-character pool (`!@#$%^-_`) included `%`, `-`, and `_`, none of which are on VCF Installer's actual whitelists, and was missing `*` which every field accepts. The pool is now `!@#$^*` — the intersection of every whitelist seen so far — so generated passwords are valid everywhere the button is used. Any password generated before this fix should be regenerated with the 🎲 button before re-exporting.
- **v1.1.19** (2026-08-31) — Fixed missing VCF Operations root user password: VCF Installer rejected the export with "Root user password missing for VCF Operations". Each node in `vcfOperationsSpec.nodes[]` needs its own `rootUserPassword` — a separate OS-level credential from the `adminUserPassword` (UI login) already fixed in v1.1.17 — but no form field existed for it and `buildVcfOperationsSpec()` never set it. Added a new **Root User Password** field, applied to every VCF Operations node (Primary/Replica/Data share one root credential from the appliance template).
- **v1.1.18** (2026-08-31) — Fixed SDDC Manager password gating + added a password reveal toggle: another real VCF Installer import failed with "SDDC Manager Local User Password must be at least 12 characters", "SDDC Manager root User Password must be at least 15 characters", and "SDDC Manager vcf User Password must be at least 15 characters" — the v1.1.17 fix wired these fields into the export correctly, but the **Admin Password** and **Root Password** fields were still hidden (and therefore unfillable) whenever SDDC Manager Location was set to "External deployment", on the assumption that mode didn't need them. The real installer proves that assumption wrong — both fields are now always visible and required, regardless of SDDC Manager Location. Also added a **👁 show/hide toggle** next to every password field in the data-entry form, so a typed or 🎲-generated password can actually be read back — previously there was no way to see what value a field held. The As-Built recap page still masks passwords as •••••••• by design.
- **v1.1.17** (2026-08-31) — VCF Installer JSON export: wired up remaining Day-0 appliance passwords + password generator button: following the v1.1.16 fix, auditing NSX turned up the same bug in three more places: `nsxtAdminPassword`/`nsxtAuditPassword`/`rootNsxtManagerPassword` (NSX Manager), `rootPassword`/`sshPassword`/`localUserPassword` (SDDC Manager), `adminUserSsoPassword` (vCenter SSO), and `adminUserPassword` (VCF Operations) all had a form field the user could fill in, but no builder ever read it — the value was silently dropped from the export. All four are now wired in and required regardless of the "Auto-generate passwords" toggle, matching the same Day-0 reasoning as the vCenter root / VSP fix. Added a new **NSX Manager Root Password** field (the schema needed it and no field existed for it). Also added a **🎲 Generate Passwords** button to every section that has password fields — one click fills any empty password field in that section with a random 16-character value guaranteed to contain uppercase, lowercase, digits and special characters with no 3+ repeated characters, satisfying every length/complexity rule in the app without ever overwriting a password already typed.
- **v1.1.16** (2026-08-31) — VCF Installer JSON export: fixed vCenter root / VSP-Cloud Proxy password validation errors: a real VCF Installer import failed with "vCenter Server root password must be between 8 and 20 characters", "VCF Cloud Proxy password must be at least 15 characters", and "VSP password must be at least 15 characters". `buildVcenterSpec()` and `buildVspClusterSpec()` in `index.html` were sending an empty string for `rootVcenterPassword` and `vspClusterSpec.systemUserPassword` whenever "Auto-generate passwords" was selected, on the assumption VCF Installer would generate them at bring-up — it doesn't, for these two fields, since there is no live orchestrator yet to do so before the fleet exists. The **vCenter Root Password** field is now always required (no longer hidden behind the auto-generate toggle), and the existing but previously unused **VSP / Cloud Proxy System User Password** field (`vcfMgmtSvcSshPw`, renamed from "SSH Password") is now wired into the export and made required too. Pre-export validation warns if either is left blank.
- **v1.1.15** (2026-08-30) — VCF Installer JSON export: fixed missing VCF Management Services / License Server / Identity Broker: a real VCF Installer import surfaced 4 errors — missing VCF Management Services IP pool range, Cloud Proxy appliance FQDN, License Server FQDN, and Identity Broker FQDN — even though the form already collected all of that data. `buildVcfInstallerSpec()` in `index.html` simply never read it: **vspClusterSpec**, **licenseServerSpec**, **vidbSpec**, and the **fleetLcmSpec / sddcLcmSpec / fleetDepotSpec / telemetryAcceptorSpec / saltSpec / saltRaasSpec** blocks are now built and included. Added a new **VCF Services Runtime IP Range End** field (the pool needed a start *and* end address; only the start existed). Also added a **VCF Operations Remote Collector** section (on by default, toggle to exclude) producing `vcfOperationsCollectorSpec`, and an **ESXi Root Password** mode toggle — Same for all hosts (unchanged default) vs. Different per host, with 16 new per-host password fields (`m01Host{1-16}Pw`) feeding `buildHostSpecs()`. Pre-export validation now warns if any of these required fields are missing, instead of only failing inside VCF Installer.
- **v1.1.14** (2026-07-23) — Workload Domain NSX Manager sizing: independent Shared/Dedicated model: analysis of the official workbook's "Management Domain Sizing" sheet (`sizing_w0N_nsxt_model` / `sizing_w0N_nsxt_appliance_size`, rows 44-78) showed each Workload Domain has its own independent NSX Manager configuration — **Shared / Dedicated - Single Node / Dedicated - HA Cluster** model and **Small/Medium/Large/XLarge** appliance size, defaulting to Dedicated - HA Cluster / Large — entirely decoupled from the Management Domain's own NSX Manager toggle. `core/sizing.js`'s `wldPerDomain()` previously hardcoded every Workload Domain to 3× NSX Manager Small, gated on the Management Domain's `nsx_manager` toggle instead of a per-WLD choice. A new `wldNsxPerDomain()` helper implements the correct per-WLD Shared(=0 nodes)/Dedicated-Single(=1)/Dedicated-HA(=3) logic, exposed via new **WLD NSX Manager Model** and **Size** selectors, with the sizing breakdown now showing separate "Workload Domain vCenter" and "Workload Domain NSX Manager" rows (previously one combined, harder-to-audit row). New regression scenarios added in `mcp/test/scenarios.test.js` covering all three NSX models.
- **v1.1.13** (2026-07-23) — Workload Domains now count fully — and visibly — toward the sizing totals: a user reported the Management Domain Sizing totals seemed to include something they couldn't see or adjust in detail. The **Workload Domains** count was already adding its per-domain vCenter + NSX Manager **vCPU and RAM** to the totals, but **never added disk** (the lookup data existed in `core/data.js` and was simply unused by `calcRawDisk()`), and had **no line item** in `sizingBreakdown()` — so it silently moved the totals with zero explanation. `core/sizing.js` gained a shared `wldPerDomain()` helper, disk is now included in the calculation, a dedicated "Workload Domain vCenter/NSX" row appears in the breakdown table once the count is above zero, and a new **WLD vCenter Size** selector (previously hardcoded to Small) lets you match it to your actual deployment. Also relabeled the **Cloud Proxy** breakdown row to **"VCF Operations — Cloud Proxy"** for consistency with the other VCF Operations rows. New regression coverage added in `mcp/test/scenarios.test.js`.
- **v1.1.12** (2026-07-13) — Fixed Excel Workbook import — was writing wrong values into the form: testing against a real Broadcom workbook export revealed the Excel import (introduced in v1.1.9) was writing **incorrect values** into several fields — its mapping targeted the wrong column on "Deploy Management Domain" (D instead of the real "Your Value" column, L), and several "Configure Management Domain" fields pointed at a "Select Option / Feature / Final Result" summary table instead of real input cells, producing garbage (e.g. `supervisorCidr = "Microsoft"`). `core/excel-import.js`'s `EXCEL_IMPORT_MAP` has been rebuilt with ~45 cell coordinates verified directly against a real workbook export (label + sample value checked per cell, cross-tested against both a blank and a filled-in copy); unverifiable fields (SFTP/CA toggles, NSX connectivity, vSphere Supervisor, a few workbook-only concepts) were removed rather than left as guesses. The workbook's combined "Gateway (CIDR notation)" cell is now correctly split into the form's separate Gateway/CIDR fields, and the detected workbook version is read defensively from the "Version History" sheet's header row rather than a fixed cell.
- **v1.1.11** (2026-07-13) — Higher CPU oversubscription ratios (up to 4:1): the **CPU Oversubscription** selector on the Management Domain Sizing page now offers 1:1 / 2:1 / 3:1 / 4:1, replacing the previous 1:1 / 1.5:1 / 2:1 range, per the workbook v1.9.1.005 changelog ("Added additional CPU oversubscription rates in the Management Domain Sizing Tab") — a systematic re-audit of all 27 sheets' data validations (following up on v1.1.10's diff, which had only compared validations on 2 of the 27 sheets) confirmed this was the only validation-list change in the new workbook revision. Memory Oversubscription, a separate field in the workbook, is unchanged and remains outside this calculator's scope.
- **v1.1.10** (2026-07-13) — Aligned with workbook v1.9.1.005 (25 June 2026): Broadcom's 25 June revision changes only one sizing value versus the prior v1.9.1.004 baseline — **VCF Automation** disk per node corrected (Small 717 → 600 GB, Medium 334 → 900 GB, Large 430 → 1200 GB, verified directly against both workbook revisions, no column/tier inversion). No other lookup table, sheet, or validation list changed. `tools/check_lt_constants.py` now points at the v1.9.1.005 file and gained a dedicated `vcfa` check (the VCF Automation CPU/RAM/Disk table existed in `core/data.js` but wasn't previously cross-checked against the workbook).
- **v1.1.9** (2026-07-13) — Import Excel Workbook (first iteration, unverified cell mapping): a new **Import Excel Workbook** entry in the topbar **Import ▾** menu opens a file picker for the official Broadcom "VCF 9.1 Planning & Preparation Workbook" `.xlsx` file and parses it **entirely client-side** using [SheetJS](https://sheetjs.com/) (loaded from CDN with a Subresource Integrity hash, same pattern as Alpine.js/Tailwind) — the imported file never leaves the browser, consistent with the app's existing "zero network requests containing your data" guarantee. Recognized cells are mapped to form fields via a new `EXCEL_IMPORT_MAP` in `core/excel-import.js` and pre-fill the form; a post-import report panel then lists **applied**, **ignored**, and **ambiguous** fields so the result can be checked before trusting it. ⚠️ This first version's cell→field mapping is a best-effort draft that has **not** been calibrated against a real copy of the workbook (the official `.xlsx` is gitignored and never shipped with this repo) — always review the post-import report and cross-check imported values manually; the mapping will be refined incrementally as it gets validated against real workbook files (see `core/excel-import.js` and the Development section below).
- **v1.1.8** (2026-07-13) — Auto-generate-password toggles, per-portgroup VDS config & Feedback button: the vCenter Management Domain, NSX Edge and Workload Domain password fields gain dedicated **Auto-Generate Password** toggles (`autoGenPw` / `nsxEdgeAutoGenPw` / `wldAutoGenPw`), replacing the static "AUTO-GENERATED" placeholder with an explicit Selected/Unselected control that conditionally reveals the password field and omits the root vCenter password from the VCF Installer JSON export when auto-generation is selected. The Distributed Switch pages gain a **per-portgroup configuration** (name, load balancing, Active/Standby uplink assignment for ESX Mgmt, VM Mgmt, VCF Mgmt, vMotion, vSAN and NFS traffic, plus the NSX overlay portgroup) and MTU/LAG/physical NIC uplink fields for the Primary/Secondary/Tertiary VDS sections. A new **Feedback** button in the topbar (all pages) opens a pre-filled GitHub issue (app version, current page, browser user-agent) in a new tab — no data leaves the browser without the user's explicit submission on GitHub. Contributed by Paul van Dieen (ITQ; password toggles & portgroup config).
- **v1.1.7** (2026-07-10) — EVC Mode moved to day-2, aligned with vSphere 9.0 baselines: the EVC Mode field moved from the Deploy Management Domain "Cluster & Scale Options" to a new **vSphere Cluster Settings** section on the **Configure Management Domain** page — the VCF 9.x Installer offers no EVC selection during bring-up (verified against a real 9.1 deployment); EVC is applied post-deployment in vCenter (cluster → Configure → VMware EVC). The option list was rebuilt to the actual vCenter 9.0 baseline names: **Custom** (new in vSphere 9.0), Intel "Skylake" through "Granite Rapids" Generation, and AMD "Zen" (Naples) through "Zen 5" (Turin) Generation, replacing the previous list (old Intel microarchs, "AMD EPYC Rome/Milan/Genoa" naming). Intel baselines older than Skylake were dropped since those CPU families are discontinued in ESX 9.x; Skylake-SP itself was restored as supported (software support only) in the Broadcom Compatibility Guide on July 7, 2026. The form key (`evcMode`) is unchanged, so saved plans keep their value. Contributed by Paul van Dieen (ITQ).
- **v1.1.5** (2026-06-23) — ITQ brand redesign: ported the visual layer of the claude.ai/design redesign onto `index.html` while keeping all logic and reference data in `core/` (the single source of truth shared with the MCP server) — new ITQ navy palette, Metropolis + Titillium fonts under `assets/fonts/`, a restyled top bar/sidebar, and an ITQ ↔ VMware brand toggle (heart button / `Shift+B`, persisted in `localStorage`). Emoji nav/page icons are now rendered as inline SVGs via a new `iconSvg()` helper; no nav data or `core/` files changed. Contributed by Florian Casse (ITQ).
- **v1.1.4** (2026-06-17) — Aligned with workbook v1.9.1.004 (15 June 2026), credit contributors: recalibrated vCenter disk tiers; the Supervisor Service Platform (SSP) moved from a Medium/Large/X-Large tier model to a fixed Excluded/Include toggle (8 nodes / 96 vCPU / 350 GB RAM / 3867 GB disk); License Hub disk corrected to 725 GB. VCF Operations/Automation deployment is now a single API-only select (Exclude / Deploy VCF Operations and Automation / Deploy VCF Automation), replacing the old independent Include/Exclude toggles, plus a new "Deploy Deferred Components (API-only)" section referencing the official VCF.JSONGenerator PowerShell module. `tools/check_lt_constants.py` now points at the new workbook and validates `vcenter_disk_tiers`. The About page now credits Florian Casse (MCP server & core refactor) and ITQ.
- **v1.1.3** (2026-06-12) — FQDN/IP prerequisites aligned with the VCF 9.1 "Components FQDNs and IP Addresses", "VCF Management Services in the First VCF Instance Model", "VCF Automation Network Design Options" and "VCF Operations for Logs Deployment Models" docs: **Log Management** now reflects 1 FQDN with all IPs (6 initial + 2 per additional replica) drawn from the VCF Services Runtime IP block rather than separate Management VM Network / Fleet VLAN addresses — sample IPs moved from `10.11.10.x` to the `10.11.99.x` Runtime range, and the former "Load Balancer / Cluster VIP" fields are now an optional additional VIP on the same Integrated Load Balancer. **VCF Management Services** gains a clarified description/notes: the VCF Services Runtime IP block must sit on the VCF Management Network with a minimum of 12 IPs (/28) and up to 30 IPs (/27) recommended for Day-N scale-out (Log Management replicas, Real-time Metrics, etc.), and License Server is now explicitly called out as having its own FQDN/IP on the VCF Management Network, separate from the VCF Management Services FQDN set (Fleet Components, Instance Components, VCF Services Runtime, Identity Broker). **Identity Broker** gains a note that its single FQDN is one of the required First VCF Instance Day-0 FQDNs alongside that set. **VCF Automation** gains a new "Dedicated VCF Services Runtime FQDN/IP" pair (1 FQDN, separate from the fleet-level VCF Services Runtime), and its 5-address node IP pool notes are corrected to the documented /29 model — 3 IPs assigned to the VCF Automation 9.1 nodes plus 2 buffer IPs for redeploy/rolling updates, on the VM management network by default or a dedicated VLAN via the fleet lifecycle API. All newly-documented FQDN fields gain a "Do not use capital letters in the FQDN (lowercase only)" note.
- **v1.1.2** (2026-06-12) — Audit fixes (sizing formulas & validation lists): a multi-pass audit against the Excel workbook fixed the residual divergences. Sizing: Log Management now follows the workbook's row-26 formula (new "Log Management Replicas" input — min 1 Small / 3 Medium-Large, Large deploys 2 nodes per replica, CPU/RAM per node from the VCFMS worker tier, disk = replicas × 575 GB) and gains the missing Large size, replacing the previous flat estimates and the separate "Log Management Replicas" toggle; VCF Automation consolidated into a single component computed from the per-node VCFA table × node count (×1 Small / ×3 Medium-Large); Real-time Metrics scales with the Instance Profile Size (×2 nodes, ×3 for Large); Identity Broker counts only its disk (the workbook excludes its CPU/RAM from every total); Software Depot disk corrected from 0 to 1500 GB; the minimum host count now applies the workbook's 3-host vSAN quorum floor even for Simple deployments. Validation lists: Deploy Cluster Teaming Policy gains "Route Based on Physical NIC Load", certificate Key Size fields gain 3072, Supervisor Control Plane Size gains XLarge, Log Management Size gains Large, management-domain vSAN FTT restricted to 1-2, and the "NSX Connectivity Type" / "Transit Gateway Type" casing corrected to match each field's actual workbook validation list (the v1.1.1 change had matched the wrong cells). `tools/sizing_scenarios.md` scenarios 2-3 updated to the corrected expected values; `tools/check_lt_constants.py` still passes.
- **v1.1.1** (2026-06-12) — Sizing calculator aligned with the Excel workbook: the Management Domain Sizing lookup tables and formulas were re-verified line-by-line against `vcf-9.1-planning-and-preparation-workbook-updated.xlsx` ("Static Reference Tables" and "Management Domain Sizing" sheets) and corrected where they had drifted — SDDC Manager RAM (8 → 16 GB), NSX Manager (added Extra-Small tier, corrected XLarge), NSX Edge/VNA disk sizes (→ 200 GB) and VNA CPU/RAM, VCF Operations CPU/RAM/disk, AVI Load Balancer Large/Extra-Large, Cloud Proxy tiers (renamed "Standard" → "Medium", added "Large"), and a full rework of vDefend SSP into cluster-aggregate values plus a separate "vDefend/AVI Licensing Hub" add-on. VCF Services Runtime (VCFMS) control/worker node sizing is now computed from node-count tables driven by Instance Profile Size, Cluster Model, and a new "VCF Services Instance Model" selector (First Instance / Additional Instance), matching the Excel's per-node × node-count + extra-disk formula. The disk-sizing chain (Required Hosts, Total Storage Required, Disk per Host) now follows the Excel's exact order of operations (interim total → FTT1 redundancy → ops reserve → growth, with a floating-point-safe `ROUNDUP`), and Subnet Mask options now cover the full /32-/0 range (33 entries, was 24). New sizing components: VRMS, SRM, Health Reporting and Monitoring (HVM), Cloud-Based Ransomware Recovery, and HCX Connector, plus Identity Broker / VCF Operations for Networks / VCF Operations for Networks Collector upgraded from single-size placeholders to full size-tier tables. Minor validation fixes: added the "Route Based on Physical NIC Load" Teaming Policy option and corrected "NSX Connectivity Type" casing. New `tools/check_lt_constants.py` script and `tools/sizing_scenarios.md` allow re-verifying these lookup tables and formulas against the Excel workbook in the future.
- **v1.1.0** (2026-06-11) — DEMO data, AD toggle, Log Management replicas & navigation improvements: a new "🧪 DEMO" topbar button instantly fills every Management Domain field (Planning, Deploy Management Domain, vCenter, SDDC Manager, a 3-node NSX Manager cluster, and a 2-node NSX Edge cluster) with a consistent example based on a 4-node vSAN-ESA cluster, with a confirmation prompt before overwriting existing values. The Active Directory / LDAP page gains an "Include/Exclude" toggle (default Exclude, consistent with the AVI/NSX Edge/VCF Operations toggles) that hides the detailed AD inputs until needed. Log Management (VCF Management Services / Fleet Management Day-N) gains an HA Mode selector with dedicated replica node and load balancer/cluster VIP FQDN/IP fields for "HA Cluster" mode. VCF Management Services adds 3 spare "Additional IP" fields for fleet-level scale-out. Fleet MTU now defaults to 1500 (was 9000). All password fields default to "AUTO-GENERATED" as a uniform placeholder convention. Navigation: a persistent "🔌 Ports" topbar button and an As-Built page callout banner link directly to the Ports & Protocols reference, which also gains a "Group by: By Component / By Category" toggle organizing the 19 components into 5 functional categories (Core Infrastructure, Fleet Management & Operations, Automation & Security, Recovery & Disaster Recovery, Private AI); within "By Category", each category is further sub-divided into collapsible per-component groups.
- **v1.0.9** (2026-06-11) — Live ports matrix & security hardening: the Ports & Protocols page gains a "Show my configured values" toggle that resolves each row's generic Source/Destination role (vCenter, ESXi hosts, NSX Manager/Edges, SDDC Manager, VCF Operations, AD, DNS/NTP, AVI, HCX, VCF Automation, VCF Operations for Networks, Log Management, vSAN Witness, Identity Broker) to the FQDN/IP you actually configured, with matching "Resolved Source/Destination" columns in the CSV export — turning the reference matrix into an as-built firewall rule list. Security: Alpine.js and @alpinejs/collapse CDN scripts are pinned to v3.14.1 with Subresource Integrity (SRI) hashes; added a "Privacy & Data Handling" section to the About page and README.
- **v1.0.8** (2026-06-11) — Ports & Protocols reference page: new "🔌 Ports & Protocols" page (Reference section) with a searchable, filterable matrix of 1083 port/protocol entries across all 19 VCF 9.1 components, sourced from Broadcom's official [Ports and Protocols Tool](https://ports.broadcom.com/). Browse grouped by component (collapsible groups), or filter by free-text search, traffic direction (Inbound/Outbound/Bidirectional/Unspecified), and component, with a "Show 100 more" pager. Includes a dedicated CSV export of the filtered rows for firewall rule planning. Reference-only — not part of the VCF Installer JSON export or As-Built report.
- **v1.0.7** (2026-06-11) — Aligned with workbook v1.9.1.002 & Advanced Sizer: the Management Domain Sizing calculator gains a vCenter Storage Size selector (Default/Large/XLarge), an NSX Manager Model selector (Mandatory - Single Node ×1 / Mandatory - HA Cluster ×3, replacing the previous hardcoded ×3), and a Cloud Proxy Small/Standard size tier; corrected VCF Automation (VCFA) sizing values to match the workbook's Static Reference Tables; vCenter Server appliance size default changed from Small to Medium; Workload Domain count now supports up to 35; the Configure Workload Domain page adds a WLD Edge HA Mode field (Active-Active / Active-Standby); and Fleet Management Day-N IP samples were renumbered from `10.11.10.x` to `10.11.99.x` to avoid overlap with Management Domain addressing.
- **v1.0.6** (2026-06-10) — Removed Share & Print: the "🔗 Share" (URL-hash state encoding) and "🖨 Print" (browser print / PDF) toolbar buttons have been removed, along with the As-Built page's print button and the on-load URL-hash restore logic, to simplify the toolbar and avoid the size limits and staleness issues of hash-encoded state. Export JSON / Import JSON remain the supported way to back up, share, and restore your configuration, and Markdown / CSV exports remain available for As-Built reporting.
- **v1.0.5** (2026-06-10) — Import "VCF Installer Ready JSON": new "⬆ JSON VCF Installer ready" / "⬆ Import VCF Installer JSON" buttons (topbar and As-Built page) perform a best-effort reverse-import of a `SddcSpec`-shaped JSON (companion to the v1.0.3 export), restoring DNS, NTP, ESXi host FQDNs, network specs, vCenter, cluster, datastore, distributed switch names/MTUs, NSX Manager, VCF Operations, and SDDC Manager fields. A post-import summary flags items that cannot be restored from the spec (host/vCenter/NSX/VCF Operations management IPs, most passwords, the distributed switch profile/uplinks/LACP) for manual review.
- **v1.0.4** (2026-06-10) — VCF Management Services fields: new "VCF Management Services" section on the Fleet Management Day-N page covers Fleet Components FQDN/IP, Instance Components FQDN/IP, VCF Services Runtime FQDN/IP, License Server FQDN/IP, and a shared SSH password for the vmware-system-user account, matching the workbook's "VCF Management services" block. Informational/IPAM only — not part of the VCF Installer JSON export.
- **v1.0.3** (2026-06-10) — VCF Installer JSON export: new "🚀 Installer" / "🚀 VCF Installer JSON" buttons export a `SddcSpec`-shaped JSON matching the VCF 9.1 Installer's `POST /v1/sddcs` payload (DNS, NTP, hosts, network specs, vCenter, cluster, datastore, distributed switches, NSX Manager, VCF Operations, SDDC Manager), built from the current form. Adds a "VCF Installer Export Settings" section (VCF Instance Name, SDDC ID, CEIP, ESXi SSL thumbprint validation). vSphere Supervisor and Fleet/SDDC LCM bootstrap options are not yet covered — review the output against official documentation before use.
- **v1.0.2** (2026-06-10) — Storage type consistency & custom VDS NICs: the Management Domain Sizing "Storage Type" selector now matches "Principal Storage Type" (vSAN-ESA, vSAN-OSA, VMFS on Fibre Channel (FC), NFSv3) and the two stay in sync. The vSAN network segment and "vSAN Datastore Name" are no longer mandatory when FC or NFSv3 is selected. The Distributed Switch Profile now supports up to 10 NIC uplinks for "Custom Switch Configuration".
- **v1.0.1** (2026-06-10) — Bug fix: Include/Exclude toggle fields (Use Proxy, Deploy Cloud Proxy, vSAN Stretched Cluster, Supervisor, Identity Broker, VCF Automation/Logs/Operations for Networks, Site Protection & DR, Cyber Recovery, Ransomware Recovery, Cross Cloud Mobility, Private AI, etc.) now initialize to their documented default value, so the displayed label and the visibility of dependent fields are consistent from the start. Previously some toggles required an Include → Exclude → Include click sequence before their fill-in fields would appear.

---

## Contributors

- **Leonardo Coscia** — creator, sizing calculator & workbook conversion
- **Florian Casse** (ITQ) — MCP server, `core/` shared-module refactor, ITQ brand redesign

---

## Disclaimer

This is a community tool and is not affiliated with or endorsed by Broadcom. Always verify all configuration values against the official [VMware Cloud Foundation 9.1 documentation](https://docs.vmware.com/en/VMware-Cloud-Foundation/) before deployment. The sizing calculator results are estimates — consult VMware's official sizing tools for production deployments.

---

*VCF 9.1 Web Planner · 2026*
