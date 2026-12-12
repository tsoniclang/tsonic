import { observeAnalysis } from "./fixtures/analysis-observations.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { accountFailure, chargeWork, createAccount } from "../../packages/host/dist/dataflow/index.js";
import { InvocationAccount } from "../../packages/host/dist/dataflow/account.js";
import { valueKind } from "../../packages/host/dist/analyses/body/values.js";
import { nativeCarrierHoldingOf } from "../../packages/host/dist/ir-types/index.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { captureSingleModule, loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";
import { checkReachedProofCuts } from "./fixtures/dataflow-cuts.mjs";
import { checks, readsField, readsPlace, storedRootOf, storesField, walk, writesOf } from "./fixtures/lower-mir/observe.mjs";

const orderBody = `
  export function order(a: Native[], i: () => Native, o: { inner: { x: Native } }, opt: { count: Native } | undefined): Native {
    a[i()] += f();
    o.inner.x = f();
    opt!.count += (opt = undefined, 1);
    try { return a[0]; } finally { a[0] = 0; }
  }
`;
const order = "function f(): Native { return 1; }\n" + orderBody;

function fixedInput(fixture, text, entries, library = fixture.sdk.barebonesLibContent) {
  const source = 'import type { int32, FixedArray } from "native-fixture";\n' + text;
  const base = analysisInput(fixture, "sdk-minimal", source, entries);
  const root = "/project/node_modules/native-fixture";
  const reference = { package: fixture.packageOf("/semantics"), version: "1", moduleSpecifier: "./plugin.js", exportId: "semantics" };
  const semantics = { moduleSpecifier: "native-fixture", packageName: "native-fixture", packageVersion: "1.0.0",
    capabilities: ["primitive", "type-marker"], exports: [fixture.sdk.sourcePrimitive("int32", "int32", "number", true, 32),
      { kind: "type-marker", exportName: "FixedArray", marker: "fixed-array" }] };
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
    libraries: [{ name: "lib.es5.d.ts", text: library }],
    externalEntries: base.snapshot.contributions.externalEntries, providerPackages: [{ root: "/semantics", name: "semantics" }],
    semanticModules: [reference], otherPackages: [{ root, name: "native-fixture", modules: { "index.d.ts": ["declaration",
      "export type int32=number; export interface FixedArray<T,N extends number|bigint> {readonly length:N; [index:number]:T;}", true] } }],
    extraFiles: { [root + "/package.json"]: '{"name":"native-fixture","version":"1.0.0","types":"index.d.ts"}' } });
  return { ...base, snapshot, extensions: fixture.front.createCheckerExtensions([{ reference, outputs: [{ kind: "semantics-module", value: semantics }] }]) };
}

