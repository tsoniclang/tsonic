import { bodySummaries, observeAnalysis } from "./fixtures/analysis-observations.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { accountFailure, chargeResultEntries, chargeWork, createAccount } from "../../packages/host/dist/dataflow/index.js";
import { InvocationAccount } from "../../packages/host/dist/dataflow/account.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { analyzeTypedSource } from "../../packages/host/dist/pipeline/analysis-barrier.js";
import { staticInitializationOf, summaryKey } from "../../packages/host/dist/ir-facts/index.js";
import { checkedSourceObjectFieldsOf, checkedSourceObjectHoldingOf } from "../../packages/host/dist/ir-hir/index.js";
import { admitTypePublicationStep, executionKey, instanceKey, readType, sameInstance } from "../../packages/host/dist/ir-types/index.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { pipelineWiring } from "../../packages/host/dist/pipeline/wiring.js";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { layoutInput } from "./fixtures/front/layout-input.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";
import { sameHandleActivation } from "./fixtures/native-facts.mjs";
import { conditionRefusal } from "./fixtures/facts-verification.mjs";

function checkedObjectReader(checked) {
  return {
    bodyOf: identity => checked.checked.bodies.get(identity) ?? null,
    itemOf(definition) {
      const reference = checked.checked.declarationSourceOf(definition);
      return reference === null ? null : checked.checked.nodeOf(reference);
    },
    nodeOf: checked.checked.nodeOf,
    bindingOf: checked.bindingOf,
    typeOf: type => readType(checked.types, type),
    admit: (work, records) => admitTypePublicationStep(checked.typeWork, work, records) === null,
  };
}

test("a guarded choice reads only the matching allocation and requires declarations without inventing executions", async () => {
  const fixture = await loadFrontFixture();
  const analyze = (select, entry, nominalReferenceView = "preserve-reference") => {
    const source = `
      class Entry { value:boolean; constructor(value:boolean) { ${select === "missing-base" ? "" : "this.value = value;"} } }
      class Enhanced extends Entry {
        readonly bonus:boolean;
        constructor(value:boolean) { super(value); ${select === "missing-own" ? "" : "this.bonus = value;"} }
      }
      function read(value:Entry|string):boolean {
        if (value instanceof Enhanced) {
          ${select === "reassigned" ? 'value = "text";' : ""}
          return value.${select === "missing-base" ? "value" : "bonus"};
        }
        return false;
      }
      export function run():boolean { ${entry} }
    `;
    const raw = analysisInput(fixture, "sdk-minimal", source, ["run"]);
    const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, nominalReferenceView } } };
    return { source, result: analyzeHostProgram(input) };
  };
  const entry = `const plain = new Entry(true);
    return !read(plain) && !read(new Entry(true)) && !read("text") && read(new Enhanced(true));`;
  const unsupported = analyze("initialized", entry, null).result;
  assert.equal(unsupported.kind, "refused");
  assert.deepEqual(unsupported.diagnostics.map(row => row.code.rendered), ["TSONIC_NO_APPLICABLE_NATIVE_CANDIDATE"]);
  const mixed = analyze("initialized", entry).result;
  assert.equal(mixed.kind, "ok", mixed.diagnostics[0]?.message);
  const isolated = analyze("initialized", 'return read("text");').result;
  assert.equal(isolated.kind, "ok", isolated.diagnostics[0]?.message);
  const bodies = isolated.value.modules.flatMap(chapter => chapter.bodies);
  const declarations = bodies.filter(row => row.kind === "declaration");
  assert.equal(declarations.length, 2);
  assert.equal(new Set(declarations.map(row => row.tir.receiver.declaration.owner)).size, 2);
  for (const row of declarations) {
    assert.equal(bodies.some(body => body.kind === "selected" && body.instance.body === row.instance.body), false);
    assert.equal(isolated.value.index.initialization.entries.some(body => body.instance.body === row.instance.body), false);
  }
  const read = bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";read]"));
  const operations = read.mir.blocks.flatMap(block => block.statements.map(statement => statement.value?.operation?.decision?.operation?.kind));
  assert.deepEqual(operations.filter(kind => kind === "class-test" || kind === "native-sum-projection"),
    ["class-test", "native-sum-projection"]);
  for (const select of ["missing-base", "missing-own", "reassigned"]) {
    const { source, result } = analyze(select, entry);
    assert.equal(result.kind, "refused", select);
    assert.equal("value" in result, false);
    assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site.origin.start]),
      [select === "reassigned" ? ["TS2339", source.indexOf("bonus", source.indexOf("return value."))]
        : ["TSONIC_READ_BEFORE_INITIALIZATION", source.indexOf("value.", source.indexOf("return value."))]]);
  }
});

test("specialized interface formals keep the reference of their own applied local", async () => {
  const fixture = await loadFrontFixture();
  const raw = analysisInput(fixture, "sdk-minimal", `
    interface Box<T> { value:T; }
    function pick<T>(box:Box<T>, value:T):T { box; return value; }
    export function chooseBoolean(box:Box<boolean>, value:boolean):boolean { return pick(box, value); }
    export function chooseDouble(box:Box<number>, value:number):number { return pick(box, value); }
  `, ["chooseBoolean", "chooseDouble"]);
  const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, nominalReferenceView: "preserve-reference" } } };
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", checked.diagnostics[0]?.message);
  const chapter = checked.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [box, pick] = chapter.tree.statements.nodes;
  const original = pipelineWiring.bodyAnalysis.analyzeBodyRound;
  const applied = new Map();
  try {
    pipelineWiring.bodyAnalysis.analyzeBodyRound = (deps, round) => {
      if (round.tir.body === pick.tsonic.body) {
        const instance = round.execution.instance;
        const formal = round.mir.locals.find(local => local.role.kind === "parameter" && local.role.index === 0);
        const carrier = deps.typeOf(formal.storage);
        assert.equal(carrier.kind, "declared");
        assert.equal(carrier.definition, box.tsonic.definition);
        const argument = deps.typeOf(carrier.arguments[0]);
        assert.equal(argument.kind, "primitive");
        applied.set(argument.primitive, { instance, formal, holding: deps.sourceObjectHolding });
      }
      return original(deps, round);
    };
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  } finally {
    pipelineWiring.bodyAnalysis.analyzeBodyRound = original;
  }
  assert.deepEqual([...applied.keys()].sort(), ["bool", "float64"]);
  const left = applied.get("bool");
  const right = applied.get("float64");
  assert.deepEqual(left.formal.source, right.formal.source);
  assert.notEqual(left.formal.storage, right.formal.storage);
  for (const [selected, peer] of [[left, right], [right, left]]) {
    const { holding, instance, formal } = selected;
    const account = createAccount(input.limits.dataflow);
    assert.deepEqual(holding(account, instance, formal.source, formal.storage), { kind: "complete", value: "reference" });
    assert.deepEqual(holding(createAccount(input.limits.dataflow), peer.instance, formal.source, formal.storage), { kind: "complete", value: null });
    const { work, entries } = InvocationAccount.stateOf(account);
    assert.deepEqual(holding(createAccount({ ...input.limits.dataflow, maximumWork: work, maximumResultEntries: entries }),
      instance, formal.source, formal.storage), { kind: "complete", value: "reference" });
    for (let maximumWork = 0; maximumWork < work; maximumWork += 1) {
      const cut = createAccount({ ...input.limits.dataflow, maximumWork });
      const refusal = holding(cut, instance, formal.source, formal.storage);
      assert.equal(refusal === accountFailure(cut), true);
      assert.equal(holding(cut, instance, formal.source, formal.storage) === refusal, true);
    }
  }
});

async function captureDispatch() {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box {
      unselected(value:boolean):boolean { return !value; }
      read(value:boolean):boolean { return value; }
    }
    class Peer { read(value:boolean):boolean { return !value; } }
    export function run(flag:boolean):boolean { new Box(); return ((new Box()).read)(flag); }
  `, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [box, peer, run] = checked.tree.statements.nodes;
  const [unselected, read] = box.members.nodes;
  const [peerRead] = peer.members.nodes;
  const [other, returned] = run.body.statements.nodes;
  return { input, captured, box, run, unselected, read, peerRead, other, call: returned.expression };
}

test("a re-exported class selects its own declaration bodies, not executions or a same-named peer", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal");
  const moduleOf = name => fixture.moduleOf(fixture.packageOf("/project"), `src/${name}.ts`);
  const module = moduleOf("main");
  const library = moduleOf("library");
  const files = {
    "main.ts": "export { Cell as PublicCell } from './library.js'; export { Cell as OtherCell } from './peer.js';",
    "library.ts": "export class Cell<T> { read(value:T):T{return value;} }",
    "peer.ts": "export class Cell<T> { other(value:T):T{return value;} }",
  };
  const run = sourceFiles => analyzeHostProgram({ ...input, snapshot: fixture.projectSnapshot({ sourceFiles,
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
    externalEntries: [{ module, name: "PublicCell" }] }) });
  const compiled = run(files);
  assert.equal(compiled.kind, "ok", compiled.diagnostics[0]?.message);
  const { index, modules } = compiled.value;
  const [entry] = index.initialization.external;
  assert.equal(entry.module, module);
  assert.equal(entry.name, "PublicCell");
  assert.deepEqual(entry.storage, []);
  assert.equal(fixture.ids.decodeDefId(entry.definitions[0]).value.module, library);
  const declarations = modules.flatMap(chapter => chapter.bodies.filter(row => row.kind === "declaration"));
  assert.equal(declarations.length, 1);
  assert.equal(declarations[0].tir.receiver.declaration.owner, entry.definitions[0]);
  assert.equal(index.initialization.entries.some(row => row.instance.body === declarations[0].instance.body), false);
  assert.throws(() => run({ ...files, "main.ts": files["main.ts"].replace("export { Cell as PublicCell", "export type { Cell as PublicCell") }),
    /type-only export cannot expose a runtime entry/u);
});

test("open class member MIR uses its own declaration slots without scheduling phantom executions", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Pair<A,B>{constructor(public left:A,public right:B){} first():A{return this.left;} second():B{return this.right;}}
    class Unused<T>{read(value:T):T{return value;}}
    export function expose(value:Pair<boolean,boolean>):Pair<boolean,boolean>{return value;}
  `, ["expose"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const chapter = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [pair, unused] = chapter.tree.statements.nodes;
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const members = pair.members.nodes;
  const open = [...typed.value.bodies.values()].filter(body => typed.value.declarationCodeOf(body) !== null);
  assert.deepEqual(open.map(body => body.owner), members.map(member => member.tsonic.definition));
  assert.deepEqual(open.map(body => typed.value.declarationCodeOf(body).provided), [[2], [0], [0]]);
  assert.equal(typed.value.required.operationsByBody.has(unused.members.nodes[0].tsonic.body), false);
  const analyzed = analyzeTypedSource(input, typed.value, createAccount(input.limits.dataflow));
  assert.equal(analyzed.kind, "ok", analyzed.diagnostics[0]?.message);
  for (const body of open) {
    const identity = instanceKey({ body: body.body, bindings: body.bindings });
    assert.equal(typed.value.required.entriesByInstance.has(identity), false);
    assert.equal(typed.value.required.operationsByBody.has(body.body), false);
    const mir = analyzed.value.mir.get(identity);
    assert.equal(mir.body, body.body);
    assert.deepEqual(mir.entries.map(entry => entry.provided), typed.value.declarationCodeOf(body).provided);
  }
  const [left, right] = open[0].params.map(formal => readType(captured.value.types, formal.tsonic.storage));
  assert.deepEqual([left, right], pair.tsonic.parameters.map(parameter => ({kind:"param", parameter:parameter.declaration})));
});

test("open local initializer code retains its declaring method, receiver and captured formal without a source call", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box<T> {
      constructor(public cell:T){}
      first<U>(input:U):U {const saved=input; return saved;}
      second<U>(input:U):T {const saved=this.cell; return saved;}
    }
    export function expose(value:Box<boolean>):Box<boolean>{return value;}
  `, ["expose"]);
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok", source.diagnostics[0]?.message);
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, source.value, account);
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const analysis = analyzeTypedSource(input, typed.value, account);
  assert.equal(analysis.kind, "ok", analysis.diagnostics[0]?.message);
  const klass = source.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes[0];
  const open = new Map([...typed.value.bodies.values()].filter(body => typed.value.declarationCodeOf(body) !== null).map(body => [body.body,body]));
  for (const [position, method] of klass.members.nodes.slice(1).entries()) {
    const initializer = method.body.statements.nodes[0].declarationList.declarations.nodes[0].tsonic.initializer;
    const local = open.get(initializer);
    const enclosing = open.get(method.tsonic.body);
    assert.deepEqual(local.receiver, { ...enclosing.receiver, role: "local-initializer", member: method.tsonic.definition });
    assert.deepEqual(local.bindings, enclosing.bindings);
    assert.equal(local.captures.length, position === 0 ? 1 : 0);
    assert.equal(typed.value.required.operationsByBody.has(initializer), false);
    const mir = analysis.value.mir.get(instanceKey({ body: enclosing.body, bindings: enclosing.bindings }));
    const calls = mir.blocks.map(block => block.terminator).filter(end => end.kind === "call" && end.callee.kind === "body");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].callee.instance.body, initializer);
    assert.equal(calls[0].callee.captures.length, local.captures.length);
    assert.equal(calls[0].receiver.kind, "place");
  }
});

test("omitted formals, instance initializers and virtual self calls keep declaration code separate from execution", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Cell<T>{
      ready:boolean=true;
      constructor(public value:T,public other:T=value){}
      helper():T{return this.other;}
      read():T{return this.helper();}
    }
    export function expose(value:Cell<boolean>):Cell<boolean>{return value;}
  `, ["expose"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [klass] = module.tree.statements.nodes;
  const [field, constructor, helper, read] = klass.members.nodes;
  const initializer = constructor.parameters.nodes[1].tsonic.initializer;
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, account);
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const analyzed = analyzeTypedSource(input, typed.value, account);
  assert.equal(analyzed.kind, "ok", analyzed.diagnostics[0]?.message);
  const rows = new Map([...typed.value.bodies.values()].filter(body => typed.value.declarationCodeOf(body) !== null)
    .map(body => [body.body, body]));
  assert.equal(rows.size, 5);
  for (const [id, provided] of [[field.tsonic.initializer,[0]], [initializer,[0]], [constructor.tsonic.body,[2,1]],
    [helper.tsonic.body,[0]], [read.tsonic.body,[0]]]) {
    const body = rows.get(id);
    assert.ok(body);
    assert.deepEqual(typed.value.declarationCodeOf(body).provided, provided);
    assert.equal(typed.value.required.operationsByBody.has(id), false);
    assert.equal(body.receiver.declaration.owner, klass.tsonic.definition);
    const mir = analyzed.value.mir.get(instanceKey({ body: id, bindings: body.bindings }));
    assert.deepEqual(mir.entries.map(entry => entry.provided).sort((left, right) => right-left), provided);
    if (id === read.tsonic.body) {
      const calls = mir.blocks.map(block => block.terminator).filter(transfer => transfer.kind === "call");
      assert.equal(calls.length, 1);
      assert.equal(calls[0].callee.kind, "virtual");
      assert.equal(calls[0].callee.slot.carrier, body.receiver.storage);
      assert.equal(calls[0].callee.slot.decision.advertised.declaration, helper.tsonic.definition);
    }
  }
});

