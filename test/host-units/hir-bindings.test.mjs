import assert from "node:assert/strict";
import { test } from "node:test";
import { createModuleBindingViews, resolveModuleBinding, resolveModuleExport } from "../../packages/host/dist/ir-hir/index.js";
import { encodeBodyId, encodeDefId, encodeModuleId, encodePackageId, nodeId } from "../../packages/host/dist/ids/index.js";
import { lowerSingleCheckedModule, captureSingleModule, identifySingleModule, loadFrontFixture } from "./fixtures/front/checked-module.mjs";

const module = encodeModuleId({ package: encodePackageId("/bindings"), path: "source.ts" });
const owner = encodeDefId({ module, segments: [] });
const definition = encodeDefId({ module, segments: [{ name: "value", ordinal: 0 }] });
const another = encodeDefId({ module, segments: [{ name: "value", ordinal: 1 }] });
const body = encodeBodyId({ owner, role: "module", ordinal: 0 });
const item = node => ({ kind: "item", value: { owner, node: nodeId(node) } });
const executing = node => ({ kind: "body", value: { body, node: nodeId(node) } });
const available = value => ({ kind: "available", value });

function views(rows) {
  let reads = 0;
  const actual = createModuleBindingViews([rows]);
  return {
    reads: () => reads,
    bindingOf: occurrence => {
      reads += 1;
      return actual.bindingOf(occurrence);
    },
  };
}

test("qualified binding edges retain the complete declaration group and nearest occurrence order", () => {
  const first = item(1);
  const second = item(2);
  const third = executing(2);
  const target = { kind: "declarations", definitions: [definition, another] };
  const rows = views([
    { occurrence: first, target: available({ kind: "binding", occurrence: second }) },
    { occurrence: second, target: available({ kind: "binding", occurrence: third }) },
    { occurrence: third, target: available(target) },
  ]);
  const result = resolveModuleBinding(rows, structuredClone(first), "all");
  assert.equal(result.target.kind, "available");
  assert.equal(result.target.value === target, true);
  assert.deepEqual(result.aliases, [first, second, third]);
  assert.equal(result.cycle, null);
  assert.equal(rows.reads(), 3);
});

