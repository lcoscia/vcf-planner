// MCP sizing tools honour workbookVersion (it used to be missing from the input schema, so
// the SDK's Zod validation stripped it and every call was sized with the 9.1.0 tables).
// Needs the MCP deps (cd mcp && npm ci) — skipped otherwise.
import { test } from 'node:test'
import assert from 'node:assert/strict'

async function load(t) {
  let registerTools, z
  try {
    ({ registerTools } = await import('../tools.js'))
    ;({ z } = await import('zod'))
  } catch { t.skip('MCP deps not installed (cd mcp && npm ci)'); return null }
  const handlers = {}, defs = {}
  registerTools({ registerTool: (name, def, fn) => { handlers[name] = fn; defs[name] = def } })
  return { handlers, defs, z }
}

test('calculate_management_domain_sizing: workbookVersion survives schema validation, defaults to 9.1.2', async (t) => {
  const m = await load(t); if (!m) return
  const { handlers, defs, z } = m
  const schema = z.object(defs.calculate_management_domain_sizing.inputSchema)
  assert.equal(schema.parse({ workbookVersion: '9.1.1' }).workbookVersion, '9.1.1')
  assert.throws(() => schema.parse({ workbookVersion: '9.2' }))
  const call = async args => JSON.parse((await handlers.calculate_management_domain_sizing(schema.parse(args))).content[0].text)
  // Defaults = the workbook default state → 9.1.2 cached values (Scenario 9)
  const def = await call({})
  assert.equal(def.input.workbookVersion, '9.1.2')
  assert.equal(def.result.rawCPU, 78)
  assert.equal(def.result.totalDisk, 16877)
  const v910 = await call({ workbookVersion: '9.1.0' })
  assert.equal(v910.result.rawCPU, 114) // Scenario 1
  // version-specific default tier for an enabled Cloud Proxy without an explicit size
  const cp = await call({ components: { cloud_proxy: true } })
  assert.equal(cp.input.compSizes.cloud_proxy, 'Standard')
})

test('lookup_component_specs / list_component_catalog are version-aware', async (t) => {
  const m = await load(t); if (!m) return
  const { handlers } = m
  const lookup = async args => JSON.parse((await handlers.lookup_component_specs(args)).content[0].text)
  assert.deepEqual((await lookup({ component_key: 'ssp' })).available_sizes, ['Excluded', 'Medium', 'Large', 'XLarge'])
  assert.deepEqual((await lookup({ component_key: 'ssp', workbookVersion: '9.1.0' })).available_sizes, ['Excluded', 'Include'])
  const cat = JSON.parse((await handlers.list_component_catalog({ workbookVersion: '9.1.0' })).content[0].text)
  assert.deepEqual(cat.catalog.find(c => c.key === 'vcfops_proxy').sizes, ['Small', 'Medium', 'Large'])
})