test("an open override uses the declaring ancestor rather than a same-named peer or a new slot", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Base<T>{read(first:T,second:T):T{return first;}}
    class Middle<U> extends Base<U>{}
    class Derived<V> extends Middle<V>{read(first:V,second:V):V{return second;} original(first:V,second:V):V{return super.read(first,second);}}
    class Peer<W>{read(first:W,second:W):W{return second;}}
    export function expose(value:Derived<boolean>):Derived<boolean>{return value;}
  `, ["expose"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [base, , derived, peer] = checked.tree.statements.nodes;
  const [ancestor] = base.members.nodes;
  const [override, fresh] = derived.members.nodes;
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const declared = new Map();
  for (const body of typed.value.bodies.values()) {
    const code = typed.value.declarationCodeOf(body);
    if (code === null) continue;
    declared.set(body.owner, code);
    assert.equal(typed.value.required.operationsByBody.has(body.body), false);
  }
  assert.equal(declared.size, 3);
  assert.deepEqual(declared.get(ancestor.tsonic.definition), { provided: [2] });
  assert.deepEqual(declared.get(override.tsonic.definition), { provided: [2], inheritedMember: ancestor.tsonic.definition });
  assert.deepEqual(declared.get(fresh.tsonic.definition), { provided: [2], inheritedMember: null });
  assert.equal(declared.has(peer.members.nodes[0].tsonic.definition), false);
});

for (const generic of [true, false]) test(`an exposed non-generic class retains its method declaration without a call (generic method: ${generic})`, async () => {
  const fixture = await loadFrontFixture();
  const binder = generic ? "<U>" : "";
  const storage = generic ? "U" : "boolean";
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box{choose${binder}(first:${storage},second:${storage}):${storage}{return second;}}
    class Peer{choose${binder}(first:${storage},second:${storage}):${storage}{return first;}}
    export function expose(value:Box):Box{return value;}
  `, ["expose"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [box] = checked.tree.statements.nodes;
  const [method] = box.members.nodes;
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const declarations = [...typed.value.bodies.values()].filter(body => typed.value.declarationCodeOf(body) !== null);
  assert.equal(declarations.length, 1);
  const [body] = declarations;
  assert.equal(body.owner, method.tsonic.definition);
  assert.deepEqual(body.lexicalBindings.classBindings, []);
  assert.deepEqual(body.lexicalBindings.methodBindings, generic ? [{ kind: "rigid", parameter: method.tsonic.parameters[0].declaration }] : []);
  assert.deepEqual(typed.value.declarationCodeOf(body).provided, [2]);
  assert.equal(typed.value.required.operationsByBody.has(method.tsonic.body), false);
});

test("public class ABI follows cyclic field and method types, not private signatures or peer declarations", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Peer{read():boolean{return false;}}
    class Leaf{read():boolean{return true;}}
    class Branch{parent:Root|undefined; select(leaf:Leaf){return leaf;}}
    class Root{branch:Branch|undefined; private hidden(peer:Peer):Peer{return peer;}}
    export function expose(value:Root):Root{return value;}
  `, ["expose"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const chapter = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [peer, leaf, branch, root] = chapter.tree.statements.nodes;
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const declarations = [...typed.value.bodies.values()].filter(body => typed.value.declarationCodeOf(body) !== null);
  assert.deepEqual(declarations.map(body => body.owner).sort(), [
    leaf.members.nodes[0].tsonic.definition, branch.members.nodes[1].tsonic.definition, root.members.nodes[1].tsonic.definition,
  ].sort());
  assert.equal(declarations.some(body => body.owner === peer.members.nodes[0].tsonic.definition), false);
  for (const body of declarations) assert.equal(typed.value.required.operationsByBody.has(body.body), false);
});

test("a constructed class receiver demands the selected method entry, not its loaded siblings", async () => {
  const { input, captured, box, run, unselected, read, peerRead, call } = await captureDispatch();
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const { operationsByBody, dependencies } = typed.value.required;
  const chosenEntries = operationsByBody.get(read.tsonic.body);
  assert.equal(chosenEntries?.length, 1);
  const [chosen] = chosenEntries;
  assert.equal(chosen.execution.provided, 1);
  assert.deepEqual(chosen.execution.instance.bindings.bindings.selfBindings.map(binding => binding.owner), [box.tsonic.definition]);
  assert.equal(typed.value.placedSignatureByKey(instanceKey(chosen.execution.instance))?.request?.definition, read.tsonic.definition);
  assert.equal(operationsByBody.has(unselected.tsonic.body), false);
  assert.equal(operationsByBody.has(peerRead.tsonic.body), false);
  const matching = dependencies.filter(edge => edge.at.body === run.tsonic.body && edge.at.node === call.id);
  assert.deepEqual(matching.map(edge => [edge.reason, edge.target.execution.instance.body, edge.target.execution.provided]),
    [["dispatch", read.tsonic.body, 1]]);
  const chapter = typed.value.modules.get(input.snapshot.entryPoint);
  const selectedRun = chapter.bodies.find(body => body.body === run.tsonic.body && body.bindings.kind === "instantiated");
  const selectedCall = selectedRun.root.statements.nodes[1].expression.tsonic.application.decision;
  assert.equal(selectedCall.kind, "virtual");
  assert.equal(selectedCall.callee.receiver, call.tsonic.application.value.receiver);
});

test("ordinary structural parameters return the original reference with an unrelated provider registered", async () => {
  const fixture = await loadFrontFixture();
  const { create } = layoutInput(fixture, { library: fixture.sdk.barebonesLibContent +
    "\ntype View<T> = { readonly [Key in keyof T]: T[Key] };\ntype Forward<T> = View<T>;" });
  for (const annotation of ["Box", "{ readonly enabled: boolean }", "View<Box>", "Alias", "Forward<Box>", "(View<Box> | undefined)"]) {
    const raw = create(`type Box = { readonly enabled: boolean };
      type Alias = View<Box>;
      export function keep(first: ${annotation}, second: ${annotation}) { return second; }`);
    const input = { ...raw, snapshot: { ...raw.snapshot, contributions: { ...raw.snapshot.contributions,
      externalEntries: [{ module: raw.snapshot.entryPoint, name: "keep" }] } } };
    const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const selected = chapter.bodies.find(body => body.kind === "selected" && body.tir.owner.endsWith(";keep]"));
    const summary = bodySummaries(summaries, selected.instance).find(row => row.key.execution.provided === 2);
    const producers = summary.arena.origins[summary.result].producers.map(bound =>
      summary.arena.producers[summary.arena.boundProducers[bound].producer]);
    assert.deepEqual(producers.map(row => [row.kind, row.index, row.path]), [["parameter", 1, null]]);
  }
  const input = create("export function keep(flag: Forward<boolean>, pair: readonly [boolean, boolean]): boolean { return flag; }");
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const checked = captured.value;
  const module = checked.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const keep = module.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration" && node.name.text === "keep");
  const body = checked.checked.bodies.get(keep.tsonic.body);
  const reader = checkedObjectReader(checked);
  for (const [index, kind] of ["primitive", "tuple"].entries()) {
    const parameter = keep.parameters.nodes[index];
    const storage = parameter.tsonic.declaredType.value;
    assert.equal(readType(checked.types, storage).kind, kind);
    assert.equal(checkedSourceObjectHoldingOf(body, parameter.tsonic.declaration.local, storage, reader), null);
  }
});

test("a registered declaration provider does not erase observed ordinary class storage", async () => {
  const fixture = await loadFrontFixture();
  const { create } = layoutInput(fixture);
  for (const [field, arguments_] of [["readonly flag:boolean = true;", ""], ["constructor(readonly flag:boolean) {}", "flag"]]) {
    const input = create(`class Box { ${field} read():boolean { return this.flag; } }
export function run(flag:boolean):boolean { return new Box(${arguments_}).read(); }`);
    const snapshot = { ...input.snapshot, contributions: { ...input.snapshot.contributions,
      externalEntries: [{ module: input.snapshot.entryPoint, name: "run" }] } };
    const result = analyzeHostProgram({ ...input, snapshot });
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const chapter = result.value.modules.find(row => row.module === snapshot.entryPoint);
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";Box/read]"));
    const [fieldPlace] = selected.mir.places.filter(row => row.base.kind === "place" && row.base.projection.kind === "field");
    assert.ok(fieldPlace);
    assert.equal(selected.mir.places[fieldPlace.base.place].base.kind, "local");
    assert.equal(fieldPlace.base.projection.member.decision.location.kind, "data");
  }
});

test("an own constructor initializes the same readonly field that the ordinary receiver reads", async () => {
  const fixture = await loadFrontFixture();
  const { create } = layoutInput(fixture);
  const raw = create(`
class Box {
  readonly flag:boolean;
  constructor(flag:boolean) { this.flag = !flag; }
  read():boolean { return this.flag; }
}
export function run(flag:boolean):boolean { return new Box(flag).read(); }`);
  const snapshot = { ...raw.snapshot, contributions: { ...raw.snapshot.contributions,
    externalEntries: [{ module: raw.snapshot.entryPoint, name: "run" }] } };
  const input = { ...raw, snapshot };
  const program = analyzeHostProgram(input);
  assert.equal(program.kind, "ok", program.diagnostics[0]?.message);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const source = captured.value.modules.find(row => row.module.module === snapshot.entryPoint).module;
  const box = source.tree.statements.nodes.find(node => node.kind === "ClassDeclaration" && node.name?.text === "Box");
  const writtenConstructor = box.members.nodes.find(node => node.kind === "Constructor");
  const writtenGetter = box.members.nodes.find(node => node.kind === "MethodDeclaration");
  const access = writtenConstructor.body.statements.nodes[0].expression.left;
  const checked = captured.value;
  const sourceBody = checked.checked.bodies.get(writtenConstructor.tsonic.body);
  const reader = checkedObjectReader(checked);
  const selected = checkedSourceObjectFieldsOf(sourceBody, reader).field(access);
  assert.equal(selected.kind, "class-receiver");
  assert.notEqual(selected.initialization.write, null);
  assert.equal(checkedSourceObjectFieldsOf({ ...sourceBody, owner: writtenGetter.tsonic.definition }, reader).field(access), null);
  const { bodies } = program.value.modules.find(row => row.module === snapshot.entryPoint);
  const constructor = bodies.find(row => row.kind === "selected" && row.tir.owner === writtenConstructor.tsonic.definition);
  const getter = bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";Box/read]"));
  assert.ok(constructor);
  assert.ok(getter);
  const fieldOf = body => body.mir.places.find(row => row.base.kind === "place" && row.base.projection.kind === "field");
  const write = fieldOf(constructor);
  const read = fieldOf(getter);
  assert.ok(write);
  assert.ok(read);
  assert.equal(write.base.projection.member.decision.primary, read.base.projection.member.decision.primary);
  assert.equal(write.base.projection.member.decision.write, read.base.projection.member.decision.read);
  assert.equal(read.base.projection.member.decision.write, null);
  assert.equal(constructor.mir.locals[constructor.mir.places[write.base.place].base.local].role.kind, "receiver");
  const assignment = constructor.mir.blocks.flatMap(block => block.statements)
    .find(statement => statement.kind === "assign" && constructor.mir.places[statement.place] === write);
  assert.ok(assignment);
});

test("a selected base initializer is not a layout observation in a provider profile", async () => {
  const fixture = await loadFrontFixture();
  const { create } = layoutInput(fixture);
  const raw = create(`
class Base { constructor(readonly flag:boolean) {} }
class Derived extends Base {
  constructor(flag:boolean) { super(!flag); }
  read():boolean { return !this.flag; }
}
export function run(flag:boolean):boolean { return new Derived(flag).read(); }`);
  const snapshot = { ...raw.snapshot, contributions: { ...raw.snapshot.contributions,
    externalEntries: [{ module: raw.snapshot.entryPoint, name: "run" }] } };
  const input = { ...raw, snapshot };
  const program = analyzeHostProgram(input);
  assert.equal(program.kind, "ok", program.diagnostics[0]?.message);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const source = captured.value.modules.find(row => row.module.module === snapshot.entryPoint).module;
  const derived = source.tree.statements.nodes.find(node => node.kind === "ClassDeclaration" && node.name?.text === "Derived");
  const constructor = derived.members.nodes.find(node => node.kind === "Constructor");
  const call = constructor.body.statements.nodes[0].expression;
  assert.equal(call.tsonic.application.value.kind, "base-initialization");
  assert.deepEqual(call.tsonic.observation, { kind: "available", value: null });
  assert.equal(call.tsonic.core.provider.kind, "unavailable");
  const chapter = program.value.modules.find(row => row.module === snapshot.entryPoint);
  const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner === constructor.tsonic.definition);
  assert.equal(body.layoutValues, null);
  const transfers = body.mir.blocks.filter(row => row.terminator.kind === "call" && row.terminator.callee.kind === "construction");
  assert.equal(transfers.length, 1);
  assert.equal(transfers[0].terminator.tir.node, call.id);
});

test("a registered provider does not replace an authored interface dispatch", async () => {
  const fixture = await loadFrontFixture();
  const { create } = layoutInput(fixture);
  const raw = create(`
interface View { read():boolean; }
class First implements View { constructor(readonly flag:boolean) {} read():boolean { return this.flag; } }
class Second implements View { constructor(readonly flag:boolean) {} read():boolean { return !this.flag; } }
function through(value:View):boolean { return value.read(); }
export function run(flag:boolean):boolean { return through(new First(flag)) !== through(new Second(flag)); }`);
  const snapshot = { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, nominalReferenceView: "preserve-reference" },
    contributions: { ...raw.snapshot.contributions,
      externalEntries: [{ module: raw.snapshot.entryPoint, name: "run" }] } };
  const input = { ...raw, snapshot };
  const program = analyzeHostProgram(input);
  assert.equal(program.kind, "ok", program.diagnostics[0]?.message);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const source = captured.value.modules.find(row => row.module.module === snapshot.entryPoint).module;
  const view = source.tree.statements.nodes.find(node => node.kind === "InterfaceDeclaration" && node.name.text === "View");
  const through = source.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration" && node.name?.text === "through");
  const formalType = through.parameters.nodes[0].type;
  for (const represented of [view, formalType]) {
    assert.deepEqual(represented.tsonic.core.provider, { kind: "available", value: null });
    assert.equal(represented.tsonic.core.markers.kind, "available");
  }
  const call = through.body.statements.nodes[0].expression;
  assert.deepEqual(call.tsonic.core.provider, { kind: "available", value: null });
  const chapter = program.value.modules.find(row => row.module === snapshot.entryPoint);
  const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner === through.tsonic.definition);
  const dispatch = body.mir.blocks.find(row => row.terminator.kind === "call" && row.terminator.callee.kind === "virtual");
  assert.equal(dispatch.terminator.tir.node, call.id);
  assert.equal(dispatch.terminator.callee.slot.decision.advertised.declaration, view.members.nodes[0].tsonic.definition);
});

test("an allocated interface implementation retains declaration entries but no artificial invocation", async () => {
  const fixture = await loadFrontFixture();
  const raw = analysisInput(fixture, "sdk-minimal", `
    interface Reader { read():boolean; spare():boolean; }
    class Base { spare():boolean {throw false;} }
    class Chosen extends Base implements Reader { read():boolean {return true;} unrelated():boolean {return false;} }
    class Peer implements Reader {read():boolean {return false;} spare():boolean {return true;}}
    export function run():boolean {return new Chosen().read();}
  `, ["run"]);
  const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, nominalReferenceView: "preserve-reference" } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const [,base,chosen,peer] = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes;
  const { result, inventory } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const selected = result.value.modules.find(row => row.module === input.snapshot.entryPoint).bodies.filter(row => row.kind === "selected");
  const spare = base.members.nodes[0].tsonic.body;
  assert.deepEqual(selected.find(row => row.instance.body === spare)?.mir.entries.map(row => row.provided), [0]);
  assert.equal(selected.some(row => row.instance.body === chosen.members.nodes[1].tsonic.body), false);
  assert.equal(selected.some(row => peer.members.nodes.some(member => member.tsonic.body === row.instance.body)), false);
  assert.equal(inventory.dependencies.some(edge => edge.target.kind === "body" && edge.target.execution.instance.body === spare), false);
});

test("an externally exposed class needs its implemented slot without an allocation or call", async () => {
  const fixture = await loadFrontFixture();
  for (const signature of ["(value:Chosen):Chosen", "(value:Chosen[]):Chosen[]"]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      interface Reader {read():boolean;}
      class Chosen implements Reader { read():boolean {return true;} spare():boolean {return false;} }
      class Peer implements Reader { read():boolean {throw false;} }
      export function identity${signature} {return value;}
    `, ["identity"]);
    const { result, inventory } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const selected = result.value.modules.find(module => module.module === input.snapshot.entryPoint).bodies.filter(row => row.kind === "selected");
    const implementation = selected.find(row => row.tir.owner.endsWith(";Chosen/read]"));
    assert.deepEqual(implementation?.mir.entries.map(entry => entry.provided), [0]);
    assert.equal(selected.some(row => /;(?:Peer\/read|Chosen\/spare)\]$/u.test(row.tir.owner)), false);
    assert.equal(inventory.dependencies.some(edge => edge.target.kind === "body" && edge.target.execution.instance.body === implementation.instance.body), false);
  }
});