test("a captured declaration group opens only its paid terminal meaning", async () => {
  const { resolveAdmittedModuleBinding } = await import("../../packages/host/dist/ir-hir/index.js");
  const { accountFailure, chargeWork, chargeResultEntries } = await import("../../packages/host/dist/dataflow/index.js");
  const { InvocationAccount } = await import("../../packages/host/dist/dataflow/account.js");
  const { checkReachedProofCuts } = await import("./fixtures/dataflow-cuts.mjs");
  const fixture = await loadFrontFixture();
  const actual = fixture.checkedModulesOf({
    "main.ts": 'import { Signal } from "./library.js"; export function read(): Signal { return Signal; }',
    "library.ts": "export type Signal = boolean; export const Signal: boolean = true;",
  });
  const owner = actual.modules.find(row => row.module === fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts"));
  const [binding] = owner.bindings;
  const original = binding.target;
  assert.equal(original.kind, "declaration-meanings");
  for (const meaning of ["all", "type", "value"]) {
    const group = original[meaning];
    let reads = 0;
    const target = { kind: original.kind };
    for (const key of ["all", "type", "value"]) Object.defineProperty(target, key, {
      get: () => {
        assert.equal(key, meaning);
        reads += 1;
        return group;
      },
    });
    const relation = views([{ occurrence: binding.occurrence, target }]);
    checkReachedProofCuts(InvocationAccount.stateOf, account => {
      reads = 0;
      const result = resolveAdmittedModuleBinding(relation, binding.occurrence, meaning,
        (work, records) => chargeWork(account, work) ?? chargeResultEntries(account, records));
      if (result.kind === "resource-stop") {
        assert.equal(reads, 0);
        assert.equal(result.stop === accountFailure(account), true);
        return result.stop;
      }
      assert.equal(reads, 1);
      assert.equal(result.value.target.value === group, true);
      return result;
    }, { target: available(group), aliases: [binding.occurrence], cycle: null }, meaning);
  }
});

test("the one ready relation rejects duplicate ownership and walks long actual chains once per edge", () => {
  const row = { occurrence: item(1), target: available({ kind: "module", module }) };
  assert.equal(createModuleBindingViews([]).bindingOf(row.occurrence), null);
  assert.throws(() => createModuleBindingViews([[row], [structuredClone(row)]]));
  assert.throws(() => createModuleBindingViews([[{ ...row, occurrence: { kind: "item", value: { owner, node: -0 } } }]]));
  for (const count of [1, 16, 64, 256]) {
    const rows = Array.from({ length: count }, (_, index) => ({ occurrence: item(index),
      target: available(index + 1 === count ? { kind: "declarations", definitions: [definition] } : { kind: "binding", occurrence: item(index + 1) }) }));
    const relation = views(rows);
    const result = resolveModuleBinding(relation, rows[0].occurrence, "all");
    assert.equal(result.target.value.kind, "declarations");
    assert.equal(result.aliases.length, count);
    assert.equal(relation.reads(), count);
  }
});

test("an item-owned export resolves its binding and does not turn its syntax owner into a declaration group", () => {
  const occurrence = { kind: "item", value: { owner: definition, node: nodeId(7) } };
  const entry = { name: "namespace", typeOnlyStar: null, target: { kind: "binding", occurrence } };
  const relation = createModuleBindingViews([[{ occurrence, target: available({ kind: "module", module }) }]]);
  const resolved = resolveModuleExport(relation, entry);
  assert.deepEqual(resolved.target, available({ kind: "module", module }));
  assert.deepEqual(resolved.aliases, [occurrence]);
  assert.deepEqual(resolved, resolveModuleBinding(relation, occurrence, "all"));
  const direct = { name: "overload", typeOnlyStar: null, target: { kind: "declarations", definitions: [definition, another] } };
  assert.equal(resolveModuleExport({ bindingOf: () => assert.fail("a direct group does not need a binding lookup") }, direct).target.value === direct.target, true);
});

test("module and exported-value-member targets never become a chosen declaration", () => {
  const occurrence = item(1);
  const origin = { kind: "declared", declaration: definition };
  for (const target of [{ kind: "module", module },
    { kind: "member", through: { kind: "declarations", definitions: [definition] }, key: available({ kind: "text", value: "property" }), origins: available([origin]) }]) {
    const result = resolveModuleBinding(views([{ occurrence, target: available(target) }]), occurrence, "value");
    assert.equal(result.target.kind, "available");
    assert.equal(result.target.value === target, true);
    assert.deepEqual(result.aliases, [occurrence]);
    assert.equal(result.cycle, null);
  }
});

test("an actual unresolved checker root retains its original qualified diagnostic references", () => {
  const occurrence = item(1);
  const diagnostics = [{ module, index: 7 }, { module, index: 8 }];
  const target = { kind: "unresolved", diagnostics };
  const result = resolveModuleBinding(views([{ occurrence, target: available(target) }]), occurrence, "all");
  assert.equal(result.target.value === target, true);
  assert.equal(result.target.value.diagnostics === diagnostics, true);
  assert.equal(result.cycle, null);
});

test("missing evidence preserves its availability reason without inventing a diagnostic or absence", () => {
  const occurrence = item(1);
  for (const reason of ["checker-error", "parameter-dependent", "not-provided", "missing-original-component", "incomplete-association", "unsupported-checked-structure"]) {
    const target = { kind: "unavailable", reason, causes: [] };
    const result = resolveModuleBinding(views([{ occurrence, target }]), occurrence, "all");
    assert.equal(result.target === target, true);
    assert.equal(result.cycle, null);
    assert.deepEqual(result.aliases, [occurrence]);
  }
});

test("an alias cycle retains its actual edge boundary without inventing an error root", () => {
  const first = item(1);
  const second = item(2);
  const rows = views([
    { occurrence: first, target: available({ kind: "binding", occurrence: second }) },
    { occurrence: second, target: available({ kind: "binding", occurrence: structuredClone(first) }) },
  ]);
  const result = resolveModuleBinding(rows, first, "all");
  assert.deepEqual(result.target, { kind: "unavailable", reason: "incomplete-association", causes: [] });
  assert.deepEqual(result.aliases, [first, second]);
  assert.deepEqual(result.cycle, first);
  assert.equal(rows.reads(), 2);
});

test("qualification prevents equal syntax ordinals in different owners from closing a false cycle", () => {
  const first = item(1);
  const second = { kind: "item", value: { owner: definition, node: nodeId(1) } };
  const target = { kind: "declarations", definitions: [definition] };
  const result = resolveModuleBinding(views([
    { occurrence: first, target: available({ kind: "binding", occurrence: second }) },
    { occurrence: second, target: available(target) },
  ]), first, "all");
  assert.equal(result.target.value === target, true);
  assert.equal(result.cycle, null);
  assert.deepEqual(result.aliases, [first, second]);
});

test("a ready relation rejects an absent or differently qualified binding row", () => {
  const occurrence = item(1);
  assert.throws(() => resolveModuleBinding({ bindingOf: () => null }, occurrence, "all"));
  for (const [requested, wrong] of [[occurrence, item(2)], [occurrence, executing(1)],
    [occurrence, { kind: "item", value: { owner: definition, node: nodeId(1) } }],
    [executing(1), { kind: "body", value: { body: encodeBodyId({ owner: definition, role: "function", ordinal: 0 }), node: nodeId(1) } }]]) {
    assert.throws(() => resolveModuleBinding({ bindingOf: () => ({ occurrence: wrong, target: available({ kind: "module", module }) }) }, requested, "all"));
  }
});

test("invalid syntax ordinals are rejected before reading the nearest relation", () => {
  for (const node of [-0, -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    let reads = 0;
    assert.throws(() => resolveModuleBinding({ bindingOf: () => { reads += 1; return null; } }, { kind: "item", value: { owner, node } }, "all"));
    assert.equal(reads, 0);
  }
});

test("real B1 capture retains local aliases as binding occurrences without fabricated definitions", async () => {
  const fixture = await loadFrontFixture();
  const source = "function add(a:number,b:number):number { return a+b; } export { add, add as sum };";
  const opened = fixture.openedModule(source);
  const captured = captureSingleModule(fixture.front, opened.deps, opened.program, opened.module);
  assert.equal(captured.kind, "ok");
  const definitions = identifySingleModule(fixture.front, { module: captured.value, componentRoots: captured.value.types.components.map(component => component.root).filter(root => root.module === captured.value.module) });
  assert.equal(definitions.kind, "ok");
  const exports = definitions.value.sourceOccurrences.filter(row => row.kind === "ExportSpecifier");
  assert.equal(exports.length, 2);
  const bindingNodes = new Set(exports.map(row => row.node));
  assert.equal(definitions.value.rows.some(row => bindingNodes.has(row.node)), false);
  const deps = fixture.lowerDepsFor(definitions.value, fixture.types.createTypeInterner(), source);
  const lowered = fixture.front.lowerModuleExports(deps, captured.value);
  assert.equal(lowered.kind, "ok");
  assert.deepEqual(lowered.value.entries.map(entry => [entry.name, entry.target.kind]), [["add", "binding"], ["sum", "binding"]]);
  const actual = definitions.value.rows.find(row => row.kind === "FunctionDeclaration").definition;
  const inventory = views(lowered.value.bindings);
  for (const entry of lowered.value.entries) {
    const result = fixture.hir.resolveModuleBinding(inventory, entry.target.occurrence, "all");
    assert.deepEqual(result.target, available({ kind: "declarations", definitions: [actual] }));
    assert.equal(result.aliases.length, 1);
    assert.equal(result.aliases[0].value.owner, ownerOf(definitions.value));
  }
});

function ownerOf(definitions) {
  return definitions.rows.find(row => row.kind === "SourceFile").definition;
}

test("real checked aliases retain the actual B1 inventories in HIR", async () => {
  const fixture = await loadFrontFixture();
  const source = "function add(a:number,b:number):number { return a+b; } export { add, add as sum };";
  const actual = fixture.checkedModuleOf(source);
  assert.equal(actual.checked.exports === actual.exports.entries, true, "checked exports retain the actual ready B1 inventory");
  assert.equal(actual.checked.bindings === actual.exports.bindings, true, "checked bindings retain the actual nearest rows");
});

test("real raw B1 direct overload inventory retains every declaration in canonical syntax order", async () => {
  const fixture = await loadFrontFixture();
  const source = "export function over(a:number):number; export function over(a:string):string; export function over(a:any):any { return a; }";
  const opened = fixture.openedModule(source);
  const captured = captureSingleModule(fixture.front, opened.deps, opened.program, opened.module);
  assert.equal(captured.kind, "ok");
  const definitions = identifySingleModule(fixture.front, { module: captured.value, componentRoots: captured.value.types.components.map(component => component.root).filter(root => root.module === captured.value.module) });
  assert.equal(definitions.kind, "ok");
  const expected = definitions.value.rows.filter(row => row.kind === "FunctionDeclaration").map(row => row.definition);
  assert.equal(expected.length, 3);
  const deps = fixture.lowerDepsFor(definitions.value, fixture.types.createTypeInterner(), source);
  const lowered = fixture.front.lowerModuleExports(deps, captured.value);
  assert.deepEqual(lowered, { kind: "ok", diagnostics: [], value: { module: opened.module,
    entries: [{ name: "over", typeOnlyStar: null, target: { kind: "declarations", definitions: expected } }], bindings: [] } });
});

test("real B1 cross-module aliases retain every nearest binding hop and star/module targets", async () => {
  const fixture = await loadFrontFixture();
  const sourceFiles = {
    "a.ts": "export function add(a:number,b:number):number { return a+b; }",
    "b.ts": 'export { add as middle } from "./a.js";',
    "c.ts": 'import { middle as local } from "./b.js"; export { local as final };',
    "star.ts": 'export * from "./a.js";',
    "namespace.ts": 'export * as names from "./a.js";',
  };
  const snapshot = fixture.projectSnapshot({ sourceFiles, libraries: fixture.bundled() });
  const opened = fixture.openAndCapture(snapshot);
  const captured = [];
  const definitions = new Map();
  const bindings = new Map();
  const sourceModules = new Map();
  for (const [name, text] of Object.entries(sourceFiles)) {
    const identity = fixture.moduleOf(fixture.packageOf("/project"), `src/${name}`);
    sourceModules.set(name, identity);
    const raw = captureSingleModule(fixture.front, opened.deps, opened.program, identity);
    assert.equal(raw.kind, "ok");
    const inventory = identifySingleModule(fixture.front, { module: raw.value, componentRoots: raw.value.types.components.map(component => component.root).filter(root => root.module === raw.value.module) });
    assert.equal(inventory.kind, "ok");
    definitions.set(identity, new Map(inventory.value.rows.map(row => [row.node, row.definition])));
    bindings.set(identity, new Map(inventory.value.sourceOccurrences.map(row => [row.node, row])));
    captured.push({ raw: raw.value, inventory: inventory.value, text });
  }
  const first = captured[0];
  const deps = { ...fixture.lowerDepsFor(first.inventory, fixture.types.createTypeInterner(), first.text),
    definitionOf: reference => {
      const value = definitions.get(reference.module)?.get(reference.node);
      assert.notEqual(value, undefined, "a B1 group uses only an actual declaration identity");
      return value;
    },
    sourceOccurrenceOf: reference => bindings.get(reference.module)?.get(reference.node) ?? null,
  };
  const lowered = captured.map(entry => {
    const result = fixture.front.lowerModuleExports(deps, entry.raw);
    assert.equal(result.kind, "ok");
    return result.value;
  });
  const relation = views(lowered.flatMap(entry => entry.bindings));
  const named = (file, name) => lowered.find(entry => entry.module === sourceModules.get(file)).entries.find(entry => entry.name === name).target;
  const original = named("a.ts", "add");
  assert.equal(original.kind, "declarations");
  const final = named("c.ts", "final");
  assert.equal(final.kind, "binding");
  const resolved = fixture.hir.resolveModuleBinding(relation, final.occurrence, "all");
  assert.deepEqual(resolved.target, available(original));
  assert.equal(resolved.aliases.length, 3);
  assert.equal(resolved.aliases[0].value.owner, resolved.aliases[1].value.owner);
  assert.notEqual(resolved.aliases[1].value.owner, resolved.aliases[2].value.owner);
  assert.deepEqual(named("star.ts", "add"), original);
  const namespace = named("namespace.ts", "names");
  assert.equal(namespace.kind, "binding");
  assert.deepEqual(fixture.hir.resolveModuleBinding(relation, namespace.occurrence, "all").target,
    available({ kind: "module", module: sourceModules.get("a.ts") }));
  const namespaceDefinition = captured.find(entry => entry.raw.module === sourceModules.get("namespace.ts")).inventory.rows.find(row => row.kind === "NamespaceExport");
  assert.notEqual(namespaceDefinition, undefined);
  assert.deepEqual(namespace.occurrence, { kind: "item", value: { owner: namespaceDefinition.definition, node: namespaceDefinition.node } });
  const projected = fixture.hir.resolveModuleExport(relation, { name: "names", target: namespace });
  assert.deepEqual(projected.target, available({ kind: "module", module: sourceModules.get("a.ts") }));
  assert.deepEqual(projected.aliases, [namespace.occurrence]);
  for (const entry of [...captured].reverse()) {
    const repeat = fixture.front.lowerModuleExports(deps, entry.raw);
    assert.deepEqual(repeat.value, lowered.find(value => value.module === entry.raw.module));
  }
  const selected = new Set(["a.ts", "star.ts", "namespace.ts"].map(name => sourceModules.get(name)));
  const texts = new Map(captured.map(entry => [entry.raw.module, entry.text]));
  const checked = captured.filter(entry => selected.has(entry.raw.module)).map(entry => {
    const result = lowerSingleCheckedModule(fixture.front, { ...deps, sourceTextOf: module => texts.get(module),
      exportsOf: module => lowered.find(value => value.module === module) ?? null }, entry.raw);
    assert.equal(result.kind, "ok");
    return result.value;
  });
  for (const current of checked) {
  }
  const namespaceModule = checked.find(current => current.module === sourceModules.get("namespace.ts"));
  assert.equal(namespaceModule.items.filter(item => item.definition === namespaceDefinition.definition).length, 1,
    "NamespaceExport's genuine F1 declaration occurs exactly once");
});