test("a placed generic fixed array preserves its native binding, full extent and runtime base", async () => {
  const fixture = await loadFrontFixture();
  const { chargeResultEntries, chargeWork } = await import("../../packages/host/dist/dataflow/index.js");
  const input = fixedInput(fixture, `
    function echo<T>(value: T): T { return value; }
    export function four(value: FixedArray<int32,4>): FixedArray<int32,4> { return echo<FixedArray<int32,4>>(value); }
    export function five(value: FixedArray<int32,5>): FixedArray<int32,5> { return echo<FixedArray<int32,5>>(value); }
    export function big(value: FixedArray<int32,4n>): FixedArray<int32,4n> { return echo<FixedArray<int32,4n>>(value); }
    export function wide(value: FixedArray<int32,9007199254740993n>): FixedArray<int32,9007199254740993n> {
      return echo<FixedArray<int32,9007199254740993n>>(value);
    }
    export function nested(value: FixedArray<FixedArray<int32,4>,5>): FixedArray<FixedArray<int32,4>,5> {
      return echo<FixedArray<FixedArray<int32,4>,5>>(value);
    }
  `, ["four", "five", "big", "wide", "nested"]);
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok", source.diagnostics[0]?.message);
  const typed = typeSourceBarrier(input, source.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const bodies = [...typed.value.bodies.values()].filter(body => body.owner.endsWith(";echo]"));
  const table = fixture.types.viewTypes(source.value.types);
  const original = table.signatures[bodies.find(body => body.bindings.kind === "parametric").signature];
  const scope = source.value.descriptions.get(original.declaration).generics;
  const checkedModule = source.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const rows = ["four", "five", "big", "wide", "nested"].map(name => {
    const caller = checkedModule.bodies.find(body => body.owner.endsWith(";" + name + "]"));
    const [candidate] = caller.candidateLists[0].candidates;
    const bindings = candidate.bindings.value;
    const actual = bindings.methodBindings[0].type;
    const selected = bodies.find(body => body.bindings.kind === "instantiated" && table.signatures[body.signature].result === actual);
    const checked = table.signatures[candidate.appliedSignature.value];
    const native = table.terms[actual];
    const erased = table.terms[checked.result];
    assert.equal(native.kind, "fixed-array");
    assert.equal(erased.kind, "fixed-array");
    assert.deepEqual(native.extent, { length: name === "wide" ? 9007199254740993n : name === "five" || name === "nested" ? 5n : 4n,
      runtimeBase: name === "big" || name === "wide" ? "bigint" : "number" });
    assert.deepEqual(native.extent, erased.extent);
    for (const [element, primitive] of [[native.element, "int32"], [erased.element, "float64"]]) {
      const term = table.terms[element];
      if (name === "nested") {
        assert.equal(term.kind, "fixed-array");
        assert.deepEqual(term.extent, { length: 4n, runtimeBase: "number" });
        assert.deepEqual(table.terms[term.element], { kind: "primitive", primitive });
      } else assert.deepEqual(term, { kind: "primitive", primitive });
    }
    return { bindings, checked, selected: table.signatures[selected.signature] };
  });
  const [four, five, big, wide, nested] = rows;
  for (const row of rows)
    assert.equal(fixture.types.verifyDirectNativeSignature(table, original, row.checked, row.selected, scope, row.bindings, () => null), true);
  for (const other of [five, big, wide, nested]) {
    assert.equal(fixture.types.verifyDirectNativeSignature(table, original, other.checked, four.selected, scope, four.bindings, () => null), false);
    assert.equal(fixture.types.verifyDirectNativeSignature(table, original, four.checked, four.selected, scope, other.bindings, () => null), false);
  }
  for (const row of [four, wide, nested]) checkReachedProofCuts(InvocationAccount.stateOf, account => {
    const result = fixture.types.verifyDirectNativeSignature(table, original, row.checked, row.selected, scope, row.bindings,
      (work, records) => chargeWork(account, work) ?? chargeResultEntries(account, records));
    return typeof result === "boolean" ? { kind: "complete", value: result } : result;
  }, true, "fixed-array signature");
  const published = analyzeHostProgram(input);
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
});

test("a selected generic callback keeps the actual carried slots and declaring signature", async () => {
  const fixture = await loadFrontFixture();
  const { chargeResultEntries } = await import("../../packages/host/dist/dataflow/index.js");
  const base = await nativeInt32Input(fixture, `
    function apply<T, U>(value: T, fn: (input: T) => U): U { return fn(value); }
    function peer<T, U>(value: T, fn: (input: T) => U): U { return fn(value); }
    export function run(value: Native): string { return apply<Native, string>(value, input => \`N=\${input}\`); }
    export function other(value: Native): string { return peer<Native, string>(value, input => \`P=\${input}\`); }
  `, true, ["run", "other"]);
  const nativeFacts = { ...base.snapshot.nativeFacts, nativeCallableCreation: "allocated-reference" };
  const input = { ...base, snapshot: { ...base.snapshot, nativeFacts } };
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok", source.diagnostics[0]?.message);
  const typed = typeSourceBarrier(input, source.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const module = source.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const table = fixture.types.viewTypes(source.value.types);
  const bodies = [...typed.value.bodies.values()];
  const rows = ["run", "other"].map(name => {
    const caller = module.bodies.find(body => body.owner.endsWith(";" + name + "]"));
    const [candidate] = caller.candidateLists[0].candidates;
    const selected = bodies.find(body => body.owner === candidate.declaration && body.bindings.kind === "instantiated");
    const template = bodies.find(body => body.body === selected.body && body.bindings.kind === "parametric");
    return { original: table.signatures[template.signature], checked: table.signatures[candidate.appliedSignature.value],
      native: table.signatures[selected.signature], scope: source.value.descriptions.get(candidate.declaration).generics,
      bindings: candidate.bindings.value };
  });
  const callback = signature => table.signatures[table.terms[signature.parameters[1].type].calls[0]];
  const verify = fixture.types.verifyDirectNativeSignature;
  for (const row of rows) {
    assert.equal(table.terms[callback(row.original).parameters[0].type].kind, "param");
    assert.equal(table.terms[callback(row.checked).parameters[0].type].primitive, "float64");
    assert.equal(table.terms[callback(row.native).parameters[0].type].primitive, "int32");
    assert.deepEqual(callback(row.checked).owner, callback(row.native).owner);
    checkReachedProofCuts(InvocationAccount.stateOf, account => {
      const result = verify(table, row.original, row.checked, row.native, row.scope, row.bindings,
        (work, records) => chargeWork(account, work) ?? chargeResultEntries(account, records));
      return typeof result === "boolean" ? { kind: "complete", value: result } : result;
    }, true, "selected fixed callback signature");
  }
  const [run, peer] = rows;
  assert.notEqual(callback(run.checked).declaration, callback(peer.checked).declaration);
  const crossed = { ...run.checked, parameters: [run.checked.parameters[0],
    { ...run.checked.parameters[1], type: peer.checked.parameters[1].type }] };
  assert.equal(verify(table, run.original, crossed, run.native, run.scope, run.bindings, () => null), false);
  assert.equal(verify(table, run.original, run.checked, run.checked, run.scope, run.bindings, () => null), false);
});

test("a nested inline array borrows only the selected product holdings and never drops a reference element", async () => {
  const fixture = await loadFrontFixture();
  const input = fixedInput(fixture, `
    export function mixed(value: FixedArray<[int32, FixedArray<int32, 4>], 5>): void {}
    export function textual(value: FixedArray<[int32, string], 5>): void {}
  `, ["mixed", "textual"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const types = fixture.types.viewTypes(captured.value.types);
  const clauses = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes;
  const holdings = [...input.snapshot.nativeFacts.carrierHolding.filter(row => row.carrier !== "tuple"), { carrier: "tuple", holding: "in-place" }]
    .sort((left, right) => left.carrier < right.carrier ? -1 : 1);
  for (const [name, expected] of [["mixed", "scalar-product"], ["textual", "native-aggregate"]]) {
    const parameter = clauses.find(node => node.kind === "FunctionDeclaration" && node.name.text === name).parameters.nodes[0];
    const type = parameter.type.tsonic.type.value;
    const run = (rows, account) => {
      const roles = [];
      const kind = valueKind({ types, account, typeOf: id => types.terms[id], carrierHoldingOf: (meter, role) => {
        const stop = chargeWork(meter, 1 + rows.length);
        if (stop !== null) return stop;
        roles.push(role);
        return { kind: "complete", value: nativeCarrierHoldingOf(rows, role) };
      } }, type);
      return accountFailure(account) ?? { kind: "complete", value: [kind, roles] };
    };
    checkReachedProofCuts(InvocationAccount.stateOf, account => run(holdings, account), [expected, ["fixed-array", "tuple"]], name);
    const noTuple = holdings.filter(row => row.carrier !== "tuple");
    checkReachedProofCuts(InvocationAccount.stateOf, account => run(noTuple, account), [null, ["fixed-array", "tuple"]], name + " missing holding");
  }
});

function mutableMethodInput(fixture, text, entries, failure) {
  const library = fixture.sdk.barebonesLibContent.replace("length: number;", "length: number; push(...items:T[]):number;");
  const input = fixedInput(fixture, text, entries, library);
  const native = input.snapshot.nativeFacts;
  return { ...input, snapshot: { ...input.snapshot, nativeFacts: { ...native, arrayIndexFailure: failure,
    fixedArrayIndexFailure: failure, absentAccessFailure: failure,
    arrayConstruction: { kind: "exact-length", extentFailure: "abort", rangeCopy: "contiguous" },
    integerOverflow: [{ carrier: "int32", operation: "add", result: "int32", law: "wrap" }, ...native.integerOverflow] } } };
}

for (const failure of ["abort", "unwind"]) test(`WT-6 bound receiver and opaque mutation survive complete publication under ${failure}`, async () => {
  const fixture = await loadFrontFixture();
  const input = mutableMethodInput(fixture, `
    function f():int32 { return 1; }
    function grow(a:int32[]):int32 { a.push(0); return 1; }
    export function orderGrow(a:int32[],i:()=>int32):int32 { a[i()] += grow(a); return a[0]; }
    export function orderFixed(a:FixedArray<int32,4>,i:()=>int32):int32 { a[i()] += f(); return a[0]; }
    ${orderBody.replaceAll("Native", "int32")}`, ["orderGrow", "orderFixed", "order"], failure);
  const { result, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const body = name => chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(`;${name}]`));
  const grow = body("grow");
  const caller = body("orderGrow");
  const fixed = body("orderFixed");
  const ordered = body("order").mir;
  const [region] = ordered.tryRegions;
  assert.equal(ordered.tryRegions.length, 1);
  assert.deepEqual(ordered.blocks[region.entry].tryPart, { kind: "try", region: region.entry });
  assert.equal(ordered.blocks.filter(block => block.tryPart === null && block.terminator.kind === "goto"
    && block.terminator.target === region.entry && block.statements.some(row => row.kind === "assign")).length, 1);
  assert.deepEqual(["f", "grow", "orderGrow", "orderFixed", "order"].map(name => body(name).mir.blocks.length),
    [1, 3, 6, 5, failure === "abort" ? 12 : 16]);
  const call = grow.tir.root.statements.nodes[0].expression;
  const applied = call.tsonic.application.decision;
  const carrier = result.value.index.types.terms[applied.receiver.carrier];
  assert.equal(carrier.kind, "array");
  assert.deepEqual(result.value.index.types.terms[carrier.element], { kind: "primitive", primitive: "int32" });
  assert.deepEqual(applied.receiver, { kind: "bound-reference", node: call.expression.expression.id, carrier: applied.receiver.carrier });
  assert.equal(applied.callee.activation, null);
  const mir = structuredClone(grow.mir);
  const operation = mir.blocks.map(block => block.terminator).find(term => term.kind === "call" && term.tir.node === call.id);
  assert.equal(operation.callee.kind, "direct");
  assert.equal(operation.receiver.kind, "place");
  assert.equal(mir.places[operation.receiver.place].storage, applied.receiver.carrier);
  assert.equal(operation.arguments.length, 1);
  assert.notEqual(operation.arguments[0].operand.place, operation.receiver.place);
  const summaries = resultSummaries;
  const declared = summaries.find(row => row.key.kind === "declared" && row.key.execution.request.definition === applied.callee.decision.api.declaration);
  assert.deepEqual(declared.parameters.map(row => row.slot), [{ kind: "receiver" }, { kind: "parameter", index: 0 }]);
  assert.equal(declared.key.execution.request.bindings.bindings.selfBindings[0].type, applied.receiver.carrier);
  for (const selected of [grow, caller]) {
    const summary = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === selected.tir.body);
    const effect = summary.parameters.find(row => row.slot.kind === "parameter" && row.slot.index === 0);
    assert.equal(effect.reads.kind, "open");
    assert.equal(effect.writes.kind, "open");
    assert.ok(effect.writes.boundaries.some(id => summary.arena.boundaries[id].kind === "opaque-invocation"));
  }
  for (const [selected, expected] of [[caller, 2], [body("order"), 2], [fixed, 1]]) {
    const access = selected.tir.root.statements.nodes[0].expression.left;
    const retained = checks(selected.mir, access.id);
    assert.equal(retained.length, expected);
    assert.ok(retained.every(row => row.record.place === retained[0].record.place));
    const second = retained[1];
    if (second === undefined) continue;
    const rejected = walk(selected.mir, { decide: event =>
      event.kind === "check" && event.block === second.block ? "unwind" : "normal" });
    assert.equal(rejected.end, failure);
    assert.equal(rejected.events.some(event => event.kind === "assign" && event.record.place === second.record.place), false);
  }
});


test("WT-6 opaque writes widen projected values on both exits until an actual replacement", async () => {
  const fixture = await loadFrontFixture();
  const prefix = "interface Value { flag:boolean; } interface Owner { inner:Value; }";
  for (const [body, opened] of [
    ["owner.inner=before; callback(owner); return owner.inner;", true],
    ["owner.inner=before; try { callback(owner); } catch { return owner.inner; } return before;", true],
    ["callback(owner); return owner.inner;", true],
    ["owner.inner=before; callback(owner); owner.inner=after; return owner.inner;", false],
  ]) {
    const source = prefix + " export function check(owner:Owner,before:Value,after:Value,callback:(owner:Owner)=>boolean):Value{" + body + "}";
    const input = await nativeInt32Input(fixture, source, true, ["check"]);
    const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";check]"));
    const summary = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === selected.tir.body);
    const actual = summary.arena.origins[summary.result];
    const owner = summary.parameters.find(row => row.slot.kind === "parameter" && row.slot.index === 0);
    assert.equal(owner.writes.kind, "open");
    assert.equal(actual.includesAbsence, false);
    if (opened) {
      assert.equal(actual.kind, "open", body);
      assert.deepEqual(actual.boundaries, owner.writes.boundaries);
      const [boundary] = actual.boundaries;
      assert.equal(summary.arena.boundaries[boundary].kind, "opaque-invocation");
    } else {
      assert.equal(actual.kind, "complete", body);
      const [origin] = actual.producers;
      const replacement = summary.arena.producers[summary.arena.boundProducers[origin].producer];
      assert.deepEqual([actual.producers.length, replacement.kind, replacement.index], [1, "parameter", 2]);
    }
  }
});