for (const inherited of [false, true]) test(`an incoming interface invokes only its declared method with open receiver and parameter effects (inherited: ${inherited})`, async () => {
  const fixture = await loadFrontFixture();
  const { create } = layoutInput(fixture);
  const raw = create(`
    interface Reader { echo(value:Reader):Reader; spare():boolean; }
    ${inherited ? "interface Child extends Reader { other():boolean; }" : ""}
    class Peer implements Reader { echo(value:Reader):Reader {return this;} spare():boolean {return true;} }
    export function invoke(reader:${inherited ? "Child" : "Reader"}, value:Reader):Reader {return reader.echo(value);}
  `);
  const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, nominalReferenceView: "preserve-reference" },
    contributions: { ...raw.snapshot.contributions, externalEntries: [{ module: raw.snapshot.entryPoint, name: "invoke" }] } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const statements = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes;
  const reader = statements.find(row => row.kind === "InterfaceDeclaration" && row.name.text === "Reader");
  const peer = statements.find(row => row.kind === "ClassDeclaration" && row.name.text === "Peer");
  const invoke = statements.find(row => row.kind === "FunctionDeclaration" && row.name.text === "invoke");
  const [method] = reader.members.nodes;
  const { result, inventory, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const edges = inventory.dependencies.filter(edge => edge.reason === "dispatch" && edge.at.body === invoke.tsonic.body);
  assert.equal(edges.length, 1);
  const [{ at, target }] = edges;
  assert.equal(at.node, invoke.body.statements.nodes[0].expression.id);
  assert.equal(target.kind, "declared");
  assert.equal(target.execution.provided, 1);
  assert.equal(target.execution.request.definition, method.tsonic.definition);
  const self = target.execution.request.bindings.bindings.selfBindings.at(-1);
  assert.equal(self.owner, reader.tsonic.definition);
  assert.equal(self.type, invoke.parameters.nodes[1].type.tsonic.type.value);
  assert.equal(self.type === invoke.parameters.nodes[0].type.tsonic.type.value, !inherited);
  const summary = summaries.find(row => summaryKey(row.key) === summaryKey(target));
  assert.deepEqual(summary.parameters.map(row => [row.slot, row.reads.kind, row.writes.kind]),
    [[{ kind: "receiver" }, "open", "open"], [{ kind: "parameter", index: 0 }, "open", "open"]]);
  assert.deepEqual([summary.returns, summary.unwinds, summary.arena.origins[summary.result].kind], [true, true, "open"]);
  assert.equal(inventory.dependencies.some(edge => edge.target.kind === "body" && edge.target.execution.instance.body === peer.members.nodes[0].tsonic.body), false);
});

test("two concrete arguments reach different implementations through one physical interface formal", async () => {
  const fixture = await loadFrontFixture();
  const raw = analysisInput(fixture, "sdk-minimal", `
    interface Shape { area(): number; }
    class Square implements Shape { constructor(readonly side: number) {} area(): number { return this.side * this.side; } }
    class Circle implements Shape { constructor(readonly side: number) {} area(): number { return this.side; } }
    class Peer implements Shape { area(): number { return 5.5; } }
    function through(shape: Shape): number { return shape.area(); }
    export function main(): number { return through(new Square(2)) + through(new Circle(3)); }
  `, ["main"]);
  const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, nominalReferenceView: "preserve-reference" } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [shape, square, circle, peer, through] = checked.tree.statements.nodes;
  const [squareMethod, circleMethod] = [square, circle].map(row => row.members.nodes[1]);
  const at = through.body.statements.nodes[0].expression.id;
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, account);
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const { result: analyzed, inventory, summaries } = observeAnalysis(() => analyzeTypedSource(input, typed.value, account));
  assert.equal(analyzed.kind, "ok", analyzed.diagnostics[0]?.message);
  const edges = inventory.dependencies.filter(edge => edge.reason === "dispatch" && edge.at.body === through.tsonic.body && edge.at.node === at);
  assert.equal(edges.length, 2);
  assert.deepEqual(edges.map(edge => [edge.dependent.environment.formals[0].formal,
    edge.dependent.environment.formals[0].reached.bindings.selfBindings.at(-1).owner,
    edge.target.execution.instance.body]), [
    [0, square.tsonic.definition, squareMethod.tsonic.body], [0, circle.tsonic.definition, circleMethod.tsonic.body],
  ]);
  assert.equal(typed.value.required.operationsByBody.has(peer.members.nodes[0].tsonic.body), false);
  const summary = summaries.find(row => summaryKey(row.key) === summaryKey({ kind: "body", execution: edges[0].dependent }));
  const fields = summary.initialization.points.filter(row => row.kind === "field-need");
  assert.ok(fields.length > 0);
  assert.equal(fields.every(row => row.subject.kind === "parameter" && row.subject.index === 0 && row.witness.via.length === 1), true);
  const { result, inventory: resultInventory, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const selected = chapter.bodies.find(row => row.kind === "selected" && row.instance.body === through.tsonic.body);
  assert.deepEqual(selected.mir.entries.map(row => row.provided), [1]);
  assert.equal(bodySummaries(resultSummaries, selected.instance).length, 2);
  const virtual = selected.mir.blocks.find(block => block.terminator.kind === "call" && block.terminator.tir.node === at).terminator;
  assert.equal(virtual.callee.kind, "virtual");
  assert.equal(virtual.callee.slot.decision.api.declaration, shape.members.nodes[0].tsonic.definition);
  assert.equal(bodySummaries(resultSummaries, selected.instance).every(row => row.key.execution.environment?.formals?.[0]?.formal === 0), true);
  const contextual = resultInventory.dependencies.filter(row => row.reason === "dispatch"
    && row.dependent.instance.body === through.tsonic.body);
  assert.equal(contextual.length, 2);
  assert.equal(contextual.every(row => row.dependent.environment?.formals?.[0]?.formal === 0), true);
});

test("a constructed receiver applies the exact selected virtual execution and publishes its activation", async () => {
  const { input, run, read, call } = await captureDispatch();
  const { result, inventory: resultInventory } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.body === run.tsonic.body);
  const callee = chapter.bodies.find(row => row.kind === "selected" && row.tir.body === read.tsonic.body);
  const block = caller.mir.blocks.find(row => row.terminator.kind === "call" && row.terminator.tir.node === call.id);
  assert.equal(block.terminator.callee.kind, "virtual");
  assert.equal(block.terminator.receiver.kind, "place");
  const related = resultInventory.dependencies.filter(edge =>
    edge.at.body === caller.tir.body && edge.at.node === call.id);
  assert.deepEqual(related.map(edge => [edge.reason, edge.target.execution.instance.body, edge.target.execution.provided]),
    [["dispatch", callee.tir.body, 1]]);
  const allocations = caller.mir.blocks.filter(row => row.terminator.kind === "allocate-reference");
  assert.equal(allocations.length, 2);
  assert.equal(block.terminator.receiver.place, allocations[1].terminator.destination);
  assert.notEqual(block.terminator.receiver.place, allocations[0].terminator.destination);
  const supplied = block.terminator.arguments[0].operand;
  assert.equal(supplied.kind, "place");
  assert.equal(block.terminator.arguments.length, 1);
});

test("a factory receiver takes its virtual target from the actual returned allocation", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box {
      constructor(public flag: boolean) {}
      read(): boolean { return this.flag; }
    }
    function make(flag: boolean): Box { return (new Box(flag)); }
    export function run(flag: boolean): boolean { return make(flag).read(); }
  `, ["run"]);
  const { result, inventory: resultInventory, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const factory = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";make]"));
  const reader = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";Box/read]"));
  const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
  const statement = caller.tir.root.statements.nodes[0];
  const actual = statement.expression;
  const callee = actual.expression.expression;
  const dependencies = resultInventory.dependencies.filter(edge => edge.at.body === caller.tir.body);
  assert.deepEqual(dependencies.map(edge => [edge.reason, edge.at.node, edge.target.execution.instance.body]).sort(), [
    ["call", callee.id, factory.tir.body], ["dispatch", actual.id, reader.tir.body],
  ]);
  const operations = caller.mir.blocks.map(row => row.terminator);
  const create = operations.find(row => row.kind === "call" && row.tir.node === callee.id);
  const read = operations.find(row => row.kind === "call" && row.tir.node === actual.id);
  assert.deepEqual(read.receiver, { kind: "place", place: create.destination });
  const [constructed] = bodySummaries(resultSummaries, factory.instance);
  assert.deepEqual(constructed.arena.origins[constructed.result].producers.map(bound =>
    constructed.arena.producers[constructed.arena.boundProducers[bound].producer].kind), ["allocation"]);

  const borrowed = analyzeHostProgram(analysisInput(fixture, "sdk-minimal", `
    class Box { read(): boolean { return true; } }
    function same(value: Box): Box { return value; }
    export function run(value: Box): boolean { return same(value).read(); }
  `, ["run"]));
  assert.equal(borrowed.kind, "refused");
  assert.equal(borrowed.diagnostics.some(row => row.source === "pipeline"
    && row.message === "The virtual call has no verified construction and placed implementation for its actual receiver."), true);
});

test("the retained dispatch reader returns its selected role and refuses before reading a stopped operand", async () => {
  const { input, captured, call } = await captureDispatch();
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, account);
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const { result: analyzed, inventory } = observeAnalysis(() => analyzeTypedSource(input, typed.value, account));
  assert.equal(analyzed.kind, "ok", JSON.stringify(analyzed.diagnostics));
  const edge = inventory.dependencies.find(row => row.at.node === call.id && row.reason === "dispatch");
  assert.equal(edge.target.kind, "body");
  const dispatchAt = typed.value.required.dispatchAt;
  assert.equal(dispatchAt(account, edge.dependent, edge.at, "method").value.target, edge.target);
  assert.deepEqual(dispatchAt(account, edge.dependent, edge.at, "getter"), { kind: "complete", value: null });
  const unread = new Proxy({}, { get() { assert.fail("The stopped reader does not open its later operand."); } });
  for (const dimension of ["work", "result-entries"]) {
    const stopped = createAccount({ maximumWork: 0, maximumResultEntries: 0 });
    const original = dimension === "work" ? chargeWork(stopped, 1) : chargeResultEntries(stopped, 1);
    assert.equal(dispatchAt(stopped, unread, unread, "method") === original, true);
  }
});

test("an applied receiver field read uses the normal exit of its actual placed initializer", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box {
      other: boolean = false;
      flag: boolean = true;
      read(): boolean { return this.flag; }
    }
    export function run(): boolean { return ((new Box()).read)(); }
  `, ["run"]);
  const { result, summaries: resultSummaries, inventory: resultInventory } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
  const initializers = caller.mir.blocks.map(row => row.terminator).filter(row => row.kind === "call" && row.callee.kind === "construction");
  const [sibling, initialize] = initializers;
  assert.equal(initializers.length, 2);
  const next = caller.mir.blocks[initialize.next].terminator;
  assert.equal(next.kind, "call");
  assert.equal(next.callee.kind, "virtual");
  assert.deepEqual(initialize.receiver, next.receiver);
  const placed = caller.mir.places[initialize.destination];
  assert.equal(placed.base.projection.kind, "initialization-field");
  const dispatch = resultInventory.dependencies.find(row => row.reason === "dispatch" && row.at.node === next.tir.node);
  const summary = resultSummaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === dispatch.target.execution.instance.body);
  const receiver = summary.parameters.find(row => row.slot.kind === "receiver");
  const [path] = receiver.reads.paths;
  assert.equal(receiver.reads.paths.length, 1);
  const select = summary.arena.projections[path].projection.member;
  assert.equal(select.decision.primary, placed.base.projection.field.owner);
  const { projectedFields } = await import("../../packages/host/dist/analyses/body/projected-fields.js");
  const facts = bodySummaries(resultSummaries, caller.instance).find(row => row.key.execution.provided === 0);
  const actualPath = facts.arena.projections.find(row => row.projection.kind === "field"
    && row.projection.member.decision.primary === select.decision.primary).id;
  const account = createAccount(input.limits.dataflow);
  const projections = projectedFields(caller.mir, account, null, 0, field =>
    ({ kind: "complete", value: field.owner === select.decision.primary ? select : null }), member => {
    assert.equal(member === select, true);
    return actualPath;
  }, () => assert.fail("An owned allocation does not borrow an incoming receiver field."),
  () => assert.fail("An owned allocation does not reclassify an incoming receiver field."));
  assert.equal(projections.kind, "complete");
  const field = projections.value;
  const receiverPlace = caller.mir.blocks.find(row => row.terminator.kind === "allocate-reference").terminator.destination;
  assert.equal(receiverPlace, next.receiver.place);
  const before = field.rebind(null, receiverPlace, "empty");
  assert.equal(before.kind, "complete");
  assert.deepEqual(field.readAt(before.value, receiverPlace, select), { kind: "complete", value: "uninitialized" });
  const placement = operation => caller.mir.blocks.find(block => block.terminator === operation).id;
  const completed = operation => resultSummaries.find(row => row.key.kind === "body"
    && row.key.execution.instance.body === operation.callee.execution.instance.body);
  const crossed = field.initialize(before.value, sibling, placement(sibling), completed(sibling),
    () => assert.fail("An unrelated initializer must not read its value."));
  assert.equal(crossed.kind, "complete");
  assert.deepEqual(field.readAt(crossed.value, receiverPlace, select), { kind: "complete", value: "uninitialized" });
  const ready = field.initialize(crossed.value, initialize, placement(initialize), completed(initialize), () => 0);
  assert.equal(ready.kind, "complete");
  assert.deepEqual(field.readAt(ready.value, receiverPlace, select), { kind: "complete", value: "initialized" });
  const meter = InvocationAccount.stateOf(account);
  const original = chargeWork(account, meter.limits.maximumWork - meter.work + 1);
  const unread = new Proxy(select, { get() { assert.fail("A stopped field proof does not read the next selection."); } });
  assert.equal(field.readAt(ready.value, receiverPlace, unread) === original, true);
  assert.equal(field.readAt(null, receiverPlace, unread) === original, true);
});

