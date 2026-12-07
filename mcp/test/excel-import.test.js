// Excel import (core/excel-import.js): workbook-version detection + per-version cell maps.
// Run: node --test mcp/test/excel-import.test.js
//
// The synthetic cases always run. The real-workbook case runs only when both the
// gitignored Broadcom workbook sits at the repo root and a SheetJS build is available:
//   VCF_XLSX_MODULE=/path/to/node_modules/xlsx/xlsx.mjs node --test mcp/test/excel-import.test.js
// (SheetJS is not a dependency of this repo — install it outside, e.g. in a scratch dir.)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { join, dirname } from 'node:path'
import { IMPORT_MAPS, applyExcelWorkbook, resolveMapVersion } from '../../core/excel-import.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const WB_912 = join(ROOT, 'vcf-9.1.1-9.1.2-planning-and-preparation-workbook.xlsx')

test('resolveMapVersion: v1.9.1.0xx → 9.1.0, v1.9.1.1xx → 9.1.1, v1.9.1.2xx → 9.1.2', () => {
  assert.equal(resolveMapVersion('v1.9.1.005 (June-25-2026)'), '9.1.0')
  assert.equal(resolveMapVersion('v1.9.1.101 (August-28-2026)'), '9.1.1')
  assert.equal(resolveMapVersion('v1.9.1.200 (November-24-2026)'), '9.1.2')
  assert.equal(resolveMapVersion('v1.9.1.201'), '9.1.2')
  assert.equal(resolveMapVersion(null), null)
})

test('9.1.2 map: Configure Management Domain shifted by the "Deploy HCX" row, Deploy Management Domain = 9.1.1', () => {
  const cell = (ver, sheet, key) => IMPORT_MAPS[ver][sheet].find(e => e.key === key || e.gatewayKey === key).cell
  const shifted = { sftpHost: 'D23', sftpPort: 'D24', sftpPath: 'D28', caFqdn: 'D35', caAdminUser: 'D36', caTemplate: 'D47',
    caOrg: 'D61', caOrgUnit: 'D62', caCountry: 'D63', caState: 'D64', caLocality: 'D65', certKeySize: 'D67' }
  for (const [key, addr] of Object.entries(shifted)) assert.equal(cell('9.1.2', 'Configure Management Domain', key), addr, key)
  assert.equal(cell('9.1.1', 'Configure Management Domain', 'caTemplate'), 'D46', '9.1.1 map unchanged')
  assert.deepEqual(IMPORT_MAPS['9.1.2']['Deploy Management Domain'], IMPORT_MAPS['9.1.1']['Deploy Management Domain'])
})

// Minimal SheetJS-shaped workbook: Version History header + a few cells.
function fakeWorkbook(version, cells) {
  const Sheets = { 'Version History': { '!ref': 'A1:D10', B7: { v: 'Version' }, B8: { v: version }, C8: { v: 'November-24-2026' } } }
  for (const [sheet, kv] of Object.entries(cells)) {
    Sheets[sheet] = Sheets[sheet] || {}
    for (const [addr, v] of Object.entries(kv)) Sheets[sheet][addr] = { v }
  }
  return { SheetNames: Object.keys(Sheets), Sheets }
}

test('a v1.9.1.200 workbook reads caTemplate from D47 (not the CA password in D46) and the VCF version from J16', () => {
  const wb = fakeWorkbook('v1.9.1.200', {
    'Configure Management Domain': { D22: '', D23: '20.10.5.10', D46: 'VMw@re1!VMw@re1!', D47: 'VMware' },
    'VCF & VVF Planning': { J16: '9.1.2.0' },
  })
  const form = {}
  const report = applyExcelWorkbook(wb, form)
  assert.equal(report.mapVersion, '9.1.2')
  assert.equal(form.caTemplate, 'VMware')
  assert.equal(form.sftpHost, '20.10.5.10')
  assert.equal(form.vcfVersion, '9.1.2.0')
})

test('the VCF version cell is skipped when it holds the workbook placeholder', () => {
  const form = { vcfVersion: '9.1.1.0' }
  const report = applyExcelWorkbook(fakeWorkbook('v1.9.1.200', { 'VCF & VVF Planning': { J16: 'No Version Selected' } }), form)
  assert.equal(form.vcfVersion, '9.1.1.0')
  assert.ok(report.skipped.some(s => s.key === 'vcfVersion'))
})

const XLSX_MODULE = process.env.VCF_XLSX_MODULE
test('real v1.9.1.200 workbook import matches its own cells', { skip: !(XLSX_MODULE && existsSync(WB_912)) && 'needs VCF_XLSX_MODULE + the gitignored workbook' }, async () => {
  const XLSX = await import(pathToFileURL(XLSX_MODULE).href)
  const wb = (XLSX.read || XLSX.default.read)(readFileSync(WB_912), { type: 'buffer' })
  // Broadcom ships the workbook blank ("Your Value" columns empty or "Value Missing"):
  // fill it with its own sample column (C → D on Configure Management Domain, K → L on
  // Deploy Management Domain), the way a user would, then import.
  const fill = (sheet, from, to, r0, r1) => {
    const ws = wb.Sheets[sheet]
    for (let r = r0; r <= r1; r++) if (ws[from + r] && ws[from + r].v !== '') ws[to + r] = { t: 's', v: String(ws[from + r].v) }
  }
  fill('Configure Management Domain', 'C', 'D', 20, 80)
  fill('Deploy Management Domain', 'K', 'L', 60, 400)
  const form = {}
  const report = applyExcelWorkbook(wb, form)
  assert.equal(report.mapVersion, '9.1.2')
  const cmd = wb.Sheets['Configure Management Domain']
  assert.equal(form.caTemplate, String(cmd.D47.v).trim())
  assert.equal(form.caTemplate, 'VMware') // D46 is the CA password row
  assert.equal(form.sftpHost, String(cmd.D23.v).trim())
  assert.equal(form.sftpHost, '20.10.5.10')
  assert.equal(form.caFqdn, 'rpl-ad01.rainpole.io')
  assert.equal(form.caOrg, 'Rainpole')
  assert.equal(form.caOrgUnit, 'IT')
  assert.equal(form.certKeySize, '4096')
  assert.equal(form.vcfVersion, '9.1.2.0')
  assert.equal(form.vcMgmtFqdn, 'sfo-m01-vc01.sfo.rainpole.io')
  assert.equal(form.nsxVipFqdn, 'sfo-m01-nsx01.sfo.rainpole.io')
})