test("WT-6 an opaque argument does not credit initialization on a later field read", async () => {
  const fixture = await loadFrontFixture();
  for (const write of ["this.flag=true;", ""]) {
    const source = "class Owner { flag:boolean; constructor(){" + write + "} }"
      + " export function check(callback:(owner:Owner)=>boolean):boolean{const actual=new Owner(); callback(actual); return actual.flag;}";
    const input = await nativeInt32Input(fixture, source, true, ["check"]);
    const result = analyzeHostProgram(input);
    if (write !== "") assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    else {
      assert.equal(result.kind, "refused");
      assert.deepEqual(result.diagnostics.map(row => row.code.rendered), ["TSONIC_READ_BEFORE_INITIALIZATION"]);
    }
  }
});

test("WT-6 an applied opaque summary can change a caller-held field", async () => {
  const fixture = await loadFrontFixture();
  const input = mutableMethodInput(fixture, `
    interface Value { flag:boolean; }
    interface Owner { inner:Value; }
    function grow(values:int32[]):int32 { values.push(0); return 1; }
    export function check(owner:Owner, before:Value, values:int32[]):Value {
      owner.inner=before;
      grow(values);
      return owner.inner;
    }
  `, ["check"], "unwind");
  const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const owner = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";check]"));
  const operation = owner.mir.blocks.map(block => block.terminator).find(term => term.kind === "call");
  const summary = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === owner.tir.body);
  const current = summary.arena.origins[summary.result];
  assert.equal(current.kind, "open");
  const [boundary] = current.boundaries;
  const occurrence = summary.arena.boundaries[boundary];
  assert.equal(occurrence.kind, "opaque-invocation");
  assert.deepEqual(occurrence.at, { kind: "node", node: { kind: "body", value: operation.tir } });
});