test("distinct reached classes share a physical constructor entry without sharing its execution identity", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Base<T> { constructor(public saved: T) {} }
    class Left<T> extends Base<T> { constructor(value:T) { super(value); } }
    class Right<T> extends Base<T> { constructor(value:T) { super(value); } }
    export function run(flag:boolean):boolean {
      new Base<boolean>(flag);
      new Left<boolean>(flag);
      new Right<boolean>(flag);
      return flag;
    }
  `, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [base, left, right] = checked.tree.statements.nodes;
  const body = base.members.nodes[0].tsonic.body;
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, account);
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const { result: analyzed, inventory } = observeAnalysis(() => analyzeTypedSource(input, typed.value, account));
  assert.equal(analyzed.kind, "ok", JSON.stringify(analyzed.diagnostics));
  const edges = inventory.dependencies.filter(row => row.reason === "constructor" && row.target.execution.instance.body === body);
  const [leftEdge, rightEdge] = edges.filter(row => row.target.execution.environment !== undefined);
  assert.equal(edges.length, 3);
  assert.deepEqual([leftEdge, rightEdge].map(row => row.target.execution.environment.receiver.bindings.selfBindings.at(-1).owner),
    [left.tsonic.definition, right.tsonic.definition]);
  const { result: program, summaries: programSummaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(program.kind, "ok", JSON.stringify(program.diagnostics));
  const chapter = program.value.modules.find(row => row.module === checked.module);
  const selected = chapter.bodies.filter(row => row.kind === "selected" && row.instance.body === body);
  assert.equal(selected.length, 1);
  const [constructor] = selected;
  assert.deepEqual(constructor.mir.entries.map(row => row.provided), [1]);
  assert.deepEqual(bodySummaries(programSummaries, constructor.instance).map(row => row.key.execution.provided), [1, 1, 1]);
  const executions = bodySummaries(programSummaries, constructor.instance).map(row => row.key.execution);
  assert.equal(executions.filter(row => row.environment === undefined).length, 1);
  const finalClasses = executions.filter(row => row.environment !== undefined).map(row => {
    const { type, bindings } = row.environment.receiver;
    assert.equal(bindings.selfBindings.at(-1).type, type);
    return program.value.index.types.terms[type].definition;
  });
  assert.deepEqual(finalClasses.toSorted(), [left.tsonic.definition, right.tsonic.definition].toSorted());
});

test("the same base constructor dispatches through the actual lexical or reached receiver", async () => {
  const fixture = await loadFrontFixture();
  const raw = analysisInput(fixture, "sdk-minimal", `
    class Base {
      observed: boolean;
      constructor() { this.observed = this.read(); }
      read(): boolean { return false; }
    }
    class Derived extends Base {
      flag: boolean = true;
      constructor() { super(); }
      override read(): boolean { const untouched: boolean = true; return this.flag; }
    }
    export function run(): boolean {
      new Base();
      const value = new Derived();
      return value.observed;
    }
  `, ["run"]);
  const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, derivedFieldInitialization: "before-base" } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [base, derived] = checked.tree.statements.nodes;
  const [, constructor, baseRead] = base.members.nodes;
  const [, , derivedRead] = derived.members.nodes;
  const application = constructor.body.statements.nodes[0].expression.right;
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, account);
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const { result: analysis, inventory, summaries } = observeAnalysis(() => analyzeTypedSource(input, typed.value, account));
  assert.equal(analysis.kind, "ok", JSON.stringify(analysis.diagnostics));
  const edges = inventory.dependencies.filter(row => row.reason === "dispatch" && row.at.body === constructor.tsonic.body && row.at.node === application.id);
  assert.equal(edges.length, 2);
  const ordinary = edges.find(row => row.dependent.environment === undefined);
  const applied = edges.find(row => row.dependent.environment !== undefined);
  assert.equal(ordinary.target.execution.instance.body, baseRead.tsonic.body);
  assert.equal(applied.target.execution.instance.body, derivedRead.tsonic.body);
  const selected = typed.value.required.dispatchAt(account, applied.dependent, applied.at, "method");
  assert.equal(selected.kind, "complete");
  assert.equal(selected.value.signature, typed.value.bodies.get(instanceKey(applied.target.execution.instance)).signature);
  const { mir } = analysis.value;
  const required = summaries.find(row => summaryKey(row.key) === summaryKey(applied.target));
  const point = required.initialization.points.find(row => row.kind === "field-need");
  const graph = mir.get(instanceKey(applied.target.execution.instance));
  const { block, statement } = point.at.point;
  assert.deepEqual(point.subject, { kind: "receiver" });
  assert.equal(graph.places[point.place].base.kind, "place");
  const site = statement === null ? graph.blocks[block].terminator : graph.blocks[block].statements[statement];
  assert.equal(site.tir.body, derivedRead.tsonic.body);
  assert.deepEqual(point.witness.read.value, { body: derivedRead.tsonic.body, node: derivedRead.body.statements.nodes[1].expression.id });
  const ordinarySummary = summaries.find(row => summaryKey(row.key) === summaryKey(ordinary.target));
  assert.ok(ordinarySummary);
  assert.notEqual(required, ordinarySummary);
  const published = analyzeHostProgram(input);
  assert.equal(published.kind, "ok", JSON.stringify(published.diagnostics));
  const chapter = published.value.modules.find(module => module.module === input.snapshot.entryPoint);
  const body = chapter.bodies.find(body => body.kind === "selected" && body.instance.body === constructor.tsonic.body);
  assert.equal(body.mir.entries.length, 1);
  assert.equal(body.mir.blocks.some(block => block.terminator.kind === "call" && block.terminator.callee.kind === "virtual"
    && block.terminator.tir.node === application.id), true);
});

test("the reached override reports its original field read when the field is initialized after base", async () => {
  const fixture = await loadFrontFixture();
  const source = fieldWrite => `
    class Base {
      observed: boolean;
      constructor() { this.observed = this.read(); }
      read(): boolean { return false; }
    }
    class Derived extends Base {
      flag: boolean = true;
      constructor() { super(); }
      override read(): boolean { ${fieldWrite} return this.flag; }
    }
    export function run(): boolean {
      const value = new Derived();
      return value.observed;
    }
  `;
  const inputFor = fieldWrite => {
    const input = analysisInput(fixture, "sdk-minimal", source(fieldWrite), ["run"]);
    return { ...input, snapshot: { ...input.snapshot, nativeFacts: { ...input.snapshot.nativeFacts, derivedFieldInitialization: "after-base" } } };
  };
  const input = inputFor("");
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const derived = checked.tree.statements.nodes[1];
  const read = derived.members.nodes[2].body.statements.nodes[0].expression;
  assert.equal(read.kind, "PropertyAccessExpression");
  const refused = analyzeHostProgram(input);
  assert.equal(refused.kind, "refused");
  assert.equal("value" in refused, false);
  assert.deepEqual(refused.diagnostics.map(row => [row.code.rendered, row.site]),
    [["TSONIC_READ_BEFORE_INITIALIZATION", { kind: "source", origin: read.origin }]]);
  const early = analyzeHostProgram(inputFor("this.flag = false;"));
  assert.equal(early.kind, "ok", JSON.stringify(early.diagnostics));
});

test("virtual writes use the receiver allocated directly or returned by its actual producer", async () => {
  const fixture = await loadFrontFixture();
  for (const receiver of ["new Box()", "make()"]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      class Box {
        flag: boolean;
        set(): boolean { this.flag = true; return this.flag; }
      }
      function make(): Box { return new Box(); }
      export function run(): boolean { return (${receiver}).set(); }
    `, ["run"]);
    const { result, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(module => module.module === input.snapshot.entryPoint);
    const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const [call] = body.mir.blocks.filter(block => block.terminator.kind === "call" && block.terminator.callee.kind === "virtual");
    const setter = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";Box/set]"));
    const contents = bodySummaries(resultSummaries, setter.instance).flatMap(summary => summary.contentsOnReturn.map(row =>
      summary.arena.cells[row.target]));
    assert.equal(contents.some(cell => cell.role.kind === "projected" && cell.occurrence.source.kind === "write"), true);
    const created = body.mir.blocks.map(row => row.terminator).find(row => receiver === "make()"
      ? row.kind === "call" && row.callee.kind === "direct" : row.kind === "allocate-reference");
    assert.deepEqual(call.terminator.receiver, { kind: "place", place: created.destination });
  }
});

test("constructed fields carry their actual reference values through the selected constructor and result", async () => {
  const fixture = await loadFrontFixture();
  for (const initializer of ["new Box(text, other)", "make(text, other)"]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      class Box { constructor(public text: string, public other: string) {} }
      function make(text: string, other: string): Box { return new Box(text, other); }
      export function run(text: string, other: string): string {
        const value = ${initializer};
        return value.text;
      }
    `, ["run"]);
    const { result, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const { index } = result.value;
    const chapter = result.value.modules.find(module => module.module === input.snapshot.entryPoint);
    const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const actualFormals = (arena, value) => arena.origins[value].producers.map(id => {
      const producer = arena.producers[arena.boundProducers[id].producer];
      assert.equal(producer.kind, "parameter");
      assert.equal(producer.path, null);
      return producer.index;
    });
    const escaped = resultSummaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === caller.instance.body);
    assert.deepEqual(actualFormals(escaped.arena, escaped.result), [0]);
    const constructor = chapter.bodies.find(row => row.kind === "selected" && row.mir.places.some(place =>
      place.base.kind === "place" && place.base.projection.kind === "initialization-field" && place.base.projection.placement === "formal"));
    const summary = resultSummaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === constructor.instance.body);
    const contents = summary.contentsOnReturn.map(row => {
      const cell = summary.arena.cells[row.target];
      assert.equal(cell.role.kind, "projected");
      assert.equal(cell.role.anchor.kind, "held");
      const field = summary.arena.projections[cell.role.path].projection.member.decision.key.value;
      return [field, ...actualFormals(summary.arena, row.value)];
    });
    assert.deepEqual(contents.sort(), [["other", 1], ["text", 0]]);
    assert.deepEqual(summary.contentsOnUnwind, []);
  }
});

test("a selected virtual reference read uses the caller's held field, not a symbolic formal", async () => {
  const fixture = await loadFrontFixture();
  for (const receiver of ["new Box(text, other)", "make(text, other)"]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      class Box {
        constructor(public text: string, public other: string) {}
        read(): string { return this.text; }
      }
      function make(text: string, other: string): Box { return new Box(text, other); }
      export function run(text: string, other: string): string { return (${receiver}).read(); }
    `, ["run"]);
    const { result, summaries: resultSummaries, inventory: resultInventory } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const dispatch = resultInventory.dependencies.find(row => row.reason === "dispatch"
      && row.dependent.instance.body === caller.instance.body);
    const summaries = resultSummaries;
    const called = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === dispatch.target.execution.instance.body);
    const callerSummary = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === caller.instance.body);
    const resultProducer = summary => {
      const origins = summary.arena.origins[summary.result];
      assert.equal(origins.kind, "complete");
      assert.equal(origins.includesAbsence, false);
      assert.equal(origins.producers.length, 1);
      return summary.arena.producers[summary.arena.boundProducers[origins.producers[0]].producer];
    };
    const relative = resultProducer(called);
    assert.equal(relative.kind, "receiver");
    assert.equal(called.arena.projections[relative.path].projection.member.decision.key.value, "text");
    const returned = resultProducer(callerSummary);
    assert.equal(returned.kind, "parameter");
    assert.equal(returned.index, 0);
    assert.equal(returned.path, null);
  }
});

const actualFormals = (owner, value) => owner.arena.origins[value].producers.map(id => {
  const producer = owner.arena.producers[owner.arena.boundProducers[id].producer];
  assert.equal(producer.kind, "parameter");
  assert.equal(producer.path, null);
  return producer.index;
});

test("an escaping handle keeps a deferred field read on its saved computation input, not on the factory call", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "export function make(left:Box,right:Box,flag:boolean):Promise<number>{if(flag){return read(right);}return read(left);}";
  const base = await nativeInt32Input(fixture, source, true, ["make"], {}, libraries);
  for (const handleActivation of ["when-first-driven", "at-creation"]) {
    const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: sameHandleActivation(handleActivation) } } };
    const { result: program, summaries: programSummaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(program.kind, "ok", JSON.stringify(program.diagnostics));
    const chapter = program.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const selected = name => chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";" + name + "]"));
    const summaryOf = name => programSummaries.find(row => row.key.kind === "body"
      && row.key.execution.instance.body === selected(name).instance.body);
    const make = summaryOf("make");
    const read = summaryOf("read");
    const fields = make.initialization.points.filter(point => point.kind === "drive-field-need");
    const immediate = make.initialization.points.filter(point => point.kind === "field-need");
    assert.equal(fields.length, handleActivation === "when-first-driven" ? 2 : 0);
    assert.equal(immediate.length, handleActivation === "when-first-driven" ? 0 : 2);
    assert.equal(new Set(fields.map(point => point.handle.producer)).size, fields.length);
    for (const [index, point] of fields.entries()) {
      const original = read.initialization.points[read.initialization.rows[point.row].point];
      assert.equal(original.kind, "field-need");
      assert.deepEqual(point.read, original.witness.read);
      assert.deepEqual(point.input, { kind: "parameter", index: 0 });
      const bound = make.arena.boundProducers[point.handle.producer];
      const argument = make.arena.contexts[bound.context].arguments[point.input.index];
      assert.deepEqual(actualFormals(make, argument.origins), [1 - index]);
      assert.equal(make.arena.projections[point.path].projection.member.decision.key.value, "side");
    }
  }
});

test("a returned field joins the reference values from both actual finite exits", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { constructor(public text: string, public peer: string) {} }
    function make(flag: boolean, text: string, peer: string): Box {
      if (flag) return new Box(text, peer);
      return new Box(peer, text);
    }
    export function run(flag: boolean, text: string, peer: string): string {
      const value = make(flag, text, peer);
      return value.text;
    }
  `, ["run"]);
  const { result, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const selected = name => chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(`;${name}]`));
  const summaries = resultSummaries;
  const summary = name => summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === selected(name).instance.body);
  const factory = summary("make");
  const textCell = factory.completionValues.find(row => row.kind === "cell" && factory.arena.projections[row.path].projection.member.decision.key.value === "text");
  assert.deepEqual(actualFormals(factory, factory.contentsOnReturn.find(row => row.target === textCell.cell).value), [1, 2]);
  const reader = summary("run");
  assert.deepEqual(actualFormals(reader, reader.result), [1, 2]);
});

test("captured and provided field reads bind the actual caller place before resolving the field", async () => {
  const fixture = await loadFrontFixture();
  for (const incoming of ["capture", "parameter"]) {
    const source = incoming === "capture"
      ? "const value = new Box(first, second); const saved = value.text; return saved;"
      : "return load(new Box(first, second));";
    const input = analysisInput(fixture, "sdk-minimal", `
      class Box { constructor(public text: string, public peer: string) {} }
      function load(value: Box): string { return value.text; }
      export function run(first: string, second: string): string { ${source} }
    `, ["run"]);
    const { result, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const operation = caller.mir.blocks.map(row => row.terminator).find(row => row.kind === "call" &&
      (incoming === "capture" ? row.callee.kind === "body" && row.callee.captures.some(capture => capture.capture === "captured-value")
        : row.callee.kind === "direct"));
    const body = incoming === "capture" ? operation.callee.instance.body : operation.callee.resolution.activation.body;
    const place = incoming === "capture" ? operation.callee.captures[0].place : operation.arguments[0].operand.place;
    assert.equal(caller.mir.places[place].base.kind, "local");
    const summaryOf = id => resultSummaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === id);
    const producerOf = owner => {
      const value = owner.arena.origins[owner.result];
      assert.equal(value.includesAbsence, false);
      assert.equal(value.producers.length, 1);
      return owner.arena.producers[owner.arena.boundProducers[value.producers[0]].producer];
    };
    const selected = summaryOf(body);
    const relative = producerOf(selected);
    assert.equal(relative.kind, incoming);
    assert.equal(selected.arena.projections[relative.path].projection.member.decision.key.value, "text");
    const returned = producerOf(summaryOf(caller.instance.body));
    assert.equal(returned.kind, "parameter");
    assert.equal(returned.index, 0);
    assert.equal(returned.path, null);
  }
});

test("reference stores change the reached field without changing an earlier load or assuming disjoint aliases", async () => {
  const fixture = await loadFrontFixture();
  const sameReceiver = returned => `
    const value = new Box(first);
    const saved = value.text;
    value.text = second;
    return ${returned};
  `;
  for (const [formals, body, expected] of [
    ["first: string, second: string", sameReceiver("saved"), [0]],
    ["first: string, second: string", sameReceiver("value.text"), [1]],
    ["first: string, second: string", `
      let value: Box; value = new Box(first);
      let copy: Box; copy = value;
      value.text = second;
      return copy.text;
    `, [1]],
    ["first: string, second: string, third: string", `
      let left: Box; left = new Box(first);
      let right: Box; right = new Box(second);
      left.text = third;
      return right.text;
    `, [1]],
    ["flag: boolean, first: string, second: string, third: string", `
      let left: Box; left = new Box(first);
      let right: Box; right = new Box(second);
      let target: Box; target = left;
      let observer: Box; observer = left;
      if (flag) target = right;
      target.text = third;
      return observer.text;
    `, [1, 3]],
  ]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      class Box { constructor(public text: string) {} }
      export function run(${formals}): string { ${body} }
    `, ["run"]);
    const { result, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const summary = resultSummaries.find(row => row.key.kind === "body"
      && row.key.execution.instance.body === caller.instance.body);
    const returned = summary.arena.origins[summary.result];
    assert.equal(returned.includesAbsence, false);
    assert.deepEqual(returned.producers.map(id => {
      const producer = summary.arena.producers[summary.arena.boundProducers[id].producer];
      assert.equal(producer.kind, "parameter");
      assert.equal(producer.path, null);
      return producer.index;
    }), expected);
    assert.equal(caller.mir.blocks.some(row => row.statements.some(statement => statement.kind === "assign"
      && caller.mir.places[statement.place].base.projection?.kind === "field")), true);
  }
});