test("WT-6 opaque exposure reaches offered and stored aliases but not private objects", async () => {
  const fixture = await loadFrontFixture();
  const declarations = "class Owner { inner:string; } class Parent { child:Owner; }"
    + "function publish(parent:Parent,held:Owner):void{parent.child=held;}"
    + "function make(parent:Parent,value:string):Owner{const held=new Owner(); held.inner=value; parent.child=held; return held;}";
  for (const [parameters, body, open] of [
    ["callback:()=>boolean", "const held=new Owner(); held.inner=value; callback(); return held.inner;", false],
    ["callback:(owner:Owner)=>boolean", "const held=new Owner(); held.inner=value; callback(held); return held.inner;", true],
    ["parent:Parent, callback:()=>boolean",
      "const held=new Owner(); held.inner=value; parent.child=held; callback(); return held.inner;", true],
    ["callback:(parent:Parent)=>boolean",
      "const parent=new Parent(); const held=new Owner(); held.inner=value; parent.child=held; callback(parent); return held.inner;", true],
    ["first:(owner:Owner)=>boolean, next:()=>boolean",
      "const held=new Owner(); first(held); held.inner=value; next(); return held.inner;", true],
    ["parent:Parent, callback:()=>boolean",
      "const held=make(parent,value); callback(); return held.inner;", true],
    ["parent:Parent, callback:()=>boolean",
      "const held=new Owner(); held.inner=value; publish(parent,held); callback(); return held.inner;", true],
    ["callback:()=>boolean",
      "const parent=new Parent(); const held=new Owner(); held.inner=value; publish(parent,held); callback(); return held.inner;", false],
    ["callback:(parent:Parent)=>boolean",
      "const parent=new Parent(); const held=new Owner(); held.inner=value; publish(parent,held); callback(parent); return held.inner;", true],
  ]) {
    const input = await nativeInt32Input(fixture, declarations
      + "export function check(value:string," + parameters + "):string{" + body + "}", true, ["check"]);
    const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";check]"));
    const summary = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === selected.tir.body);
    const actual = summary.arena.origins[summary.result];
    assert.equal(actual.kind, open ? "open" : "complete", body);
    assert.equal(actual.includesAbsence, false);
    assert.equal(actual.producers.length, 1);
    const original = summary.arena.producers[summary.arena.boundProducers[actual.producers[0]].producer];
    assert.deepEqual([original.kind, original.index], ["parameter", 0]);
    if (open) assert.equal(summary.arena.boundaries[actual.boundaries[0]].kind, "opaque-invocation");
  }
});