test("lexical reference writes retain the exact reaching field value and finite receiver contents", async () => {
  const fixture = await loadFrontFixture();
  for (const [source, expected, absence] of [
    [`
      class Box {
        constructor(public text: string | undefined) {}
        clear(): string | undefined { this.text = undefined; return this.text; }
      }
      export function run(first: string | undefined): string | undefined { return new Box(first).clear(); }
    `, [], true],
    [`
      class Box {
        constructor(public text: string) {}
        replace(value: string): string { this.text = value; return this.text; }
      }
      function make(value: string): Box { return new Box(value); }
      export function run(first: string, second: string): string { return make(first).replace(second); }
    `, [1], false],
    [`
      class Box {
        constructor(public text: string) {}
        replace(flag: boolean, value: string): string {
          if (flag) this.text = value;
          return this.text;
        }
      }
      export function run(flag: boolean, first: string, second: string): string {
        return new Box(first).replace(flag, second);
      }
    `, [1, 2], false],
    [`
      class Box {
        constructor(public text: string, newer: string, replace: boolean) {
          if (replace) this.text = newer;
        }
      }
      export function run(first: string, second: string, flag: boolean): string {
        const box = new Box(first, second, flag);
        return box.text;
      }
    `, [0, 1], false],
    [`
      class Box {
        constructor(public text: string) {}
        replace(fail: boolean, value: string): boolean {
          if (fail) throw false;
          this.text = value;
          return true;
        }
        forward(fail: boolean, value: string): boolean {
          try { return this.replace(fail, value); } catch { return false; }
        }
        load(fail: boolean, value: string): string {
          this.forward(fail, value);
          return this.text;
        }
      }
      export function run(fail: boolean, first: string, second: string): string {
        return new Box(first).load(fail, second);
      }
    `, [1, 2], false],
  ]) {
    const input = analysisInput(fixture, "sdk-minimal", source, ["run"]);
    const { result, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const caller = resultSummaries.find(row => row.key.kind === "body"
      && row.key.execution.instance.body === selected.instance.body);
    const actual = caller.arena.origins[caller.result];
    assert.equal(actual.kind, "complete");
    assert.equal(actual.includesAbsence, absence);
    assert.deepEqual(actual.producers.map(id => {
      const producer = caller.arena.producers[caller.arena.boundProducers[id].producer];
      assert.equal(producer.kind, "parameter");
      assert.equal(producer.path, null);
      return producer.index;
    }), expected);
    const writes = resultSummaries.flatMap(summary => summary.contentsOnReturn.flatMap(row => {
      const cell = summary.arena.cells[row.target];
      if (cell.role.kind !== "projected" || cell.role.anchor.kind !== "held"
        || cell.occurrence.source.kind !== "write") return [];
      const field = summary.arena.projections[cell.role.path].projection;
      return field.kind === "field" && field.member.decision.key.value === "text" ? [cell] : [];
    }));
    assert.notEqual(writes.length, 0);
  }
});

test("a held reference field without a store still reports the original virtual read", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { text: string; read(): string { return this.text; } }
    export function run(): string { return (new Box()).read(); }
  `, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const read = checked.tree.statements.nodes[0].members.nodes[1].body.statements.nodes[0].expression;
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "refused");
  assert.equal("value" in result, false);
  assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site]),
    [["TSONIC_READ_BEFORE_INITIALIZATION", { kind: "source", origin: read.origin }]]);
});

test("a callee's formal field requirement uses the constructed argument at entry or first drive", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const declarations = "interface Shape {area():number;} class Ready implements Shape {constructor(readonly side:number){} area():number{return this.side;}} "
    + "class Empty implements Shape {side:number;area():number{return this.side;}} ";
  for (const [operation, argument, discard] of [
    ["plain", "new Empty()", false], ["async", "new Empty()", false],
    ["async", "new Empty()", true], ["async", "new Ready(2)", false],
  ]) {
    const plain = operation === "plain";
    const call = "through(" + argument + ")";
    const source = declarations + (plain ? "function through(shape:Shape):number" : "async function through(shape:Shape):Promise<number>")
      + "{return shape.area();} " + (plain ? "export function observe():number" : "export async function observe():Promise<number>")
      + "{" + (discard ? call + ";return 1.25;" : "return " + (plain ? "" : "await ") + call + ";") + "}";
    const base = await nativeInt32Input(fixture, source, true, ["observe"], {}, libraries);
    for (const handleActivation of ["when-first-driven", "at-creation"]) {
      const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts,
        nominalReferenceView: "preserve-reference", handleActivation: sameHandleActivation(handleActivation) } } };
      const result = analyzeHostProgram(input);
      if (argument === "new Ready(2)" || discard && handleActivation === "when-first-driven") {
        assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
        continue;
      }
      const captured = captureSourceBarrier(input);
      assert.equal(captured.kind, "ok");
      const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
      const empty = checked.tree.statements.nodes.find(node => node.kind === "ClassDeclaration" && node.name.text === "Empty");
      const read = empty.members.nodes[1].body.statements.nodes[0].expression;
      assert.equal(result.kind, "refused");
      assert.equal("value" in result, false);
      assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site]),
        [["TSONIC_READ_BEFORE_INITIALIZATION", { kind: "source", origin: read.origin }]]);
    }
  }
});

test("a delayed field read follows the handle's original object, including intervening writes through aliases", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const form = "let held:Promise<number>;held=read(box);";
  const start = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "export async function observe(flag:boolean):Promise<number>{let box:Box;box=new Box();";
  for (const [label, statements, delayed, eager] of [
    ["empty", form + "return await held;", false, false],
    ["replacement written", form + "box=new Box();box.side=1.25;return await held;", false, false],
    ["original written", "box.side=1.25;" + form + "box=new Box();return await held;", true, true],
    ["late write", form + "box.side=1.25;return await held;", true, false],
    ["copied handle and object", "let saved:Box;saved=box;" + form + "let copy:Promise<number>;copy=held;box=new Box();saved.side=1.25;return await copy;", true, false],
    ["other handle", form + "box=new Box();box.side=1.25;let second:Promise<number>;second=read(box);return await held;", false, false],
    ["conditional replacement", form + "if(flag){box=new Box();}box.side=1.25;return await held;", false, false],
    ["discard", form + "return 1.25;", true, false],
  ]) {
    const base = await nativeInt32Input(fixture, start + statements + "}", true, ["observe"], {}, libraries);
    for (const [handleActivation, succeeds] of [["when-first-driven", delayed], ["at-creation", eager]]) {
      const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: sameHandleActivation(handleActivation) } } };
      const result = analyzeHostProgram(input);
      assert.equal(result.kind, succeeds ? "ok" : "refused", label + ": " + handleActivation + " " + JSON.stringify(result.diagnostics));
      if (succeeds) continue;
      const captured = captureSourceBarrier(input);
      assert.equal(captured.kind, "ok");
      const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
      const declaration = module.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration" && node.name.text === "read");
      const read = declaration.body.statements.nodes[0].expression;
      assert.equal("value" in result, false);
      assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site]),
        [["TSONIC_READ_BEFORE_INITIALIZATION", { kind: "source", origin: read.origin }]]);
    }
  }
});

function checkReturnedHandle(base, handleActivation, succeeds, label) {
  const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: sameHandleActivation(handleActivation) } } };
  const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, succeeds ? "ok" : "refused", label + ": " + handleActivation + " " + JSON.stringify(result.diagnostics));
  if (succeeds) return { program: result.value, summaries };
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok");
  const module = checked.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const read = module.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration" && node.name.text === "read");
  assert.equal("value" in result, false);
  assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site]),
    [["TSONIC_READ_BEFORE_INITIALIZATION", { kind: "source", origin: read.body.statements.nodes[0].expression.origin }]]);
  return { program: undefined, summaries };
}

function suspensionCount(program, base) {
  const chapter = program.modules.find(row => row.module === base.snapshot.entryPoint);
  const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";observe]"));
  return caller.mir.blocks.filter(row => row.terminator.kind === "await").length;
}

test("returning an incoming handle preserves the selected formation and its late field writes", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const declared = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} ";
  const select = "function pass(first:Promise<number>,second:Promise<number>,flag:boolean):Promise<number>{";
  const form = "export async function observe(flag:boolean):Promise<number>{let left:Box;let right:Box;"
    + "left=new Box();right=new Box();let first:Promise<number>;let second:Promise<number>;"
    + "first=read(left);second=read(right);let copy:Promise<number>;copy=pass(first,second,flag);";
  for (const [label, decision, after, succeeds] of [
    ["wrong object", "return second;", "left.side=1.25;return await copy;", false],
    ["right object", "return second;", "right.side=1.25;return await copy;", true],
    ["other alias", "return second;", "right.side=1.25;await copy;return await second;", true],
    ["already driven", "return second;", "right.side=1.25;await second;copy=pass(first,second,flag);return await copy;", true],
    ["earlier argument", "return first;", "left.side=1.25;return await copy;", true],
    ["choice missing a write", "if(flag){return first;}return second;", "right.side=1.25;return await copy;", false],
    ["both choices ready", "if(flag){return first;}return second;", "left.side=1.25;right.side=2.25;return await copy;", true],
  ]) {
    const base = await nativeInt32Input(fixture, declared + select + decision + "}" + form + after + "}", true, ["observe"], {}, libraries);
    const { program } = checkReturnedHandle(base, "when-first-driven", succeeds, label);
    if (!succeeds) continue;
    assert.equal(suspensionCount(program, base), label === "other alias" || label === "already driven" ? 2 : 1, label);
  }
});

test("a returned incoming alternative cannot restart another handle in the result", async () => {
  const fixture = await loadFrontFixture();
  const { checkActualBodyRoundCuts } = await import("./fixtures/body-round-cuts.mjs");
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  for (const [choices, prior] of [
    ["held,foreign", "await held;"], ["foreign,held", "await held;"],
    ["held,held", "await held;"], ["foreign,held", ""], ["foreign,foreign", ""],
  ]) {
    const source = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
      + "function choose(first:Promise<number>,second:Promise<number>,flag:boolean):Promise<number>{if(flag){return first;}return second;} "
      + "export async function observe(foreign:Promise<number>,flag:boolean):Promise<number>{let box:Box;box=new Box();box.side=1.25;"
      + "let held:Promise<number>;held=read(box);" + prior + "let copy:Promise<number>;copy=choose(" + choices + ",flag);return await copy;}";
    const base = await nativeInt32Input(fixture, source, true, ["observe"], {}, libraries);
    const check = () => assert.equal(suspensionCount(checkReturnedHandle(base, "when-first-driven", true, choices).program, base), prior === "" ? 1 : 2);
    if (choices === "held,foreign") {
      const reached = await checkActualBodyRoundCuts(check, input => input.tir.owner.endsWith(";observe]") && input.execution.provided === 2);
      assert.deepEqual(reached, [["Block", 2]]);
    } else check();
  }
});

test("a callee-local handle does not bind an entry or activate an unrelated returned handle", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const prefix = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} ";
  for (const [inside, returnsForeign] of [["read(box);", false], ["let held:Promise<number>;held=read(box);", false],
    ["let held:Promise<number>;held=read(box);", true]]) {
    const helper = "function choose(box:Box,incoming:Promise<number>):" + (returnsForeign ? "Promise<number>" : "boolean")
      + "{" + inside + (returnsForeign ? "return incoming;" : "return true;") + "}";
    const observer = "export async function observe(foreign:Promise<number>):Promise<number>{let box:Box;box=new Box();";
    const exit = returnsForeign ? "let selected:Promise<number>;selected=choose(box,foreign);return await selected;}" : "choose(box,foreign);return 1.25;}";
    for (const write of ["", "box.side=1.25;"]) {
      const base = await nativeInt32Input(fixture, prefix + helper + observer + write + exit, true, ["observe"], {}, libraries);
      for (const timing of ["when-first-driven", "at-creation"]) {
        const succeeds = write !== "" || timing === "when-first-driven";
        const { program } = checkReturnedHandle(base, timing, succeeds, inside + ": " + returnsForeign);
        if (succeeds) assert.equal(suspensionCount(program, base), returnsForeign ? 1 : 0);
      }
    }
  }
});

test("an external formal field precondition remains in the actual summary, not the module's static credits", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", "class Box{side:number;} export function read(box:Box):number{return box.side;}", ["read"]);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok");
  const module = checked.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const read = module.tree.statements.nodes[1];
  const { result, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const summary = resultSummaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === read.tsonic.body);
  const decoded = structuredClone(summary);
  const point = decoded.initialization.points.find(row => row.kind === "field-need");
  assert.deepEqual(point.subject, { kind: "parameter", index: 0 });
  assert.equal(point.witness.read.value.node, read.body.statements.nodes[0].expression.id);
  const run = (summary, phase) => staticInitializationOf(summary, () => assert.fail("A formal field is not a static"),
    { account: createAccount(input.limits.dataflow), eventCount: 0, maximumConditionAlternatives: input.limits.analyses.maximumConditionAlternatives, refusal: conditionRefusal }, phase);
  assert.deepEqual(run(decoded, "external-entry"), { kind: "complete", value: { kind: "bound", writes: [], unmet: [] } });
  assert.deepEqual(run(decoded, "module"), { kind: "complete", value: { kind: "unbound" } });
  for (const subject of [{ kind: "receiver" }, { kind: "parameter", index: 1 }]) {
    const points = decoded.initialization.points.map(row => row === point ? { ...row, subject } : row);
    const crossed = { ...decoded, initialization: { ...decoded.initialization, points } };
    assert.deepEqual(run(crossed, "external-entry"), { kind: "complete", value: { kind: "unbound" } });
  }
});

test("a suspended forwarding entry publishes the original qualified field requirement at activation", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "class Box {side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "export async function forward(original:Box,other:Box):Promise<number>{let handle:Promise<number>;"
    + "handle=read(original);original=other;return await handle;}";
  const base = await nativeInt32Input(fixture, source, true, ["forward"], {}, libraries);
  for (const handleActivation of ["when-first-driven", "at-creation"]) {
    const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: sameHandleActivation(handleActivation) } } };
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const callable = name => module.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration" && node.name.text === name);
    const target = callable("read");
    const caller = callable("forward");
    const { result: compiled, summaries: compiledSummaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(compiled.kind, "ok", JSON.stringify(compiled.diagnostics));
    const keyFor = name => compiledSummaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === name);
    const decoded = structuredClone(keyFor(caller.tsonic.body));
    const needs = decoded.initialization.points.filter(row => row.kind === "field-need");
    assert.equal(needs.length, 1);
    const [need] = needs;
    assert.deepEqual(need.subject, { kind: "parameter", index: 0 });
    assert.equal(need.witness.read.value.node, target.body.statements.nodes[0].expression.id);
    assert.deepEqual(need.witness.via.map(row => row.key), [keyFor(target.tsonic.body).key]);
    const mir = compiled.value.modules.find(row => row.module === module.module).bodies.find(row =>
      row.kind === "selected" && row.instance.body === caller.tsonic.body).mir;
    assert.equal(mir.blocks[need.at.point.block].terminator.kind, handleActivation === "at-creation" ? "call" : "await");
  }
});

test("a field read after a branch uses the reaching object, not the formal's original slot", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    type Box = { flag: boolean };
    export function read(first: Box, second: Box, enabled: boolean): boolean {
      first = second;
      if (enabled) return first.flag;
      return false;
    }
  `, ["read"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const graph = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const callable = graph.tree.statements.nodes.find(row => row.kind === "FunctionDeclaration");
  const meter = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, meter);
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const { result: analysis, summaries } = observeAnalysis(() => analyzeTypedSource(input, typed.value, meter));
  assert.equal(analysis.kind, "ok", analysis.diagnostics[0]?.message);
  const summary = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === callable.tsonic.body);
  const point = summary.initialization.points.find(row => row.kind === "field-need");
  assert.deepEqual(point.subject, { kind: "parameter", index: 1 });
  const mir = analysis.value.mir.get(instanceKey(summary.key.execution.instance));
  assert.notEqual(point.at.point.block, mir.entries[0].block);
  assert.deepEqual(point.witness.read.value, { body: callable.tsonic.body, node: callable.body.statements.nodes[1].thenStatement.expression.id });
});

test("a field requirement after a conditional rebind retains both actual incoming objects", async () => {
  const fixture = await loadFrontFixture();
  for (const applied of [false, true]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      class Box { flag: boolean; }
      function inspect(box: Box): boolean { return box.flag; }
      export function read(first: Box, second: Box, choose: boolean): boolean {
        if (choose) first = second;
        return ${applied ? "inspect(first)" : "first.flag"};
      }
    `, ["read"]);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const callable = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes
      .find(row => row.kind === "FunctionDeclaration" && row.name.text === "read");
    const { result: published, summaries: publishedSummaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
    const owner = publishedSummaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === callable.tsonic.body);
    const decoded = structuredClone(owner);
    const needs = decoded.initialization.points.filter(row => row.kind === "field-need");
    assert.deepEqual(needs.map(row => row.subject), [{ kind: "parameter", index: 0 }, { kind: "parameter", index: 1 }]);
    assert.equal(needs[0].path, needs[1].path);
    assert.deepEqual(needs[0].witness, needs[1].witness);
    assert.equal(needs[0].witness.via.length, applied ? 1 : 0);
  }
});

for (const annotation of [": Box", ""]) test(`forwarding either nested object retains both paths with ${annotation ? "annotated" : "inferred"} storage`, async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { flag: boolean; }
    class Pair { left: Box; right: Box; }
    function inspect(box: Box): boolean { return box.flag; }
    export function read(pair: Pair, choose: boolean): boolean {
      let box${annotation} = pair.left;
      if (choose) box = pair.right;
      return inspect(box);
    }
  `, ["read"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const read = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes
    .find(row => row.kind === "FunctionDeclaration" && row.name.text === "read");
  const { result: compiled, summaries: compiledSummaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(compiled.kind, "ok", compiled.diagnostics[0]?.message);
  const summary = compiledSummaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === read.tsonic.body);
  const needs = summary.initialization.points.filter(row => row.kind === "field-need" && row.witness.via.length !== 0);
  assert.deepEqual(needs.map(row => row.subject), [{ kind: "parameter", index: 0 }, { kind: "parameter", index: 0 }]);
  assert.deepEqual(needs.map(row => {
    const leaf = summary.arena.projections[row.path];
    const parent = summary.arena.projections[leaf.parent];
    assert.equal(parent.parent, null);
    return [parent.projection.member.decision.key.value, leaf.projection.member.decision.key.value];
  }).sort(), [["left", "flag"], ["right", "flag"]]);
});

test("S-7 selects the native constructor and static initialization orders on the same authored program", async () => {
  const fixture = await loadFrontFixture();
  const source = `
    class Base { constructor() { this.init(); } init(): void {} }
    class Derived extends Base {
      v: Native = 1; seen: Native = 0;
      static count: Native = 0; static { Derived.count = 5; }
      init(): void { this.seen = this.v; }
    }
    export function s7(): Native { const d = new Derived(); return d.seen * 10 + d.v + Derived.count; }
  `;
  for (const derivedFieldInitialization of ["before-base", "after-base"]) {
    const raw = await nativeInt32Input(fixture, source, true, ["s7"]);
    const integerOverflow = ["add", "multiply"].map(operation => ({ carrier: "int32", operation, result: "int32", law: "wrap" }));
    const input = { ...raw, snapshot: { ...raw.snapshot,
      nativeFacts: { ...raw.snapshot.nativeFacts, derivedFieldInitialization, integerOverflow } } };
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
    const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const [base, derived] = checked.tree.statements.nodes.filter(node => node.kind === "ClassDeclaration");
    const [constructor] = base.members.nodes;
    const [field, seen, count, staticBlock, init] = derived.members.nodes;
    const expectedRead = init.body.statements.nodes[0].expression.right;
    const { result, summaries: resultSummaries, inventory: resultInventory } = observeAnalysis(() => analyzeHostProgram(input));
    if (derivedFieldInitialization === "after-base") {
      assert.equal(result.kind, "refused");
      assert.equal("value" in result, false);
      assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site]),
        [["TSONIC_READ_BEFORE_INITIALIZATION", { kind: "source", origin: expectedRead.origin }]]);
      continue;
    }
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const dependency = resultInventory.dependencies.find(row =>
      row.reason === "dispatch" && row.dependent.instance.body === constructor.tsonic.body);
    assert.equal(dependency.target.execution.instance.body, init.tsonic.body);
    const chapter = result.value.modules.find(module => module.module === checked.module);
    const instance = chapter.bodies.find(body => body.kind === "selected" && body.instance.body === dependency.target.execution.instance.body);
    const selected = resultSummaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === instance.instance.body);
    const read = selected.initialization.points.find(row => row.kind === "field-need");
    assert.deepEqual(read.witness.read, { kind: "body", value: { body: init.tsonic.body, node: expectedRead.id } });
    const allocation = chapter.bodies.find(body => body.kind === "selected" && body.mir.blocks.some(block => block.terminator.kind === "allocate-reference"));
    const construction = allocation.mir.blocks.map(block => block.terminator)
      .filter(row => row.kind === "call" && row.callee.kind === "construction")
      .map(row => row.callee.execution.instance.body);
    assert.deepEqual(construction, [field.tsonic.initializer, seen.tsonic.initializer, constructor.tsonic.body]);
    const created = resultSummaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === allocation.instance.body);
    const stored = created.completionValues.find(row => row.kind === "cell"
      && created.arena.projections[row.path].projection.member.decision.primary === field.tsonic.declaration.definition);
    const storeSource = created.arena.cells[stored.cell].occurrence.source;
    assert.equal(storeSource.kind, "initializer");
    assert.equal(storeSource.summary.execution.instance.body, field.tsonic.initializer);
    const moduleBody = chapter.bodies.find(body => body.kind === "selected" && body.tir.root.kind === "SourceFile");
    const calls = moduleBody.mir.blocks.map(block => block.terminator).filter(row => row.kind === "call" && row.callee.kind === "body");
    assert.deepEqual(calls.map(row => row.callee.instance.body), [count.tsonic.initializer, staticBlock.tsonic.body]);
  }
});