test("WT-6 finite projected writes change the value of the actual held argument", async () => {
  const fixture = await loadFrontFixture();
  const input = await nativeInt32Input(fixture, `
    class Owner { inner:string; }
    class Parent { child:Owner; }
    function publish(parent:Parent,replacement:Owner):void{parent.child=replacement;}
    export function check(parent:Parent,first:Owner,second:Owner):Owner {
      parent.child=first;
      publish(parent,second);
      return parent.child;
    }
  `, true, ["check"]);
  const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const summaryOf = name => {
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(`;${name}]`));
    return summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === selected.tir.body);
  };
  const producer = (summary, identity) => summary.arena.producers[summary.arena.boundProducers[identity].producer];
  const publish = summaryOf("publish");
  const [write] = publish.contentsOnReturn;
  const { role } = publish.arena.cells[write.target];
  assert.equal(role.kind, "projected");
  assert.equal(role.anchor.kind, "held");
  assert.deepEqual([producer(publish, role.anchor.producer).kind, producer(publish, role.anchor.producer).index], ["parameter", 0]);
  assert.equal(publish.contentsOnUnwind.length, 0);
  const check = summaryOf("check");
  const actual = check.arena.origins[check.result];
  assert.equal(actual.kind, "complete");
  assert.equal(actual.includesAbsence, false);
  assert.deepEqual(actual.producers.map(identity => {
    const value = producer(check, identity);
    return [value.kind, value.index];
  }), [["parameter", 2]]);
});

test("WT-6 finite field contents distinguish may-write, actual unwind, rebinding and fresh stored values", async () => {
  const fixture = await loadFrontFixture();
  const declarations = "class Owner { inner:string; } class Parent { child:Owner; }";
  for (const specimen of [
    { write: "if(flag)parent.child=second;", body: "parent.child=first;publish(parent,second,flag);return parent.child;", origins: [1, 2] },
    { write: "parent.child=second;", body: "other.child=first;publish(parent,second,flag);return other.child;", origins: [1, 2] },
    { write: "parent.child=second;parent=new Parent();", body: "parent.child=first;publish(parent,second,flag);return parent.child;", origins: [2] },
    { write: "parent.child=second;throw second;", body: "parent.child=first;try{publish(parent,second,flag);}catch(error){return parent.child;}return first;", origins: [2] },
    { write: "parent.child=new Owner();", body: "parent.child=first;publish(parent,second,flag);return parent.child;", origins: ["stored-call-value"] },
    { write: "parent.child=second;", body: "const privateParent=new Parent();publish(privateParent,second,flag);return privateParent.child;", origins: [2] },
    { write: "if(flag)parent.child=second;", body: "const privateParent=new Parent();publish(privateParent,second,flag);return privateParent.child;",
      diagnostic: "The execution reads its own storage before initialization." },
  ]) {
    const input = await nativeInt32Input(fixture, declarations
      + "function publish(parent:Parent,second:Owner,flag:boolean):void{" + specimen.write + "}"
      + "export function check(parent:Parent,first:Owner,second:Owner,flag:boolean,other:Parent):Owner{" + specimen.body + "}", true, ["check"]);
    const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
    if (specimen.diagnostic !== undefined) {
      assert.equal(result.kind, "refused", specimen.body);
      assert.deepEqual(result.diagnostics.map(row => row.message), [specimen.diagnostic]);
      continue;
    }
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";check]"));
    const check = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === body.tir.body);
    const actual = check.arena.origins[check.result];
    assert.equal(actual.kind, "complete");
    assert.equal(actual.includesAbsence, false);
    const observed = actual.producers.map(identity => {
      const producer = check.arena.producers[check.arena.boundProducers[identity].producer];
      if (producer.kind !== "stored-call-value") return producer.kind === "parameter" && producer.path === null ? producer.index : producer.kind;
      const call = body.mir.blocks[producer.block].terminator;
      assert.equal(call.kind, "call");
      assert.deepEqual(producer.at, call.tir);
      assert.equal(producer.callee.kind, "body");
      assert.equal(producer.callee.execution.instance.body.includes(";publish]"), true);
      assert.equal(producer.completion, "created-call-result");
      return producer.kind;
    });
    assert.deepEqual(observed, specimen.origins, specimen.body);
  }
});

test("a fixed index retains the original native element and each actual extent slot", async () => {
  const fixture = await loadFrontFixture();
  const input = fixedInput(fixture, `
    export function read(native:FixedArray<int32,4>, other:FixedArray<number,9007199254740993n>):int32 {
      native[0] = 1; other[0]; return native[0];
    }`, ["read"]);
  const deps = { extensions: input.extensions, navigationCapture: input.limits.navigationCapture, literalCapture: input.limits.evaluation };
  const opened = fixture.front.openCheckedProgram(deps, input.snapshot);
  assert.equal(opened.kind, "ok");
  const captured = captureSingleModule(fixture.front, deps, opened.value, input.snapshot.entryPoint);
  assert.equal(captured.kind, "ok");
  const raw = captured.value;
  const uses = raw.memberUses.filter(use => use.kind === "property" && use.arms[0]?.kind === "index");
  assert.deepEqual(uses.map(use => use.access), ["write", "read", "read"]);
  for (const [ordinal, use] of uses.entries()) {
    const receiver = raw.types.types[use.receiverType].form.value;
    assert.equal(receiver.kind, "declared");
    assert.deepEqual(receiver.extent, receiver.arguments[1].argument);
    const element = raw.types.types[receiver.arguments[0].argument.value];
    const selected = raw.types.types[use.read ?? use.write];
    assert.deepEqual(selected.primitive, element.primitive);
    if (ordinal !== 1) assert.equal(element.primitive.value.primitive, "int32");
    else assert.notEqual(element.primitive.value?.primitive, "int32");
  }
  const answer = analyzeHostProgram(input);
  assert.equal(answer.kind, "ok", answer.diagnostics[0]?.message);
  const arrays = answer.value.index.types.terms.filter(term => term.kind === "fixed-array");
  assert.deepEqual(arrays.map(term => [term.extent.runtimeBase, term.extent.length,
    answer.value.index.types.terms[term.element].primitive]).sort(), [["bigint", 9007199254740993n, "float64"], ["number", 4n, "int32"]]);
});