test("a same-carrier allocation cannot replace the authored receiver before dispatch", async tester => {
  const { input, captured, run, other, call } = await captureDispatch();
  const dependenciesOf = pipelineWiring.summaries.dependenciesOf;
  let crossed = 0;
  tester.mock.method(pipelineWiring.summaries, "dependenciesOf", (deps, request) => {
    if (request.tir.body !== run.tsonic.body) return dependenciesOf(deps, request);
    const [prior, returned] = request.tir.root.statements.nodes;
    const typedCall = returned.expression;
    const application = typedCall.tsonic.application.decision;
    assert.equal(typedCall.id, call.id);
    assert.equal(application.kind, "virtual");
    assert.equal(prior.expression.id, other.expression.id);
    assert.notEqual(prior.expression.id, application.callee.receiver);
    assert.equal(prior.expression.tsonic.classConstruction.decision.selection.instance, application.callee.carrier);
    const originalExpression = Object.getOwnPropertyDescriptor(typedCall, "expression");
    Object.defineProperty(typedCall, "expression", { configurable: true, get() {
      assert.fail("A crossed receiver must stop before the typed callee or member proof is read.");
    } });
    const actual = application.callee.receiver;
    application.callee.receiver = prior.expression.id;
    crossed += 1;
    try {
      return dependenciesOf(deps, request);
    } finally {
      application.callee.receiver = actual;
      Object.defineProperty(typedCall, "expression", originalExpression);
    }
  });
  assert.throws(() => typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow)),
    error => error.cause?.owner === "pipeline"
      && error.cause.message === "A virtual application must retain its actual checked call and receiver occurrence.");
  assert.equal(crossed, 1);
});

test("a virtual dependency reader returns the original work and entry stops before opening the receiver", async tester => {
  const dependenciesOf = pipelineWiring.summaries.dependenciesOf;
  let cut;
  let witnessed = 0;
  tester.mock.method(pipelineWiring.summaries, "dependenciesOf", (deps, request) =>
    dependenciesOf({ ...deps, virtualAt: (at, call, application) => {
      const { limits, work, entries } = InvocationAccount.stateOf(deps.account);
      const unread = new Proxy(call, { get() { assert.fail("No call slot is read after the original stop."); } });
      let original;
      if (cut === "first-work") {
        assert.equal(chargeWork(deps.account, limits.maximumWork - work), null);
        original = deps.virtualAt(at, unread, application);
      } else original = cut === "work" ? chargeWork(deps.account, limits.maximumWork - work + 1)
        : chargeResultEntries(deps.account, limits.maximumResultEntries - entries + 1);
      assert.equal(original.kind, "resource-limit");
      assert.equal(original.dimension, cut === "result-entries" ? cut : "work");
      assert.equal(deps.virtualAt(at, unread, application) === original, true);
      assert.equal(deps.virtualAt(at, unread, application) === accountFailure(deps.account), true);
      witnessed += 1;
      return original;
    } }, request));
  for (cut of ["first-work", "work", "result-entries"]) {
    const { input, captured } = await captureDispatch();
    const result = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
    assert.equal(result.kind, "refused");
    assert.equal(result.diagnostics.length, 1);
  }
  assert.equal(witnessed, 3);
});

test("private virtual demand rejects a crossed argument occurrence before offering the method", async tester => {
  const { input, captured, run, other } = await captureDispatch();
  const dependenciesOf = pipelineWiring.summaries.dependenciesOf;
  let reached = false;
  tester.mock.method(pipelineWiring.summaries, "dependenciesOf", (deps, request) => {
    if (request.tir.body !== run.tsonic.body) return dependenciesOf(deps, request);
    return dependenciesOf({ ...deps, virtualAt: (at, call, application) => {
      const original = application.arguments;
      const argument = original[0];
      assert.equal(argument.kind, "provided");
      assert.notEqual(argument.expression, other.expression.id);
      reached = true;
      return deps.virtualAt(at, call, { ...application, arguments: [{ ...argument, expression: other.expression.id }] });
    } }, request);
  });
  assert.throws(() => typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow)),
    error => error.cause?.owner === "pipeline"
      && error.cause.message === "A virtual entry requires its actual checked supplied arguments.");
  assert.equal(reached, true);
});

for (const localView of [false, true]) test(`a base formal dispatches fresh and saved objects to their actual implementation (stored base view: ${localView})`, async () => {
  const fixture = await loadFrontFixture();
  const raw = analysisInput(fixture, "sdk-minimal", `
    class Base { read():boolean { return false; } }
    class Derived extends Base { override read():boolean { return true; } }
    class Inherited extends Base {}
    function through(value:Base):boolean { return value.read(); }
    export function run():boolean {
      const saved = new Derived();
      ${localView ? "const view:Base=saved; const same=view; const observed=same.read();" : ""}
      return ${localView ? "observed && through(same)" : "through(saved)"} && !through(new Inherited());
    }
  `, ["run"]);
  const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, nominalReferenceView: "preserve-reference" } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const chapter = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [base, derived, inherited, through] = chapter.tree.statements.nodes;
  const { result, inventory } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const edges = inventory.dependencies.filter(edge => edge.reason === "dispatch" && edge.at.body === through.tsonic.body);
  if (localView) {
    const run = chapter.tree.statements.nodes[4];
    const observed = run.body.statements.nodes[3].declarationList.declarations.nodes[0];
    const calls = inventory.dependencies.filter(edge => edge.reason === "dispatch" && edge.at.body === observed.tsonic.initializer);
    assert.deepEqual(calls.map(edge => [edge.at.node, edge.target.execution.instance.body]),
      [[observed.initializer.id, derived.members.nodes[0].tsonic.body]]);
  }
  assert.deepEqual(edges.map(edge => [edge.dependent.environment.formals[0].reached.bindings.selfBindings.at(-1).owner,
    edge.target.execution.instance.body]).sort(), [
    [derived.tsonic.definition, derived.members.nodes[0].tsonic.body], [inherited.tsonic.definition, base.members.nodes[0].tsonic.body],
  ].sort());
  const emitted = result.value.modules.find(row => row.module === input.snapshot.entryPoint).bodies
    .find(row => row.kind === "selected" && row.instance.body === through.tsonic.body);
  const calls = emitted.mir.blocks.map(block => block.terminator).filter(end => end.kind === "call");
  assert.deepEqual(calls.map(end => [end.callee.kind, end.callee.slot?.decision.advertised.declaration]),
    [["virtual", base.members.nodes[0].tsonic.definition]]);
});

for (const route of ["base formal", "direct override"]) test(`a concrete virtual slot keeps its callable body without adding a second dispatch: ${route}`, async () => {
  const fixture = await loadFrontFixture();
  const raw = analysisInput(fixture, "sdk-minimal", `
    class Base {
      read():boolean { throw false; }
      unused():boolean { return true; }
    }
    class Derived extends Base { read():boolean { return true; } }
    ${route === "base formal" ? "function through(value:Base):boolean { return value.read(); }" : ""}
    export function run():boolean { return ${route === "base formal" ? "through(new Derived())" : "new Derived().read()"}; }
  `, ["run"]);
  const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, nominalReferenceView: "preserve-reference" } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const [base, derived, caller] = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes;
  const { result, inventory, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const selected = result.value.modules.find(row => row.module === input.snapshot.entryPoint).bodies.filter(row => row.kind === "selected");
  const [slot, unused] = base.members.nodes;
  const override = derived.members.nodes[0].tsonic.body;
  assert.equal(selected.find(row => row.instance.body === override)?.inheritedMember, slot.tsonic.definition);
  assert.deepEqual(selected.find(row => row.instance.body === slot.tsonic.body)?.mir.entries.map(row => row.provided), [0]);
  assert.equal(selected.some(row => row.instance.body === unused.tsonic.body), false);
  const calls = inventory.dependencies.filter(edge => edge.dependent.instance.body === caller.tsonic.body);
  assert.equal(calls.some(edge => edge.target.kind === "body" && edge.target.execution.instance.body === slot.tsonic.body), false);
  assert.deepEqual(calls.filter(edge => edge.reason === "dispatch").map(edge => edge.target.execution.instance.body), [override]);
  const answer = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === caller.tsonic.body);
  const allocations = selected.find(row => row.instance.body === caller.tsonic.body).mir.blocks
    .map(block => block.terminator).filter(end => end.kind === "allocate-reference").map(end => end.unwind.kind);
  assert.deepEqual(allocations, route === "direct override" ? ["escape"] : []);
  assert.deepEqual([answer.returns, answer.unwinds], [true, route === "direct override"]);
});

test("a reassigned base formal does not borrow its caller's original implementation", async () => {
  const fixture = await loadFrontFixture();
  const raw = analysisInput(fixture, "sdk-minimal", `
    class Base { read():boolean { return false; } }
    class Derived extends Base { override read():boolean { return true; } }
    function through(value:Base):boolean { value = new Base(); return value.read(); }
    export function run():boolean { return through(new Derived()); }
  `, ["run"]);
  const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, nominalReferenceView: "preserve-reference" } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const [base, derived, through] = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes;
  const { result, inventory, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const edges = inventory.dependencies.filter(edge => edge.reason === "dispatch" && edge.at.body === through.tsonic.body);
  assert.deepEqual(edges.map(edge => [edge.target.kind, edge.target.execution.request?.definition,
    edge.dependent.environment.formals[0].reached.bindings.selfBindings.at(-1).owner]),
    [["declared", base.members.nodes[0].tsonic.definition, derived.tsonic.definition]]);
  const caller = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === through.tsonic.body);
  assert.deepEqual(caller.writes, [], "a possible effect through the new object is not a definite store through the caller's argument");
});

for (const inherited of [false, true]) test(`super selects the base body once while a virtual call inside it retains the derived receiver (inherited: ${inherited})`, async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Base {
      read():boolean { return this.value(); }
      value():boolean { throw false; }
    }
    class ${inherited ? "Middle" : "Derived"} extends Base {
      override read():boolean { return super.read(); }
      ${inherited ? "} class Derived extends Middle {" : ""}
      override value():boolean { return true; }
    }
    export function run():boolean { return new Derived().read(); }
  `, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const declarations = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes;
  const [base, readOwner] = declarations;
  const [baseRead] = base.members.nodes;
  const [override] = readOwner.members.nodes;
  const reachedValue = declarations.at(-2).members.nodes.at(-1);
  const { result, inventory, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const selected = result.value.modules.find(row => row.module === input.snapshot.entryPoint).bodies
    .find(row => row.kind === "selected" && row.instance.body === override.tsonic.body);
  const [call] = selected.mir.blocks.map(block => block.terminator).filter(end => end.kind === "call");
  assert.equal(call.callee.kind, "direct");
  assert.equal(call.callee.resolution.activation.body, baseRead.tsonic.body);
  const receiver = selected.mir.places[call.receiver.place];
  assert.equal(receiver.base.kind, "local");
  assert.equal(selected.mir.locals[receiver.base.local].role.kind, "receiver");
  const dispatch = inventory.dependencies.find(edge => edge.reason === "dispatch" && edge.target.execution?.instance.body === override.tsonic.body);
  assert.ok(dispatch);
  const [edge] = inventory.dependencies.filter(row => executionKey(row.dependent) === executionKey(dispatch.target.execution));
  assert.equal(edge.reason, "call");
  assert.equal(edge.target.execution.instance.body, baseRead.tsonic.body);
  assert.ok(edge.target.execution.environment?.receiver);
  const nested = inventory.dependencies.filter(row => executionKey(row.dependent) === executionKey(edge.target.execution) && row.reason === "dispatch");
  assert.deepEqual(nested.map(row => row.target.execution.instance.body), [reachedValue.tsonic.body]);
  const answer = summaries.find(row => row.key.kind === "body" && executionKey(row.key.execution) === executionKey(dispatch.target.execution));
  assert.deepEqual([answer.returns, answer.unwinds], [true, false]);
});

test("derived field declarations retain the prior storage declaration from their own applied base", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Peer { constructor(public flag:boolean) {} }
    class Root { constructor(public flag:boolean) {} }
    class Middle extends Root { constructor(flag:boolean) { super(flag); } }
    class Derived extends Middle {
      extra:boolean;
      constructor(public override flag:boolean, public readonly other:boolean) { super(!flag); this.extra=flag; }
    }
    export function make(flag:boolean):Derived { return new Derived(flag,!flag); }
    export function peer(flag:boolean):Peer { return new Peer(flag); }
  `, ["make", "peer"]);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const [peer, root, middle, derived] = chapter.tree.root.statements.nodes.map(slot => slot.node);
  const [rootFormal] = root.members.nodes[0].parameters.nodes;
  const [extra, constructor] = derived.members.nodes;
  const [shared, other] = constructor.parameters.nodes;
  assert.notEqual(rootFormal.tsonic.declaration, peer.members.nodes[0].parameters.nodes[0].tsonic.declaration);
  assert.equal(middle.members.nodes[0].parameters.nodes[0].tsonic.receiverField, undefined);
  assert.equal(shared.tsonic.inheritedField, rootFormal.tsonic.declaration);
  assert.equal(shared.tsonic.receiverField, "after-base");
  assert.equal(other.tsonic.inheritedField, null);
  assert.equal(extra.tsonic.inheritedField, null);
  const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner === constructor.tsonic.definition);
  assert.equal(selected.tir.params[0].tsonic.inheritedField, rootFormal.tsonic.declaration);
});