for (const failure of ["abort", "unwind"]) test(`WT-6 fixed storage keeps one bounds check across the call under ${failure}`, async () => {
  const fixture = await loadFrontFixture();
  const input = fixedInput(fixture, "function f():int32{return 1;} export function orderFixed(a:FixedArray<int32,4>,i:()=>int32):int32 {a[i()] += f(); return a[0];}", ["orderFixed"]);
  const native = input.snapshot.nativeFacts;
  const result = analyzeHostProgram({ ...input, snapshot: { ...input.snapshot, nativeFacts: { ...native, fixedArrayIndexFailure: failure,
    integerOverflow: [{ carrier: "int32", operation: "add", result: "int32", law: "wrap" }, ...native.integerOverflow] } } });
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const ready = result.value.modules.find(row => row.module === input.snapshot.entryPoint).bodies.find(row =>
    row.kind === "selected" && row.tir.owner.endsWith(";orderFixed]"));
  const signature = result.value.index.types.signatures[ready.tir.signature];
  const carrier = result.value.index.types.terms[signature.parameters[0].type];
  assert.deepEqual(carrier, { kind: "fixed-array", element: carrier.element, extent: { length: 4n, runtimeBase: "number" } });
  assert.deepEqual(result.value.index.types.terms[carrier.element], { kind: "primitive", primitive: "int32" });
  const decoded = structuredClone(ready.mir);
  const mir = decoded;
  const assignment = ready.tir.root.statements.nodes[0].expression;
  const site = assignment.left;
  const guards = checks(mir, site.id);
  assert.equal(guards.length, 1);
  const events = walk(mir).events;
  const guard = events.findIndex(event => event.kind === "check" && event.node === site.id);
  const indexCalls = events.filter(event => event.kind === "call" && event.node === site.argumentExpression.id);
  assert.equal(indexCalls.length, 1);
  const call = events.findIndex(event => event.kind === "call" && event.node === assignment.right.id);
  const store = events.findIndex(event => event.kind === "assign" && event.record.place === guards[0].record.place);
  assert.ok(events.indexOf(indexCalls[0]) < guard && guard < call && call < store);
  const writes = events.filter(event => event.kind === "assign" && event.record.place === guards[0].record.place);
  assert.equal(writes.length, 1);
  const rejected = walk(mir, { decide: event => event.block === guards[0].block && event.kind === "check" ? "unwind" : "normal" });
  assert.equal(rejected.end, failure);
  assert.equal(rejected.events.some(event => event.kind === "assign" && event.record.place === guards[0].record.place), false);
});

async function program(fixture, source, entry, failure) {
  const input = await nativeInt32Input(fixture, source, true, [entry]);
  const facts = input.snapshot.nativeFacts;
  return { ...input, snapshot: { ...input.snapshot, nativeFacts: { ...facts, arrayIndexFailure: failure, absentAccessFailure: failure,
    integerOverflow: [{ carrier: "int32", operation: "add", result: "int32", law: "wrap" }, ...facts.integerOverflow] } } };
}

for (const failure of ["unwind", "abort"]) {
  test(`WT-6 authored order: held receivers, checks and cleanup under ${failure}`, async () => {
    const fixture = await loadFrontFixture();
    const input = await program(fixture, order, "order", failure);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const ready = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";order]"));
    const decoded = structuredClone(ready.mir);
    const mir = decoded;
    const [array, nested, optional, cleanup] = ready.tir.root.statements.nodes;
    const checkNode = optional.expression.left;
    assert.equal(checkNode.expression.tsonic.narrowing, null);
    const decision = checkNode.tsonic.receiverCheck;
    assert.equal(decision.kind, "narrowed");
    assert.equal(decision.failure, failure);
    assert.deepEqual(result.value.index.types.terms[decision.source], { kind: "optional", value: decision.result });
    const sequence = optional.expression.right.expression;
    const fieldType = optional.expression.left.tsonic.access.storage;
    assert.equal(sequence.right.tsonic.convertedType, fieldType);
    assert.deepEqual(result.value.index.types.terms[fieldType], { kind: "primitive", primitive: "int32" });
    const events = walk(mir).events;
    const element = array.expression.left;
    const byNode = node => events.findIndex(event => event.statement === null && event.node === node.id);
    const initial = checks(mir, element.id);
    assert.equal(initial.length, 2);
    assert.equal(initial[0].record.place, initial[1].record.place);
    const positions = [byNode(element.argumentExpression), byNode(element), byNode(array.expression.right),
      events.findLastIndex(event => event.kind === "check" && event.node === element.id)];
    assert.equal(positions.every((value, index) => value >= 0 && (index === 0 || positions[index - 1] < value)), true);
    assert.equal(events.filter(event => event.kind === "call" && event.node === element.argumentExpression.id).length, 1);
    const inner = events.findIndex(event => readsField(mir, event, "inner"));
    const write = events.findIndex(event => storesField(mir, event, "x"));
    assert.ok(inner >= 0 && inner < byNode(nested.expression.right) && byNode(nested.expression.right) < write);
    assert.equal(storedRootOf(mir, events[inner]), storedRootOf(mir, events[write]));
    const absent = checks(mir, checkNode.id);
    assert.equal(absent.length, 1);
    const read = events.findIndex(event => readsField(mir, event, "count"));
    const replace = events.findIndex(event => event.kind === "assign" && event.node === sequence.left.id);
    const store = events.findIndex(event => storesField(mir, event, "count"));
    assert.ok(byNode(checkNode) >= 0 && byNode(checkNode) < read && read < replace && replace < store);
    const held = storedRootOf(mir, events[store]);
    assert.notEqual(held, storedRootOf(mir, events[replace]));
    assert.equal(writesOf(mir, held), 1);
    const save = events.findIndex(event => event.kind === "assign" && storedRootOf(mir, event) === held
      && event.record.value.kind === "use" && event.record.value.operand.kind === "place"
      && storedRootOf(mir, events[replace]) === mir.places[event.record.value.operand.place]?.base.local);
    assert.equal(mir.places[mir.places[absent[0].record.place].base.place].base.local, held);
    assert.ok(save >= 0 && save < byNode(checkNode) && byNode(checkNode) < read);
    const readArray = cleanup.tryBlock.statements.nodes[0].expression;
    const cleanupStore = cleanup.finallyBlock.statements.nodes[0].expression;
    const failed = walk(mir, { decide: event => event.kind === "check" && event.node === readArray.id ? "unwind" : "normal" });
    assert.equal(failed.end, failure);
    assert.equal(failed.events.some(event => event.kind === "assign" && event.node === cleanupStore.id), failure === "unwind");
    const rejected = walk(mir, { decide: event => event.kind === "check" && event.block === initial[1].block ? "unwind" : "normal" });
    assert.equal(rejected.end, failure);
    assert.equal(rejected.events.some(event => event.kind === "assign" && event.record.place === initial[1].record.place), false);
    assert.ok(events.some(event => event.kind === "return"));
    assert.equal(readsPlace(mir, events.at(-1), checks(mir, readArray.id)[0].record.place), false);
  });
}

test("the actual checked non-null operand, not an assertion by itself, determines the presence check", async () => {
  const fixture = await loadFrontFixture();
  const input = await program(fixture,
    "export function increment(opt:{count:Native}|undefined):Native { opt!.count += (opt=undefined,1); return 0; }", "increment", "unwind");
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const ready = result.value.modules.find(row => row.module === input.snapshot.entryPoint).bodies
    .find(row => row.kind === "selected" && row.tir.owner.endsWith(";increment]"));
  const field = ready.tir.root.statements.nodes[0].expression.left;
  assert.equal(field.expression.tsonic.narrowing, null);
  assert.deepEqual(checks(ready.mir, field.expression.id), []);
  assert.equal(field.tsonic.receiverCheck.failure, "unwind");
  const [guard, extra] = checks(ready.mir, field.id);
  assert.ok(guard);
  assert.equal(extra, undefined);
  const rejected = walk(ready.mir, { decide: event =>
    event.kind === "check" && event.block === guard.block ? "unwind" : "normal" });
  assert.equal(rejected.end, "unwind");
  assert.equal(rejected.events.some(event => storesField(ready.mir, event, "count")), false);
  const direct = await program(fixture,
    "function rhs():Native {return 1;} export function set(opt:{count:Native}|undefined):Native { opt!.count=rhs(); return 0; }", "set", "unwind");
  const stored = analyzeHostProgram(direct);
  assert.equal(stored.kind, "ok", stored.diagnostics[0]?.message);
  const body = stored.value.modules.flatMap(module => module.bodies).find(row => row.kind === "selected" && row.tir.owner.endsWith(";set]"));
  const write = body.tir.root.statements.nodes[0].expression;
  const failed = walk(body.mir, { decide: event => event.kind === "check" ? "unwind" : "normal" });
  assert.equal(failed.end, "unwind");
  assert.deepEqual(failed.events.filter(event => event.kind === "call" || event.kind === "check").map(event => event.node),
    [write.right.id, write.left.id]);
  assert.equal(failed.events.some(event => storesField(body.mir, event, "count")), false);
});