for (const inherited of [false, true]) test(`an incoming class method retains its open slot without a constructed implementation (inherited: ${inherited})`, async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { read(value:boolean):boolean { return value; } }
    ${inherited ? "class Child extends Box {}" : ""}
    export function run(box:${inherited ? "Child" : "Box"}, flag:boolean):boolean { return (box.read)(flag); }
  `, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const statements = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes;
  const method = statements[0].members.nodes[0];
  const run = statements.at(-1);
  const call = run.body.statements.nodes[0].expression;
  const { result, inventory, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const edges = inventory.dependencies.filter(edge => edge.dependent.instance.body === run.tsonic.body);
  const dispatch = edges.filter(edge => edge.reason === "dispatch");
  assert.equal(dispatch.length, 1);
  const [{ at, target }] = dispatch;
  assert.equal(at.node, call.id);
  assert.equal(target.kind, "declared");
  assert.deepEqual([target.execution.request.endpoint, target.execution.request.definition, target.execution.provided],
    ["api-body", method.tsonic.definition, 1]);
  assert.equal(edges.some(edge => edge.target.kind === "body" && edge.target.execution.instance.body === method.tsonic.body), false);
  const answer = summaries.find(row => summaryKey(row.key) === summaryKey(target));
  assert.deepEqual([answer.returns, answer.unwinds, answer.parameters[0].reads.kind], [true, true, "open"]);
  const emitted = result.value.modules.find(row => row.module === input.snapshot.entryPoint).bodies
    .find(row => row.kind === "selected" && row.instance.body === run.tsonic.body);
  assert.deepEqual(emitted.mir.blocks.map(row => row.terminator).filter(end => end.kind === "call")
    .map(end => [end.callee.kind, end.callee.slot.decision.api.body]), [["virtual", method.tsonic.body]]);
});

test("an inherited accessor retains two open roles or the two actual overrides on the same formal", async () => {
  const fixture = await loadFrontFixture();
  const raw = analysisInput(fixture, "sdk-minimal", `
    class Base {
      get enabled():boolean{return false;}
      set enabled(value:boolean){}
    }
    class Middle extends Base {}
    class Derived extends Middle {
      override get enabled():boolean{return true;}
      override set enabled(value:boolean){throw value;}
    }
    export function use(box:Middle,value:boolean):boolean{box.enabled=value; return box.enabled;}
    export function known():boolean{return use(new Derived(),true);}
  `, ["use", "known"]);
  const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, nominalReferenceView: "preserve-reference" } } };
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", checked.diagnostics[0]?.message);
  const [base, , derived, use] = checked.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes;
  const { result, inventory, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const edges = inventory.dependencies.filter(edge => edge.at.body === use.tsonic.body && (edge.reason === "getter" || edge.reason === "setter"));
  assert.equal(edges.length, 4);
  for (const [role, index] of [["getter", 0], ["setter", 1]]) {
    const sameRole = edges.filter(edge => edge.reason === role);
    const unknown = sameRole.find(edge => edge.target.kind === "declared");
    const known = sameRole.find(edge => edge.target.kind === "body");
    assert.equal(unknown.target.execution.request.endpoint, "api-body");
    assert.equal(unknown.target.execution.request.definition, base.members.nodes[index].tsonic.definition);
    assert.equal(known.target.execution.instance.body, derived.members.nodes[index].tsonic.body);
    assert.deepEqual([known.target.execution.provided, unknown.target.execution.provided], [index, index]);
    const summary = summaries.find(row => summaryKey(row.key) === summaryKey(unknown.target));
    assert.deepEqual([summary.returns, summary.unwinds], [true, true]);
    assert.deepEqual(summary.parameters.map(parameter => parameter.slot.kind), index === 0 ? ["receiver"] : ["receiver", "parameter"]);
  }
});

test("an inherited getter uses the applied declaring class, not the derived parameter order", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Base<Left,Right> { stored:Left; get value():Left{return this.stored;} }
    class Middle<First,Second> extends Base<Second,First> {}
    class Child<First,Second> extends Middle<First,Second> {}
    export function flag(box:Child<number,boolean>):boolean{return box.value;}
    export function count(box:Child<boolean,number>):number{return box.value;}
  `, ["flag", "count"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const [base, , , flag, count] = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes;
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, account);
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const { result, inventory } = observeAnalysis(() => analyzeTypedSource(input, typed.value, account));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  for (const [caller, expected] of [[flag, ["bool", "float64"]], [count, ["float64", "bool"]]]) {
    const edges = inventory.dependencies.filter(edge => edge.at.body === caller.tsonic.body && edge.reason === "getter");
    assert.equal(edges.length, 1);
    const target = edges[0].target;
    assert.equal(target.kind, "declared");
    assert.equal(target.execution.request.definition, base.members.nodes[1].tsonic.definition);
    const bindings = target.execution.request.bindings.bindings;
    assert.deepEqual(bindings.classBindings.map(row => row.parameter), base.tsonic.parameters.map(row => row.declaration));
    assert.deepEqual(bindings.classBindings.map(row => readType(captured.value.types, row.type).primitive), expected);
    assert.deepEqual(bindings.selfBindings.map(row => row.owner), [base.tsonic.definition]);
  }
});

test("discarding a factory return does not spend its escaping handle's first drive", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "function make(box:Box):Promise<number>{return read(box);} export function observe():number{let box:Box;box=new Box();";
  for (const initialized of [false, true]) {
    const base = await nativeInt32Input(fixture, source + (initialized ? "box.side=1.25;" : "") + "make(box);return 1.25;}", true, ["observe"], {}, libraries);
    for (const timing of ["when-first-driven", "at-creation"]) {
      const { program } = checkReturnedHandle(base, timing, timing === "when-first-driven" || initialized, "discarded factory return");
      if (!program) continue;
      const chapter = program.modules.find(row => row.module === base.snapshot.entryPoint);
      const observer = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";observe]"));
      assert.equal(suspensionCount(program, base), 0);
      const factory = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";make]"));
      const call = observer.mir.blocks.map(row => row.terminator).find(row => row.kind === "call"
        && row.callee.kind === "direct" && sameInstance(row.callee.resolution.activation, factory.instance));
      assert.equal(call.destination, null);
    }
  }
});

test("discarded factory choices retain each actual selected source and its separately applied argument", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const base = await nativeInt32Input(fixture, "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "function make(left:Box,right:Box,flag:boolean):Promise<number>{if(flag){return read(right);}return read(left);} "
    + "export function observe(left:Box,right:Box,flag:boolean):number{make(right,left,flag);return 1.25;}", true, ["observe"], {}, libraries);
  const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: sameHandleActivation("when-first-driven") } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const meter = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, meter);
  assert.equal(typed.kind, "ok");
  const { result: analyzed, summaries } = observeAnalysis(() => analyzeTypedSource(input, typed.value, meter));
  assert.equal(analyzed.kind, "ok");
  const summaryOf = name => summaries.find(row =>
    row.key.kind === "body" && typed.value.bodies.get(instanceKey(row.key.execution.instance)).owner.endsWith(";" + name + "]"));
  const observer = summaryOf("observe");
  const factory = summaryOf("make");
  const decoded = structuredClone(observer);
  const arena = decoded.arena;
  const received = arena.producers.filter(row => row.kind === "returned-handle");
  assert.equal(received.length, 2);
  assert.deepEqual(received.map(row => row.source), factory.arena.origins[factory.result].producers);
  for (const row of received) {
    const saved = arena.boundProducers.find(bound => bound.producer === row.id);
    const original = factory.arena.boundProducers[row.source];
    assert.equal(factory.arena.producers[original.producer].kind, "handle-formation");
    const [formal] = actualFormals(factory, factory.arena.contexts[original.context].arguments[0].origins);
    assert.deepEqual(actualFormals(decoded, arena.contexts[saved.context].arguments[0].origins), [1 - formal]);
  }
  assert.equal(observer.initialization.points.some(row => row.kind === "completed" || row.kind === "drive-field-need"), false);
});

test("ordinary forwarding publishes the selected factory result and the original calculation's completion pair", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "function make(left:Box,right:Box):Promise<number>{return read(right);} "
    + "export function relay(first:Box,second:Box):Promise<number>{make(first,second);return make(second,first);}";
  const base = await nativeInt32Input(fixture, source, true, ["relay"], {}, libraries);
  for (const timing of ["when-first-driven", "at-creation"]) {
    const { program, summaries } = checkReturnedHandle(base, timing, true, "forward actual second result");
    const chapter = program.modules.find(row => row.module === base.snapshot.entryPoint);
    const summaryOf = name => {
      const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";" + name + "]"));
      return summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === body.instance.body);
    };
    const relay = summaryOf("relay");
    const make = summaryOf("make");
    const read = summaryOf("read");
    const [bound] = relay.arena.origins[relay.result].producers;
    const returned = relay.arena.boundProducers[bound];
    const receipt = relay.arena.producers[returned.producer];
    assert.equal(receipt.kind, "returned-handle");
    assert.deepEqual([receipt.source], make.arena.origins[make.result].producers);
    assert.deepEqual(actualFormals(relay, relay.arena.contexts[returned.context].arguments[0].origins), [0]);
    const pair = relay.initialization.points.filter(row => row.kind === "completed");
    assert.deepEqual(pair.map(row => [row.handle.producer, row.exit, row.computation]), [
      [bound, "return", read.key.execution], [bound, "unwind", read.key.execution],
    ]);
    const original = make.initialization.points.filter(row => row.kind === "drive-field-need");
    const fields = relay.initialization.points.filter(row => row.kind === "drive-field-need");
    assert.equal(fields.length, timing === "when-first-driven" ? 1 : 0);
    assert.deepEqual(fields.map(row => [row.handle.producer, row.input, row.row, row.read]),
      original.map(row => [bound, row.input, row.row, row.read]));
    for (const row of fields) assert.equal(relay.arena.projections[row.path].projection.member.decision.key.value, "side");
  }
});

test("awaiting a relayed handle on an incoming object exports the original field need of the saved formal", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "function make(left:Box,right:Box):Promise<number>{return read(right);} "
    + "function relay(first:Box,second:Box):Promise<number>{return make(second,first);} "
    + "export async function observe(first:Box,second:Box):Promise<number>{let held:Promise<number>;held=relay(second,first);return await held;}";
  const base = await nativeInt32Input(fixture, source, true, ["observe"], {}, libraries);
  const { program, summaries } = checkReturnedHandle(base, "when-first-driven", true, "incoming object retained across both relays");
  const chapter = program.modules.find(row => row.module === base.snapshot.entryPoint);
  const body = name => chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";" + name + "]")).instance.body;
  const observer = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === body("observe"));
  const needs = observer.initialization.points.filter(row => row.kind === "field-need");
  assert.deepEqual(needs.map(row => [row.subject, row.witness.read.value.body, row.witness.via[0].key.execution.instance.body]),
    [[{ kind: "parameter", index: 1 }, body("read"), body("relay")]]);
});

test("a first drive applies the field needs of the reached held values without repeating a discharged need", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "export async function observe(left:Box,right:Box,flag:boolean):Promise<number>{"
    + "let held:Promise<number>; held = flag ? read(left) : read(right); await held; return await held;}";
  const input = await nativeInt32Input(fixture, source, true, ["observe"], {}, libraries);
  const { program, summaries } = checkReturnedHandle(input, "when-first-driven", true, "both incoming fields");
  const chapter = program.modules.find(row => row.module === input.snapshot.entryPoint);
  const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";observe]"));
  const [first, second] = caller.mir.blocks.filter(block => block.terminator.kind === "await");
  assert.notEqual(first.id, second.id);
  const summary = summaries.find(row => row.key.kind === "body"
    && row.key.execution.instance.body === caller.instance.body && row.key.execution.provided === 3);
  const needs = summary.initialization.points.filter(row => row.kind === "field-need");
  assert.deepEqual(needs.map(row => [row.at.point.block, row.subject.kind, row.subject.index]).sort(),
    [[first.id, "parameter", 0], [first.id, "parameter", 1]]);
  assert.equal(needs.every(row => summary.arena.projections[row.path].projection.member.decision.key.value === "side"), true);
});

test("first drive of a returned factory choice keeps both distinct possible saved field inputs", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "function make(first:Box,second:Box,flag:boolean):Promise<number>{if(flag){return read(first);}return read(second);} "
    + "export async function observe(flag:boolean):Promise<number>{let left:Box;let right:Box;left=new Box();right=new Box();"
    + "let held:Promise<number>;held=make(left,right,flag);";
  for (const [writes, succeeds] of [["left.side=1.25;", false], ["right.side=1.25;", false], ["left.side=1.25;right.side=1.25;", true]]) {
    const base = await nativeInt32Input(fixture, source + writes + "await held;return await held;}", true, ["observe"], {}, libraries);
    const { program } = checkReturnedHandle(base, "when-first-driven", succeeds, writes);
    if (program !== undefined) assert.equal(suspensionCount(program, base), 2);
  }
});

test("a factory returns the handle formed in its own execution, not a new handle at the caller", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "function make(box:Box):Promise<number>{return read(box);} function relay(box:Box):Promise<number>{return make(box);} "
    + "export async function observe():Promise<number>{let box:Box;box=new Box();";
  for (const [label, before, after, lazy, eager] of [
    ["ready at creation", "box.side=1.25;", "return await held;", true, true],
    ["ready at drive", "", "box.side=1.25;return await held;", true, false],
    ["same handle twice", "box.side=1.25;", "await held;return await held;", true, true],
    ["same factory twice", "box.side=1.25;", "let again:Promise<number>;again=relay(box);await held;return await again;", true, true],
    ["unwritten at drive", "", "return await held;", false, false],
    ["different object", "", "box=new Box();box.side=1.25;return await held;", false, false],
    ["never driven", "", "return 1.25;", true, false],
  ]) {
    const base = await nativeInt32Input(fixture, source + before + "let held:Promise<number>;held=relay(box);" + after + "}", true, ["observe"], {}, libraries);
    for (const [timing, succeeds] of [["when-first-driven", lazy], ["at-creation", eager]]) {
      const { program } = checkReturnedHandle(base, timing, succeeds, label);
      if (!succeeds) continue;
      const chapter = program.modules.find(row => row.module === base.snapshot.entryPoint);
      const selected = name => chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";" + name + "]"));
      const body = selected("observe");
      const expected = label === "never driven" ? 0 : label === "same handle twice" || label === "same factory twice" ? 2 : 1;
      assert.equal(suspensionCount(program, base), expected, label + ": " + timing);
      const relay = selected("relay");
      const formed = body.mir.blocks.map(row => row.terminator).filter(row => row.kind === "call"
        && row.callee.kind === "direct" && sameInstance(row.callee.resolution.activation, relay.instance));
      assert.equal(formed.length, label === "same factory twice" ? 2 : 1);
      assert.equal(formed.every(row => row.destination !== null), true);
    }
  }
});
