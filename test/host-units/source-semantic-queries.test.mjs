import { observeQueryCalls } from "./fixtures/query-calls.mjs";
import { bodySummaries, observeAnalysis } from "./fixtures/analysis-observations.mjs";
import { insertFixtureType } from "./fixtures/types-construction.mjs";
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { checkedDomain } from "./fixtures/front/checked-domain.mjs";
import { nativeInt32Input as buildNativeInt32Input } from "./fixtures/native-int32-input.mjs";
import { sameHandleActivation } from "./fixtures/native-facts.mjs";
import { checkWrittenArrayDestinations } from "./fixtures/native-array-initialization.mjs";

test("authored native array returns and root assignments retain their actual written destination", checkWrittenArrayDestinations);

test("a placed initializer reads the optional formal captured from its actual callable", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  for (const result of ["", ": string | undefined"]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      class Holder { value?: string; constructor(value?: string) { this.value = value; } }
      export function read(value?: string)${result} { const holder = new Holder(value); return holder.value; }
    `, ["read"]);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
    const project = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint);
    const declaration = project.module.tree.statements.nodes[1];
    const source = project.module.bodies.find(body => body.body === declaration.tsonic.body);
    const [formal] = source.params;
    const slot = source.locals[formal.local].checkerSlot;
    assert.equal(formal.role, "optional");
    assert.equal(slot.kind, "available");
    assert.deepEqual(fixture.types.readType(captured.value.types, slot.value),
      { kind: "optional", value: declaration.parameters.nodes[0].type.tsonic.type.value });
    const initializer = project.module.bodies.find(body => body.captures.some(local => local.body === source.body));
    assert.deepEqual(initializer.captures, [{ body: source.body, local: formal.local }]);
    const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
    const placed = [...typed.value.bodies.values()].find(body => body.body === initializer.body);
    assert.equal(placed.root.kind, "NewExpression");
    const argument = placed.root.arguments.nodes[0];
    assert.equal(argument.kind, "Identifier");
    assert.equal(argument.tsonic.role, "value");
    assert.equal(argument.tsonic.type, slot.value);
  }
});

test("external callbacks do not unbind module cells or excuse an uninitialized read", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const observe = text => observeAnalysis(() => analyzeHostProgram(analysisInput(fixture, "sdk-minimal", text, ["leave"])));
  for (const [body, prefix] of [
    ["const saved = cell; return call() && saved;", ["need", "before"]],
    ["return call() && cell;", ["before", "need"]],
    ["const value = call(); cell = value; return cell;", ["before", "return"]],
  ]) {
    const { result, summaries } = observe(`let cell = true;
      export function leave(call: () => boolean): boolean { ${body} }`);
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const bodies = result.value.modules.flatMap(module => module.bodies).filter(row => row.kind === "selected");
    const selected = bodies.find(row => row.tir.owner.endsWith(";leave]"));
    assert.ok(selected);
    const [summary] = bodySummaries(summaries, selected.instance);
    assert.equal(summary.callbacks.length, 1);
    assert.equal(summary.initialization.events.length, 0);
    assert.deepEqual(summary.initialization.cells.map(position => summary.arena.cells[position].role.kind), ["static"]);
    assert.deepEqual(summary.initialization.points.slice(0, 2).map(point => point.kind), prefix);
    assert.equal(bodies.flatMap(row => row.mir.blocks)
      .filter(block => block.terminator.kind === "call" && block.terminator.callee.kind === "indirect").length, 1);
  }
  for (const [source, prefix] of [
    ["let cell: boolean; export function leave(call: () => boolean): boolean { return call() && cell; }", "&& "],
    ["let cell: boolean; function read(): boolean { return cell; } read(); cell = true; export function leave(): boolean { return cell; }", "return "],
  ]) {
    const { result } = observe(source);
    assert.equal(result.kind, "refused");
    assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site.origin.start]),
      [["TSONIC_STATIC_READ_BEFORE_INITIALIZATION", source.indexOf(prefix) + prefix.length]]);
  }
});

test("checked value bindings exclude same-name type declarations without discarding the actual alias or type meaning", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const cases = [
    [["type Signal = boolean;", "const Signal: boolean = true;"], "run(): Signal", "Signal"],
    [["const Signal = true;", "type Signal = boolean;"], "run(): Signal", "Signal"],
    [['const Signal: string = "ready";', "type Signal = boolean;"], "run(flag: Signal): typeof Signal", "flag ? Signal : Signal"],
    [["interface Signal { enabled: boolean; }", "function Signal(value: boolean): boolean { return value; }"], "run(): boolean", "Signal(true)"],
  ];
  for (const [declarations, signature, expression] of cases) {
    const body = `export function ${signature} { return ${expression}; }`;
    for (const imported of [false, true]) {
      const main = imported ? `import { Signal } from "./library.js"; ${body}` : `${declarations.join(" ")} ${body}`;
      const input = analysisInput(fixture, "sdk-minimal", main, ["run"]);
      const snapshot = !imported ? input.snapshot : fixture.projectSnapshot({
        sourceFiles: { "main.ts": main, "library.ts": declarations.map(text => `export ${text}`).join(" ") },
        externalEntries: input.snapshot.contributions.externalEntries,
        libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
      });
      const source = captureSourceBarrier({ ...input, snapshot });
      assert.equal(source.kind, "ok", source.diagnostics[0]?.message);
      const mainModule = source.value.modules.find(row => row.module.module === snapshot.entryPoint);
      const declarationModule = imported ? source.value.modules.find(row =>
        row.module.module === fixture.moduleOf(fixture.packageOf("/project"), "src/library.ts")) : mainModule;
      const declarationsOfSignal = declarationModule.module.items.filter(item => declarationModule.nodes[item.node]?.name?.text === "Signal");
      const actualValue = declarationsOfSignal.find(item => ["VariableDeclaration", "FunctionDeclaration"].includes(declarationModule.nodes[item.node].kind));
      const actualType = declarationsOfSignal.find(item => ["TypeAliasDeclaration", "InterfaceDeclaration"].includes(declarationModule.nodes[item.node].kind));
      assert.ok(actualValue && actualType);
      const read = mainModule.nodes.find(node => node.kind === "Identifier" && node.text === "Signal" && node.tsonic.role === "value");
      const resolution = read?.tsonic.resolution;
      const relation = fixture.hir.createModuleBindingViews(source.value.modules.map(row => row.module.bindings));
      if (imported) {
        assert.equal(resolution?.kind, "binding");
        const value = fixture.hir.resolveModuleBinding(relation, resolution.occurrence, "value");
        const type = fixture.hir.resolveModuleBinding(relation, resolution.occurrence, "type");
        assert.deepEqual(value.target.value.definitions, [actualValue.definition]);
        assert.deepEqual(type.target.value.definitions, [actualType.definition]);
        assert.equal(value.aliases.length, 1);
        assert.equal(value.aliases[0] === type.aliases[0], true);
      } else {
        assert.deepEqual(resolution?.definitions, [actualValue.definition]);
        const annotation = mainModule.nodes.find(node => node.kind === "Identifier" && node.text === "Signal"
          && node.tsonic.role === "type-name" && mainModule.nodes[node.parent]?.kind === "TypeReference");
        if (annotation !== undefined) assert.deepEqual(annotation.tsonic.resolution.definitions, [actualType.definition]);
        const query = mainModule.nodes.find(node => node.kind === "TypeQuery");
        if (query !== undefined) assert.deepEqual(query.tsonic.referencedDefinitions, [actualValue.definition]);
      }
      const result = analyzeHostProgram({ ...input, snapshot });
      assert.equal(result.kind, "ok", `${signature} (${imported ? "imported" : "local"}): ${result.diagnostics[0]?.message}`);
      const chapter = result.value.modules.find(row => row.module === snapshot.entryPoint);
      const row = chapter.bodies.find(value => value.kind === "selected" && value.tir.owner.endsWith(";run]"));
      assert.ok(row?.mir);
    }
  }
});

function suspensionLibrary() {
  return [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + `
    interface Step<T> { value:T; done:boolean; }
    interface Generator<T,TReturn=any,TNext=unknown> {
      next(value:TNext):Step<T|TReturn>; return(value:TReturn):Step<T|TReturn>;
    }
    interface IterableIterator<T> {}
    interface Promise<T> { then(ready:(value:T)=>void):void; }
  ` }];
}

async function suspensionEdges(mir, execution, limits) {
  const { analyzeStorageUse } = await import("../../packages/host/dist/analyses/liveness/index.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const result = analyzeStorageUse({ account: createAccount(limits) }, { body: mir, execution });
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  return result.value.suspensionEdges;
}

function activeSuspensionRoles(mir, edges, local) {
  return edges.filter(edge => {
    const destination = edge.destination === null ? null : mir.places[edge.destination].base;
    return (destination?.kind !== "local" || destination.local !== local)
      && (edge.liveWords[local >>> 5] & (1 << (local & 31))) !== 0;
  }).map(edge => edge.role);
}

test("native await retains the selected route of a scalar, a promise parameter and a returned handle", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = await buildNativeInt32Input(fixture, `
    function load(value:Promise<Native>):Promise<Native> {return value;}
    export async function observe(value:Native, handle:Promise<Native>):Promise<Native> {
      await value; await handle; return await load(handle);
    }`, true, ["observe"], {}, suspensionLibrary());
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const ready = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(ready.kind, "ok", JSON.stringify(ready.diagnostics));
  const original = [...ready.value.bodies.values()].find(body => body.owner.endsWith(";observe]"));
  assert.ok(original);
  assert.equal(original.root.statements.nodes[0].expression.tsonic.protocol.decision.steps[0].operation.decision.operation.steps[0].operation.route, "immediate");
  const { result, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const { index, modules } = result.value;
  const chapter = modules.find(row => row.module === input.snapshot.entryPoint);
  const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";observe]"));
  const { mir, tir } = selected;
  const execution = bodySummaries(resultSummaries, selected.instance).find(row => row.key.execution.provided === 2).key.execution;
  const edges = await suspensionEdges(mir, execution, input.limits.dataflow);
  assert.equal(new Set(edges.map(edge => edge.block)).size, 3);
  for (const [position, route] of ["immediate", "native-promise", "native-promise"].entries()) {
    const site = tir.root.statements.nodes[position].expression;
    const protocol = site.tsonic.protocol.decision;
    const operation = protocol.steps[0].operation.decision;
    assert.deepEqual(operation.operation.steps[0].operation, { kind: "await", route });
    assert.equal(operation.execution.kind, "suspension");
    assert.deepEqual(operation.operands, [site.expression.tsonic.convertedType]);
    assert.equal(operation.result, tir.completion);
    assert.equal(index.types.terms[operation.result].primitive, "int32");
    const block = mir.blocks.find(row => row.terminator.kind === "await" && row.terminator.tir.node === site.id);
    assert.equal(block.terminator.route, route);
    assert.equal(mir.places[block.terminator.operand.place].storage, operation.operands[0]);
    assert.equal(mir.places[block.terminator.destination].storage, tir.completion);
    assert.equal(block.terminator.unwind.kind, "escape");
    assert.deepEqual(edges.filter(edge => edge.block === block.id).map(edge => edge.role), ["resume"]);
  }
});

test("a joined lexical initializer retains the actual caller survivor and writes only on resumption", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = await buildNativeInt32Input(fixture, `
    export async function observe(pending: Promise<boolean>, held: string): Promise<string> {
      let cell = false;
      const saved = (cell = await pending);
      return cell && saved ? held : "";
    }
    export function immediate(flag: boolean): boolean { const saved = !flag; return saved; }
  `, true, ["observe", "immediate"], {}, suspensionLibrary());
  const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const bodies = result.value.modules.find(row => row.module === input.snapshot.entryPoint).bodies;
  const selected = name => bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(`;${name}]`));
  const owner = selected("observe");
  const call = owner.mir.blocks.find(block => block.terminator.kind === "call" && block.terminator.callee.kind === "body"
    && block.terminator.callee.completion === "join");
  assert.ok(call);
  const join = call.terminator;
  const child = bodies.find(row => row.kind === "selected" && row.instance.body === join.callee.instance.body);
  const ownerSummary = bodySummaries(summaries, owner.instance)[0];
  assert.equal(ownerSummary.suspends, true);
  assert.equal(ownerSummary.unwinds, true);
  assert.equal(child.tir.completion, owner.mir.places[join.destination].storage);
  assert.equal(child.mir.blocks.filter(block => block.terminator.kind === "await").length, 1);
  const edges = (await suspensionEdges(owner.mir, ownerSummary.key.execution, input.limits.dataflow))
    .filter(edge => edge.block === call.id);
  const [edge] = edges;
  assert.equal(edges.length, 1);
  assert.deepEqual([edge.role, edge.target, edge.destination], ["resume", join.next, join.destination]);
  const held = owner.mir.locals.find(local => local.role.kind === "parameter" && local.role.index === 1);
  assert.deepEqual(activeSuspensionRoles(owner.mir, edges, held.id), ["resume"]);
  const sync = selected("immediate");
  const original = sync.mir.blocks.find(block => block.terminator.kind === "call" && block.terminator.callee.kind === "body");
  assert.equal(original.terminator.callee.completion, "immediate");
  assert.deepEqual(await suspensionEdges(sync.mir, bodySummaries(summaries, sync.instance)[0].key.execution, input.limits.dataflow), []);
});

for (const activation of ["at-creation", "when-first-driven"]) test(`a selected async call retains its own execution channels and ${activation} policy`, async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const base = await buildNativeInt32Input(fixture, `
    function transport(handle:Promise<Native>):Promise<Native> {return handle;}
    async function fresh(handle:Promise<Native>):Promise<Native> {return await handle;}
    export async function observe(handle:Promise<Native>):Promise<Native> {
      await transport(handle); return await fresh(handle);
    }`, true, ["observe"], {}, suspensionLibrary());
  const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: sameHandleActivation(activation) } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const caller = [...typed.value.bodies.values()].find(row => row.owner.endsWith(";observe]") && row.bindings.kind === "instantiated");
  assert.ok(caller);
  const calls = caller.root.statements.nodes.map(stmt => stmt.expression.expression.tsonic.application.decision.callee);
  assert.equal(calls.length, 2);
  const [ordinary, fresh] = calls;
  assert.equal(ordinary.decision.activation, null);
  assert.equal(ordinary.decision.result, ordinary.decision.completion.completion);
  assert.equal(fresh.decision.activation, activation);
  assert.equal(fresh.decision.result, ordinary.decision.result);
  assert.equal(fresh.decision.completion.completion, caller.completion);
  assert.notEqual(fresh.decision.result, fresh.decision.completion.completion);
  const body = typed.value.bodies.get(fixture.types.instanceKey(fresh.activation));
  assert.equal(body?.asynchronous, true);
  assert.equal(body.signature, fresh.decision.completion.signature);
  const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const domain = checkedDomain(module, fixture.hir);
  const scopes = fixture.hir.deriveDeclarationScopes(module, domain.nodes);
  const program = readyChecked({ checked: module, interner: captured.value.types, typeWork: captured.value.typeWork,
    snapshot: input.snapshot, owner: captured.value }, domain, scopes);
  const group = program.inputs.groups.find(group => group.bodies.includes(caller.body));
  const answer = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(answer.kind, "completed");
  const publication = answer.value;
  const selected = publication.solution.constraints.flatMap(row => row.decision.kind === "call" ? [row.decision.application] : []);
  assert.equal(selected.length, 2);
  assert.equal(selected.filter(application => application.activation === activation).length, 1);
  assert.equal(selected.filter(application => application.activation === null).length, 1);
});

test("suspended callable placement separates its declared handle from its execution channels even without a suspension site", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = await buildNativeInt32Input(fixture, `
    export async function deferred(value:Native):Promise<Native> { return value; }
    export function* stream(value:Native):Generator<string,Native,boolean> { return value; }
  `, true, ["deferred", "stream"], {}, suspensionLibrary());
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const generator = [...typed.value.bodies.values()].find(body => body.generator);
  assert.ok(generator);
  assert.notEqual(generator.yielded, generator.sent);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const { modules, index: { types } } = result.value;
  const chapter = modules.find(row => row.module === input.snapshot.entryPoint);
  for (const [name, asynchronous] of [["deferred", true], ["stream", false]]) {
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";" + name + "]"));
    assert.ok(selected, name);
    const body = selected.tir;
    const signature = types.signatures[body.signature];
    assert.equal(body.asynchronous, asynchronous);
    assert.equal(body.generator, !asynchronous);
    assert.notEqual(body.completion, signature.result);
    assert.equal(types.terms[body.completion].primitive, "int32");
    assert.equal(body.root.statements.nodes[0].expression.tsonic.convertedType, body.completion);
    assert.ok(selected.mir.blocks.some(block => block.terminator.kind === "return"));
    if (asynchronous) assert.deepEqual([body.yielded, body.sent], [null, null]);
    else {
      assert.equal(types.terms[body.yielded].kind, "string");
      assert.deepEqual(types.terms[body.sent], { kind: "primitive", primitive: "bool" });
    }
  }
});

function directGeneratorInput() {
  return buildNativeInt32Input(fixture, `
    export function* sequence(output:Native, final:string):Generator<Native,string,boolean> {
      yield output; return final;
    }
  `, true, ["sequence"], {}, suspensionLibrary());
}

test("generator assignment credits only the actual incoming continuation destination", async tester => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { solveAssigned } = await import("../../packages/host/dist/analyses/body/storage.js");
  const { createAccount, accountFailure } = await import("../../packages/host/dist/dataflow/index.js");
  const { InvocationAccount } = await import("../../packages/host/dist/dataflow/account.js");
  const { operandReads, placeFactsOf, readPlace, terminatorShape } = await import("../../packages/host/dist/analyses/liveness/model.js");
  const input = await directGeneratorInput();
  const reached = new Error("inspected the independently verified generator at BodyAnalysis ingress");
  const normal = wiring.bodyAnalysis.analyzeBodyRound;
  tester.mock.method(wiring.bodyAnalysis, "analyzeBodyRound", (deps, row) => {
    if (!row.tir.generator) return normal(deps, row);
    const decoded = structuredClone(row.mir);
    const { mir, tir, execution } = row;
    assert.equal(execution.provided, 2);
    const term = mir.blocks.find(block => block.terminator.kind === "yield").terminator;
    const site = tir.root.statements.nodes[0].expression;
    assert.equal(term.tir.node, site.id);
    assert.equal(site.tsonic.protocol.decision.sent, tir.sent);
    assert.equal(site.expression.tsonic.convertedType, tir.yielded);
    const sent = mir.places[term.destination];
    const completion = mir.places[term.return.destination];
    assert.equal(sent.base.kind, "local");
    assert.equal(completion.base.kind, "local");
    assert.equal(sent.storage, tir.sent);
    assert.equal(completion.storage, tir.completion);
    assert.notEqual(sent.base.local, completion.base.local);
    const yielding = mir.blocks.find(block => block.terminator === term);
    const ordinaryReturn = mir.blocks[term.resume].terminator;
    assert.equal(ordinaryReturn.kind, "return");
    assert.equal(ordinaryReturn.value.kind, "place");
    const final = mir.places[ordinaryReturn.value.place].base.local;
    assert.deepEqual(row.suspensionEdges.map(({ liveWords, ...edge }) => ({ ...edge,
      live: mir.locals.filter(local => (liveWords[local.id >>> 5] & (1 << (local.id & 31))) !== 0).map(local => local.id) })), [
      { block: yielding.id, role: "resume", target: term.resume, destination: term.destination, live: [final] },
      { block: yielding.id, role: "return", target: term.return.target, destination: term.return.destination, live: [completion.base.local] },
    ]);
    const places = placeFactsOf(mir, createAccount(input.limits.dataflow));
    const words = Math.ceil(mir.locals.length / 32);
    const bits = () => new Uint32Array(words);
    const analysis = maximumWork => ({ body: mir, places, words, zero: bits(), escaped: bits(),
      account: createAccount({ ...input.limits.dataflow, maximumWork }) });
    const prices = analysis(input.limits.dataflow.maximumWork);
    assert.equal(operandReads(prices, bits(), term.operand), true);
    const resumeWork = 2 + InvocationAccount.stateOf(prices.account).work;
    assert.equal(readPlace(prices, bits(), term.destination, true), true);
    const returnWork = 3 + InvocationAccount.stateOf(prices.account).work;
    assert.equal(readPlace(prices, bits(), term.return.destination, true), true);
    const unwindWork = 3 + InvocationAccount.stateOf(prices.account).work;
    assert.equal(term.unwind.kind, "escape");
    const earned = [["operand", 1], ["resume", resumeWork], ["return", returnWork], ["unwind", unwindWork]];
    for (let cap = 0; cap <= unwindWork; cap++) {
      const current = analysis(cap);
      const reads = [];
      const observed = { ...term };
      for (const [key] of earned) Object.defineProperty(observed, key, { get() {
        reads.push([key, InvocationAccount.stateOf(current.account).work]);
        return term[key];
      } });
      const result = terminatorShape(current, observed, bits());
      assert.deepEqual(reads, earned.filter(([, spent]) => spent <= cap), String(cap));
      if (cap === unwindWork) {
        assert.deepEqual(result, [{ target: term.resume, writes: term.destination, role: "resume" },
          { target: term.return.target, writes: term.return.destination, role: "return" }]);
        assert.equal(accountFailure(current.account), null);
      } else {
        assert.equal(accountFailure(current.account).dimension, "work");
        assert.deepEqual(result, []);
      }
    }
    const run = (maximumWork, maximumResultEntries) => {
      const account = createAccount({ maximumWork, maximumResultEntries });
      const result = solveAssigned({ ...deps, account }, row, () => assert.fail("this generator has no call"), null, "immediate");
      if (result.kind !== "complete") {
        assert.equal(result === accountFailure(account), true);
        assert.equal(solveAssigned({ ...deps, account }, null, null, null, "immediate") === result, true);
      }
      return { result, meter: InvocationAccount.stateOf(account) };
    };
    const { result, meter } = run(input.limits.dataflow.maximumWork, input.limits.dataflow.maximumResultEntries);
    assert.equal(result.kind, "complete");
    for (const [target, own, other] of [[term.resume, sent, completion], [term.return.target, completion, sent]]) {
      assert.equal(result.value.reachable[target], true);
      assert.equal(result.value.entry[target].written.has(own.base.local), true);
      assert.equal(result.value.entry[target].written.has(other.base.local), false);
    }
    assert.equal(run(meter.work, meter.entries).result.kind, "complete");
    for (let limit = 0; limit < meter.work; limit++)
      assert.equal(run(limit, meter.entries).result.dimension, "work", String(limit));
    for (let limit = 0; limit < meter.entries; limit++)
      assert.equal(run(meter.work, limit).result.dimension, "result-entries", String(limit));
    throw reached;
  });
  assert.throws(() => analyzeHostProgram(input), error => error === reached);
});

test("a defaulted generator preserves any completion separately from unknown input at its actual yield", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { readType } = await import("../../packages/host/dist/ir-types/index.js");
  for (const args of ["Native", "Native,any,unknown"]) {
    const input = await buildNativeInt32Input(fixture, `
      export function* stream(n:Native, done:any):Generator<${args}> { yield n; return done; }
    `, true, ["stream"], {}, suspensionLibrary());
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
    const body = [...typed.value.bodies.values()].find(candidate => candidate.generator);
    const protocol = body.root.statements.nodes[0].expression.tsonic.protocol.decision;
    assert.equal(protocol.kind, "yield");
    assert.deepEqual([protocol.value, protocol.sent, protocol.completion].map(type => readType(captured.value.types, type)),
      [{ kind: "primitive", primitive: "int32" }, { kind: "intrinsic", intrinsic: "unknown" }, { kind: "intrinsic", intrinsic: "any" }]);
  }
});

test("a generator returning its opaque sent value keeps resume and consumer return distinct", async tester => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { accountFailure, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { localReferenceProducerKind, localReferenceProducers } = await import("../../packages/host/dist/analyses/body/projection-effects.js");
  const { sourceOccurrences } = await import("../../packages/host/dist/analyses/body/source.js");
  const { checkActualBodyRoundCuts } = await import("./fixtures/body-round-cuts.mjs");
  const normal = wiring.bodyAnalysis.analyzeBodyRound;
  let specimen;
  tester.mock.method(wiring.bodyAnalysis, "analyzeBodyRound", (deps, row) => {
    if (row.tir.generator) specimen = { deps, row };
    return normal(deps, row);
  });
  for (const channel of ["unknown", "any"]) {
    const input = await buildNativeInt32Input(fixture, `export function* stream(output:Native):Generator<Native,${channel},${channel}> {return yield output;}`,
      true, ["stream"], {}, suspensionLibrary());
    const { result, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.generator);
    const block = body.mir.blocks.find(row => row.terminator.kind === "yield");
    const term = block.terminator;
    for (const [target, place] of [[term.resume, term.destination], [term.return.target, term.return.destination]]) {
      assert.equal(body.mir.places[place].storage, body.tir.completion);
      assert.deepEqual(body.mir.blocks[target].terminator.value, { kind: "place", place });
    }
    assert.notEqual(term.destination, term.return.destination);
    const summary = resultSummaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === body.tir.body);
    const origins = summary.arena.origins[summary.result];
    assert.equal(origins.includesAbsence, true);
    const sources = origins.producers.map(id => summary.arena.producers[summary.arena.boundProducers[id].producer]);
    assert.deepEqual(sources.map(row => [row.kind, row.channel, row.block, row.at.node]),
      [["suspension-input", "sent", block.id, term.tir.node], ["suspension-input", "return", block.id, term.tir.node]]);
    const { deps, row } = specimen;
    const account = createAccount(input.limits.dataflow);
    const source = sourceOccurrences(row.tir, account);
    const writes = localReferenceProducers(row.mir, account);
    assert.equal(source.kind, "complete");
    assert.equal(writes.kind, "complete");
    const actual = row.mir.blocks.find(block => block.terminator.kind === "yield").terminator;
    const sent = row.mir.locals[row.mir.places[actual.destination].base.local];
    const returned = row.mir.locals[row.mir.places[actual.return.destination].base.local];
    const receipt = writes.value.get(sent.id);
    assert.equal(receipt.site === actual, true);
    assert.equal(receipt.selected, null);
    const ready = () => source;
    const classify = (local, read, meter = account) => localReferenceProducerKind({ ...deps, account: meter }, row, read, receipt, local, writes.value);
    assert.equal(classify(returned, () => assert.fail("crossed place before source lookup")).value, null);
    assert.equal(classify(sent, () => ({ kind: "complete", value: new Map([[actual.tir.node, row.tir.root]]) })).value, null);
    assert.equal(receipt.selected, null);
    const stopped = createAccount({ maximumWork: 0, maximumResultEntries: 100 });
    assert.equal(classify(sent, () => assert.fail("unpaid source"), stopped) === accountFailure(stopped), true);
    assert.equal(classify(sent, ready).value, "opaque-input");
    assert.equal(receipt.selected, sent.storage);
    if (channel === "unknown") await checkActualBodyRoundCuts(() => {
      assert.equal(analyzeHostProgram(input).kind, "ok");
    }, candidate => candidate.tir.generator);
  }
});

test("a selected generator publishes a direct yield with its actual operand, resume value and consumer return", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = await directGeneratorInput();
  const { result, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.generator);
  assert.ok(selected);
  const { tir, mir } = selected;
  const { terms } = result.value.index.types;
  const site = tir.root.statements.nodes[0].expression;
  assert.equal(site.kind, "YieldExpression");
  assert.equal(site.tsonic.protocol.kind, "decided");
  const protocol = site.tsonic.protocol.decision;
  assert.equal(protocol.kind, "yield");
  assert.equal(protocol.value, site.expression.tsonic.convertedType);
  assert.equal(protocol.sent, site.tsonic.type);
  assert.deepEqual([protocol.value, protocol.sent, protocol.completion], [tir.yielded, tir.sent, tir.completion]);
  assert.deepEqual([terms[tir.yielded].primitive, terms[tir.sent].primitive, terms[tir.completion].kind], ["int32", "bool", "string"]);
  const sites = mir.blocks.map(block => block.terminator).filter(term => term.kind === "yield");
  assert.equal(sites.length, 1);
  const [step] = sites;
  assert.equal(step.tir.node, site.id);
  assert.equal(step.operand.kind, "place");
  assert.equal(mir.places[step.operand.place].storage, tir.yielded);
  assert.equal(mir.places[step.destination].storage, tir.sent);
  assert.equal(mir.places[step.return.destination].storage, tir.completion);
  assert.notEqual(step.resume, step.return.target);
  assert.notEqual(step.destination, step.return.destination);
  const block = mir.blocks.find(row => row.terminator === step).id;
  const facts = bodySummaries(resultSummaries, selected.instance).find(row => row.key.execution.provided === 2);
  const summary = resultSummaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === tir.body && row.key.execution.provided === 2);
  assert.deepEqual([summary.suspends, summary.returns, summary.unwinds], [true, true, true]);
  const edges = await suspensionEdges(mir, facts.key.execution, input.limits.dataflow);
  assert.equal(edges.every(edge => edge.block === block), true);
  assert.equal(step.unwind.kind, "escape");
  assert.deepEqual(edges.map(edge => edge.role), ["resume", "return"]);
  const local = mir.places[mir.blocks[step.resume].terminator.value.place].base.local;
  assert.deepEqual(mir.locals.filter(entry => activeSuspensionRoles(mir, edges, entry.id).length !== 0).map(entry => entry.id), [local]);
  assert.deepEqual(activeSuspensionRoles(mir, edges, local), ["resume"]);
  const subjects = (arena, origins) => arena.origins[origins].producers.map(id => arena.producers[arena.boundProducers[id].producer]);
  const retained = summary.retention.filter(row => row.into.kind === "suspension");
  assert.equal(retained.length, 1);
  const survivor = summary.arena.producers[summary.arena.boundProducers[retained[0].source].producer];
  assert.deepEqual([survivor.kind, survivor.index], ["parameter", 1]);
  assert.deepEqual(retained[0].into.at.node.value, step.tir);
  const returned = subjects(summary.arena, summary.result);
  assert.ok(returned.some(row => row.kind === "parameter" && row.index === 1));
  assert.ok(returned.some(row => row.kind === "suspension-input" && row.channel === "return" && row.block === block && row.at.node === site.id));
  assert.deepEqual(subjects(summary.arena, summary.thrown).map(row => [row.kind, row.channel, row.block, row.at.node]),
    [["suspension-input", "thrown", block, site.id]]);
  const { checkActualBodyRoundCuts } = await import("./fixtures/body-round-cuts.mjs");
  await checkActualBodyRoundCuts(() => {
    assert.equal(analyzeHostProgram(input).kind, "ok");
  }, row => row.tir.generator && row.execution.provided === 2);
});

test("reached suspension retains its live input and distinguishes an empty event from an unreachable one", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
  const { createAccount, accountFailure, refuseAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { InvocationAccount } = await import("../../packages/host/dist/dataflow/account.js");
  const input = await buildNativeInt32Input(fixture, `
    export function* live(output:Native, final:string):Generator<Native,string,boolean> { yield output; return final; }
    export function* empty(output:Native):Generator<Native,Native,boolean> { yield output; return 17; }
    function noExit(value:Native):Native { return noExit(value); }
    export function* unreachable(output:Native):Generator<Native,Native,boolean> { const result:Native=noExit(output); yield output; return result; }
  `, true, ["live", "empty", "unreachable"], {}, suspensionLibrary());
  const account = createAccount(input.limits.dataflow);
  const capture = captureSourceBarrier(input);
  assert.equal(capture.kind, "ok");
  const typed = typeSourceBarrier(input, capture.value, account);
  assert.equal(typed.kind, "ok");
  const { result: analysis, summaries } = observeAnalysis(() => analyzeTypedSource(input, typed.value, account));
  assert.equal(analysis.kind, "ok", JSON.stringify(analysis.diagnostics));
  const { mir } = analysis.value;
  const selected = summaries.filter(row => row.key.kind === "body"
    && typed.value.bodies.get(fixture.types.instanceKey(row.key.execution.instance)).generator);
  assert.equal(selected.length, 3);
  for (const summary of selected) {
    const { execution } = summary.key;
    const key = fixture.types.instanceKey(execution.instance);
    const body = typed.value.bodies.get(key);
    const graph = mir.get(key);
    const [lowered] = graph.blocks.filter(block => block.terminator.kind === "yield");
    assert.ok(lowered);
    if (body.owner.endsWith(";unreachable]")) {
      assert.equal(summary.arena.producers.some(row => row.kind === "suspension-input"), false);
      assert.deepEqual([summary.suspends, summary.returns, summary.unwinds], [false, false, false]);
      continue;
    }
    assert.equal(summary.suspends, true);
    const edges = await suspensionEdges(graph, execution, input.limits.dataflow);
    assert.equal(edges.every(edge => edge.block === lowered.id), true);
    assert.equal(lowered.terminator.unwind.kind, "escape");
    assert.deepEqual(edges.map(edge => edge.role), ["resume", "return"]);
    const survivors = graph.locals.filter(local => activeSuspensionRoles(graph, edges, local.id).length !== 0);
    if (execution.provided === 1) {
      assert.deepEqual(survivors, []);
    } else {
      assert.equal(survivors.length, 1);
      const [survivor] = survivors;
      assert.deepEqual(activeSuspensionRoles(graph, edges, survivor.id), ["resume"]);
      assert.equal(survivor.source.local, body.params[1].tsonic.local.local);
    }
  }
});

test("direct generator suspension retains bare yield and the cleanup owed by each continuation", async tester => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  await tester.test("bare yield has no evaluated operand or synthetic constant", async () => {
    const input = await buildNativeInt32Input(fixture, `
      export function* bare(output:Native):Generator<undefined,Native,boolean> { yield; return output; }
    `, true, ["bare"], {}, suspensionLibrary());
    const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const body = result.value.modules.flatMap(row => row.bodies).find(row => row.kind === "selected" && row.tir.generator);
    const block = body.mir.blocks.find(row => row.terminator.kind === "yield");
    assert.equal(block.terminator.operand, null);
    assert.equal(body.tir.root.statements.nodes[0].expression.expression, null);
    assert.equal(summaries.find(row => row.key.kind === "body"
      && row.key.execution === bodySummaries(summaries, body.instance)[0].key.execution).suspends, true);
  });
  await tester.test("finally reads the original flag on resume, consumer return and carried failure", async () => {
    const input = await buildNativeInt32Input(fixture, `
      export function* cleanup(flag:boolean, output:Native, final:string):Generator<Native,string,boolean> {
        try { yield output; return final; } finally { flag=!flag; }
      }
    `, true, ["cleanup"], {}, suspensionLibrary());
    const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const body = result.value.modules.flatMap(row => row.bodies).find(row => row.kind === "selected" && row.tir.generator);
    const event = body.mir.blocks.find(row => row.terminator.kind === "yield");
    const term = event.terminator;
    assert.equal(term.unwind.kind, "carry");
    const parameter = index => body.mir.locals.find(local => local.role.kind === "parameter" && local.role.index === index).id;
    const edges = (await suspensionEdges(body.mir, bodySummaries(summaries, body.instance)[0].key.execution, input.limits.dataflow)).filter(edge => edge.block === event.id);
    assert.deepEqual(activeSuspensionRoles(body.mir, edges, parameter(0)), ["resume", "return", "unwind"]);
    assert.deepEqual(activeSuspensionRoles(body.mir, edges, parameter(2)), ["resume"]);
    assert.deepEqual(activeSuspensionRoles(body.mir, edges, body.mir.places[term.return.destination].base.local), []);
    assert.ok(body.mir.blocks.some(block => block.terminator.kind === "cleanup-resume"));
  });
});

test("a generator's void completion still transfers through cleanup without manufacturing storage", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = await buildNativeInt32Input(fixture, `
    export function* stream(flag:boolean, item:Native):Generator<Native,void,boolean> {
      try { yield item; return; } finally { flag=!flag; }
    }
  `, true, ["stream"], {}, suspensionLibrary());
  const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const { tir, mir, instance } = result.value.modules.flatMap(row => row.bodies)
    .find(row => row.kind === "selected" && row.tir.generator);
  const { terms } = result.value.index.types;
  assert.deepEqual(terms[tir.completion], { kind: "intrinsic", intrinsic: "void" });
  const site = tir.root.statements.nodes[0].tryBlock.statements.nodes[0].expression;
  const protocol = site.tsonic.protocol.decision;
  assert.deepEqual([protocol.value, protocol.sent, protocol.completion], [tir.yielded, tir.sent, tir.completion]);
  const yielding = mir.blocks.find(block => block.terminator.kind === "yield");
  const term = yielding.terminator;
  assert.equal(term.tir.node, site.id);
  assert.equal(mir.places[term.operand.place].storage, tir.yielded);
  assert.equal(mir.places[term.destination].storage, tir.sent);
  assert.equal(term.return.destination, null);
  assert.notEqual(term.return.target, term.resume);
  assert.equal(mir.locals.some(local => local.storage === tir.completion), false);
  const resumed = mir.blocks[term.resume].terminator;
  const closing = mir.blocks[term.return.target].terminator;
  assert.equal(resumed.kind, "cleanup-enter");
  assert.equal(closing.kind, "cleanup-enter");
  assert.equal(resumed.entry, closing.entry);
  assert.equal(mir.blocks[closing.continuation].terminator.value, null);
  assert.equal(term.unwind.kind, "carry");
  const [summary] = bodySummaries(summaries, instance);
  const edges = await suspensionEdges(mir, summary.key.execution, input.limits.dataflow);
  const parameter = mir.locals.find(local => local.role.kind === "parameter" && local.role.index === 0).id;
  assert.deepEqual(activeSuspensionRoles(mir, edges, parameter), ["resume", "return", "unwind"]);
  assert.equal(summary.arena.producers.some(row => row.kind === "suspension-input" && row.channel === "return"), false);
});

test("await and yield resume a void expression without a value and forward its real departure", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = await buildNativeInt32Input(fixture, `
    async function load(flag:boolean):Promise<void> { if(flag) return; throw flag; }
    export async function wait(flag:boolean):Promise<void> { return await load(flag); }
    export function* stream(item:Native):Generator<Native,void,void> { return yield item; }
  `, true, ["wait", "stream"], {}, suspensionLibrary());
  const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const { terms } = result.value.index.types;
  const selected = result.value.modules.flatMap(row => row.bodies).filter(row => row.kind === "selected");
  for (const { owner, kind } of [{ owner: "wait", kind: "await" }, { owner: "stream", kind: "yield" }]) {
    const { tir, mir, instance } = selected.find(row => row.tir.owner.endsWith(";" + owner + "]"));
    const site = tir.root.statements.nodes[0].expression;
    const protocol = site.tsonic.protocol.decision;
    const voidType = tir.completion;
    assert.deepEqual(terms[voidType], { kind: "intrinsic", intrinsic: "void" });
    assert.equal(protocol.kind, kind);
    assert.equal(kind === "await" ? protocol.value : protocol.sent, voidType);
    const suspension = mir.blocks.find(block => block.terminator.kind === kind).terminator;
    assert.equal(suspension.tir.node, site.id);
    assert.equal(suspension.destination, null);
    const returnOnResume = mir.blocks[suspension.resume].terminator;
    assert.equal(returnOnResume.kind, "return");
    assert.equal(returnOnResume.value, null);
    assert.equal(mir.locals.some(local => local.storage === voidType), false);
    const [summary] = bodySummaries(summaries, instance);
    const edges = await suspensionEdges(mir, summary.key.execution, input.limits.dataflow);
    assert.deepEqual(edges.map(edge => [edge.role, edge.destination]), kind === "await" ? [["resume", null]] : [["resume", null], ["return", null]]);
    assert.equal(summary.arena.producers.some(row => row.kind === "suspension-input" && row.channel !== "thrown"), false);
    assert.deepEqual([summary.suspends, summary.returns, summary.unwinds], [true, true, true]);
  }
});

test("selected source rest calls stage the actual array before transfer and retain authored transports", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { checkActualBodyRoundCuts } = await import("./fixtures/body-round-cuts.mjs");
  const source = `
    function later(items:Native[],value:Native):Native { items[0]=value; return value; }
    function receive(flag:boolean=true,...items:Native[]):Native { return items.length; }
    export function empty():Native { return receive(); }
    export function range(items:Native[], value:Native):Native { return receive(false,17,...items,later(items,value)); }
  `;
  const input = await buildNativeInt32Input(fixture, source, true, ["empty", "range"]);
  const prev = input.snapshot.nativeFacts;
  const nativeFacts = { ...prev, arrayConstruction: { kind: "exact-length", extentFailure: "abort", rangeCopy: "contiguous" },
    arrayExtents: prev.arrayExtents.map(row => row.carrier === "array" ? { ...row, result: "int32" } : row) };
  const run = { ...input, snapshot: { ...input.snapshot, nativeFacts } };
  const { result: completed, summaries: completedSummaries } = observeAnalysis(() => analyzeHostProgram(run));
  assert.equal(completed.kind, "ok", JSON.stringify(completed.diagnostics));
  const { index, modules } = completed.value;
  const chapter = modules.find(row => row.module === run.snapshot.entryPoint);
  assert.ok(chapter);
  const packed = chapter.bodies.filter(row => row.kind === "selected" && row.mir.blocks.some(block => block.terminator.kind === "array-start"));
  assert.equal(packed.length, 2);
  let empty;
  let range;
  for (const selected of packed) {
    const starts = selected.mir.blocks.filter(block => block.terminator.kind === "array-start");
    assert.equal(starts.length, 1);
    const [start] = starts;
    const finish = selected.mir.blocks.flatMap(block => block.statements).find(statement => statement.kind === "array-finish");
    assert.equal(finish.start, start.id);
    const invoked = selected.mir.blocks.find(block => block.terminator.kind === "call" && block.terminator.tir.node === start.terminator.tir.node);
    assert.ok(invoked);
    const actual = invoked.terminator.arguments.at(-1);
    assert.deepEqual(actual, { kind: "value", passing: "by-value", operand: { kind: "place", place: start.terminator.place } });
    if (start.terminator.range === null) empty = { selected, invoked };
    else range = { selected, invoked, start };
  }
  assert.ok(empty);
  assert.ok(range);
  assert.deepEqual(empty.invoked.terminator.arguments.map(row => row.kind), ["omitted", "value"]);
  assert.deepEqual(range.invoked.terminator.arguments.map(row => row.kind), ["value", "value"]);
  const rest = range.invoked.terminator.callee.resolution.decision.parameters[1];
  assert.deepEqual([rest.kind, rest.parameter, rest.arguments], ["array-rest", 1, [1, 2, 3]]);
  const backing = range.selected.mir.blocks[range.start.terminator.next];
  assert.equal(backing.statements[0]?.kind, "array-element");
  assert.equal(backing.statements[1]?.kind, "array-range");
  assert.equal(backing.terminator.kind, "call");
  assert.notEqual(backing.terminator.tir.node, range.invoked.terminator.tir.node);
  const reached = await checkActualBodyRoundCuts(() => {
    assert.equal(analyzeHostProgram(run).kind, "ok");
  }, input => input.execution.instance.body === empty.selected.instance.body || input.execution.instance.body === range.selected.instance.body);
  assert.deepEqual(reached.toSorted(), [["Block", 0], ["Block", 2]]);


});

let fixture;
let wiring;
let inferStep;
let inferenceStep;
let registration;
let query;
let checkedInputs;

before(async () => {
  assert.equal(process.env.TSONIC_TEST_ADMISSION !== undefined, true, "the current aggregate guard owns this case");
  fixture = await loadFrontFixture();
  ({ pipelineWiring: wiring } = await import("../../packages/host/dist/pipeline/wiring.js"));
  inferStep = await import("../../packages/host/dist/pipeline/infer-deps-step.js");
  inferenceStep = await import("../../packages/host/dist/pipeline/inference-step.js");
  registration = await import("../../packages/host/dist/pipeline/semantic-queries.js");
  query = await import("../../packages/host/dist/query/index.js");
  checkedInputs = await import("../../packages/host/dist/pipeline/checked-inputs.js");
});

const EXPANSION = { maximumDepth: 64, maximumVisits: 4096, maximumUnionMembers: 64, maximumIntersectionMembers: 64 };

const LIMITS = { maximumVariablesPerGroup: 128, maximumAtomicContributionsPerGroup: 256 };
const GRAPH = { maximumWork: 65536, maximumResultEntries: 65536 };

test("class static access binds the declaring field and distinguishes name qualification from evaluation", async tester => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const elaborate = wiring.elaborate.elaborate;
  const recorded = [];
  tester.mock.method(wiring.elaborate, "elaborate", (deps, input) => {
    const result = elaborate(deps, input);
    if (input.typing.kind !== "ready" || result.kind !== "ok" || input.instance.bindings.kind !== "parametric") return result;
    const decisions = input.typing.solution.constraints.filter(row => row.constraint.body === input.body.body && row.decision.kind === "member");
    if (decisions.length === 0) return result;
    const root = result.value.root;
    assert.equal(root.kind, "Block");
    const [statement] = root.statements.nodes;
    const typed = statement.kind === "ReturnStatement" ? statement.expression : statement.expression.left;
    for (const row of decisions) {
      const at = input.typing.constraints.constraints[row.constraint.index].occurrence;
      assert.equal(typed.kind, "PropertyAccessExpression");
      assert.equal(typed.id, at.node);
      const member = row.decision.member;
      assert.deepEqual(typed.tsonic.selection.decision.decision.location, member.location);
      const receiver = typed.expression;
      recorded.push({ access: typed.tsonic.role, field: member.location.field, qualifier: member.location.qualifier,
        receiver: receiver.tsonic.role });
    }
    return result;
  });
  const prefix = "class Base { static flag:boolean=false; } class Derived extends Base {} ";
  for (const [source, access, qualifier] of [
    ["export function run():boolean { return Derived.flag; }", "value", "name"],
    ["export function run():void { (Derived).flag=true; }", "assignment-target", "name"],
    ["export function run(held:typeof Derived):boolean { return held.flag; }", "value", "evaluate"],
  ]) {
    const last = recorded.length;
    const input = analysisInput(fixture, "sdk-minimal", prefix + source, ["run"]);
    if (qualifier === "evaluate")
      assert.throws(() => analyzeHostProgram(input), /BodyAnalysis requires the actual Origins reference\/cell producer/u);
    else {
      const result = analyzeHostProgram(input);
      assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    }
    assert.equal(recorded.length, last + 1);
    const row = recorded[last];
    assert.equal(row.access, access);
    assert.equal(row.qualifier, qualifier);
    assert.equal(row.receiver, qualifier === "name" ? "declaration-name-expression" : "value");
    assert.match(row.field.owner, /;Base\/flag\]$/u);
    assert.equal(row.field.node, 3);
  }
});

test("an unopened named array rest retains one authored tail formal without acquiring an entry", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = analysisInput(fixture, "sdk-minimal",
    "export function unopened(flag:boolean,...values:boolean[]):boolean { return flag; }", []);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const chapter = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [declaration] = chapter.module.tree.statements.nodes;
  const checked = chapter.module.bodies.find(body => body.body === declaration.tsonic.body);
  const [, formal] = declaration.parameters.nodes;
  assert.equal(formal.dotDotDotToken.kind, "DotDotDotToken");
  assert.equal(formal.initializer, null);
  assert.deepEqual(checked.params.map(row => row.role), ["required", "rest"]);
  const description = captured.value.descriptions.get(checked.params[1].declaration);
  assert.equal(description.definition, checked.params[1].declaration);
  assert.equal(description.parent, checked.owner);
  const { result: output, summaries: outputSummaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(output.kind, "ok", JSON.stringify(output.diagnostics));
  const published = output.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const instances = published.bodies.filter(row => row.instance.body === checked.body);
  assert.deepEqual(instances.map(row => row.kind), ["template"]);
  const [template] = instances;
  const selected = template.tir.params[1];
  assert.equal(selected.dotDotDotToken.id, formal.dotDotDotToken.id);
  assert.equal(selected.tsonic.role, "rest");
  assert.equal(selected.tsonic.declaration, checked.params[1].declaration);
  assert.deepEqual(selected.initializer, { kind: "none" });
  const { signatures, terms } = output.value.index.types;
  const rest = signatures[template.tir.signature].parameters[1];
  assert.equal(rest.kind, "rest");
  assert.equal(rest.type, selected.tsonic.storage);
  assert.equal(terms[rest.type].kind, "array");
  assert.equal(outputSummaries.some(row => row.key.kind === "body" && row.key.execution.instance.body === checked.body), false);
});

test("external native rest uses one incoming array at both fixed counts", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { checkActualBodyRoundCuts } = await import("./fixtures/body-round-cuts.mjs");
  const input = await buildNativeInt32Input(fixture, "export function rest(flag:boolean=true,...values:Native[]):Native{return values.length;}", true, ["rest"]);
  const nativeFacts = { ...input.snapshot.nativeFacts, arrayExtents: input.snapshot.nativeFacts.arrayExtents
    .map(row => row.carrier === "array" ? { ...row, result: "int32" } : row) };
  const prepared = { ...input, snapshot: { ...input.snapshot, nativeFacts } };
  const { result: answer, summaries: answerSummaries } = observeAnalysis(() => analyzeHostProgram(prepared));
  assert.equal(answer.kind, "ok", JSON.stringify(answer.diagnostics));
  const chapter = answer.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const body = chapter.bodies.find(row => row.kind === "selected" && row.instance.body.includes(";rest];"));
  assert.deepEqual(body.mir.entries.map(row => [row.provided, row.block === 0]), [[1, true], [0, false]]);
  assert.equal(body.mir.blocks.some(block => block.terminator.kind === "array-start"), false);
  assert.deepEqual(bodySummaries(answerSummaries, body.instance).map(row => row.key.execution.provided).toSorted(), [0, 1]);
  for (const facts of bodySummaries(answerSummaries, body.instance)) {
    const [flag, tail] = facts.arena.contexts[0].arguments;
    assert.equal(flag.kind, facts.key.execution.provided === 0 ? "omitted" : "provided");
    assert.equal(tail.kind, "provided");
    const [bound] = facts.arena.origins[tail.origins].producers;
    assert.deepEqual(facts.arena.producers[facts.arena.boundProducers[bound].producer].kind, "parameter");
    assert.equal(facts.arena.producers[facts.arena.boundProducers[bound].producer].index, 1);
  }
  const reached = await checkActualBodyRoundCuts(() => {
    assert.equal(analyzeHostProgram(prepared).kind, "ok");
  }, input => input.execution.instance.body === body.instance.body);
  assert.deepEqual(reached.toSorted(), [["Block", 0], ["Block", 1]]);
});

test("one evaluated tuple feeds fixed and rest slots without crossing their physical projections", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { pipelineWiring } = await import("../../packages/host/dist/pipeline/wiring.js");
  const { createTypePublicationWork, typePublicationRefusalOf } = await import("../../packages/host/dist/ir-types/index.js");
  const source = `
    function receive(first:Native,...values:Native[]):Native { return values.length; }
    export function run(tuple:[Native,Native,Native]):Native { return receive(...tuple); }
  `;
  const input = await buildNativeInt32Input(fixture, source, true, ["run"]);
  const facts = input.snapshot.nativeFacts;
  const prepared = { ...input, snapshot: { ...input.snapshot, nativeFacts: { ...facts,
    arrayConstruction: { kind: "exact-length", extentFailure: "abort", rangeCopy: "contiguous" },
    arrayExtents: facts.arrayExtents.map(row => row.carrier === "array" ? { ...row, result: "int32" } : row),
  } } };
  const result = analyzeHostProgram(prepared);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const { index, modules } = result.value;
  const chapter = modules.find(row => row.module === input.snapshot.entryPoint);
  const run = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
  const call = run.mir.blocks.find(row => row.terminator.kind === "call").terminator;
  const stages = run.mir.blocks.flatMap(row => row.statements).filter(row => row.kind === "array-element");
  assert.equal(stages.length, 2);
  const fixed = run.mir.blocks.flatMap(row => row.statements)
    .find(row => row.kind === "assign" && row.place === call.arguments[0].operand.place && row.value.kind === "use");
  const places = [fixed.value.operand, ...stages.map(row => row.operand)].map(operand => run.mir.places[operand.place].base);
  assert.deepEqual(places.map(place => place.projection.index), [0, 1, 2]);
  assert.equal(places.every(place => place.place === places[0].place), true);
  const callSyntax = run.tir.root.statements.nodes[0].expression;
  const application = callSyntax.tsonic.application.decision;
  assert.deepEqual(application.arguments.map(row => [row.kind, row.parameter]), [["provided", 0], ["rest", 1]]);
  const [sourcePart] = application.arguments[1].parts;
  const limit = sourcePart.tuple.length + 1;
  for (const dimension of ["maximumWork", "maximumCreatedRecords"]) for (let cap = 0; cap <= limit; cap += 1) {
    const work = createTypePublicationWork({ maximumWork: limit, maximumCreatedRecords: limit, [dimension]: cap });
    const read = [];
    const result = pipelineWiring.elaborate.elaborateSelectedCall({
      signatureOf: signature => index.types.signatures[signature], typeWork: work,
    }, application.callee.decision, run.tir.bindings, { target: { kind: "ordinary", qualifier: null }, argumentAt: authored => {
      assert.equal(authored, 0);
      return { kind: "spread", expression: sourcePart.expression, tuple: { length: sourcePart.tuple.length,
        typeAt: position => { read.push(position); return sourcePart.tuple[position]; },
      } };
    } }, callSyntax.origin, { query: "elaborateBody", key: run.tir.body });
    assert.deepEqual(read, [0, 1, 2].slice(0, Math.max(0, cap - 1)));
    if (cap === limit) {
      assert.equal(result.kind, "ok");
      assert.deepEqual(result.value, application);
    } else {
      assert.equal(result.kind, "refused");
      assert.equal(result.diagnostics[0] === typePublicationRefusalOf(work).diagnostics[0], true);
    }
  }


});

test("the split tuple tail precedes the reached range and its later mutation", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = await buildNativeInt32Input(fixture, `
    function receive(first:Native,...values:Native[]):Native { return values.length; }
    function later(items:Native[],value:Native):Native { items[0]=value; return value; }
    export function run(tuple:[Native,Native],items:Native[],value:Native):Native {
      return receive(...tuple,...items,later(items,value));
    }
  `, true, ["run"]);
  const facts = input.snapshot.nativeFacts;
  const prepared = { ...input, snapshot: { ...input.snapshot, nativeFacts: { ...facts,
    arrayConstruction: { kind: "exact-length", extentFailure: "abort", rangeCopy: "contiguous" },
    arrayExtents: facts.arrayExtents.map(row => row.carrier === "array" ? { ...row, result: "int32" } : row),
  } } };
  const result = analyzeHostProgram(prepared);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const run = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
  const { blocks } = run.mir;
  const array = blocks.find(row => row.terminator.kind === "array-start");
  const afterRange = blocks[array.terminator.next];
  const [tail, range] = afterRange.statements;
  assert.deepEqual([tail.kind, tail.start, tail.part], ["array-element", array.id, 0]);
  assert.deepEqual([range.kind, range.start, range.part], ["array-range", array.id, 1]);
  const [savedValue] = array.statements.filter(row => row.kind === "assign" && row.place === tail.operand.place);
  assert.equal(run.mir.places[savedValue.value.operand.place].base.projection.index, 1);
  assert.equal(afterRange.terminator.kind, "call");
  assert.equal(afterRange.terminator.callee.resolution.decision.api.declaration.endsWith(";later]"), true);
  const receive = blocks[afterRange.terminator.next];
  assert.deepEqual(receive.statements.slice(0, 2).map(row => row.kind), ["array-element", "array-finish"]);
  assert.equal(receive.terminator.callee.resolution.decision.api.declaration.endsWith(";receive]"), true);
  const rest = receive.terminator.callee.resolution.decision.parameters[1];
  assert.deepEqual([rest.kind, rest.parameter, rest.arguments], ["array-rest", 1, [0, 1, 2]]);
});

test("a selected generic rest proves the actual native element beneath the erased checker array", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { viewTypes, createTypePublicationWork, admitTypePublicationStep, typePublicationRefusalOf, verifyDirectNativeSignature }
    = await import("../../packages/host/dist/ir-types/index.js");
  const source = "function receive<T extends number>(...items:T[]):boolean{return true;}"
    + " export function run(value:Native):boolean{return receive<Native>(value);}";
  const base = await buildNativeInt32Input(fixture, source, true, ["run"]);
  const nativeFacts = { ...base.snapshot.nativeFacts,
    arrayConstruction: { kind: "exact-length", extentFailure: "abort", rangeCopy: "contiguous" } };
  const input = { ...base, snapshot: { ...base.snapshot, nativeFacts } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const ready = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(ready.kind, "ok", JSON.stringify(ready.diagnostics));
  const bodies = [...ready.value.bodies.values()];
  const instance = bodies.find(body => body.body.includes(";receive];") && body.bindings.kind === "instantiated");
  const template = bodies.find(body => body.body === instance.body && body.bindings.kind === "parametric");
  const checked = captured.value.modules.flatMap(source => source.module.bodies).find(body => body.owner.endsWith(";run]"));
  const [candidate] = checked.candidateLists[0].candidates;
  const table = viewTypes(captured.value.types);
  const original = table.signatures[template.signature];
  const erased = table.signatures[candidate.appliedSignature.value];
  const selected = table.signatures[instance.signature];
  const scope = captured.value.descriptions.get(candidate.declaration).generics;
  const carrier = signature => table.terms[signature.parameters[0].type];
  assert.equal(carrier(original).kind, "array");
  assert.equal(table.terms[carrier(original).element].kind, "param");
  assert.equal(table.terms[carrier(erased).element].primitive, "float64");
  assert.equal(table.terms[carrier(selected).element].primitive, "int32");
  assert.equal(analyzeHostProgram(input).kind, "ok");
  let work = 0;
  let entries = 0;
  assert.equal(verifyDirectNativeSignature(table, original, erased, selected, scope, candidate.bindings.value, (read, retain) => {
    work += read;
    entries += retain;
    return null;
  }), true);
  for (const [maximumWork, maximumCreatedRecords] of [[work - 1, entries], [work, entries - 1]]) {
    const account = createTypePublicationWork({ maximumWork, maximumCreatedRecords });
    const admit = (read, retain) => admitTypePublicationStep(account, read, retain);
    const stop = verifyDirectNativeSignature(table, original, erased, selected, scope, candidate.bindings.value, admit);
    assert.equal(stop === typePublicationRefusalOf(account), true);
    const unread = { get declaration() { assert.fail("a stopped array slot proof cannot reopen the original"); } };
    assert.equal(verifyDirectNativeSignature(table, unread, erased, selected, scope, candidate.bindings.value, admit) === stop, true);
  }
  assert.equal(verifyDirectNativeSignature(table, original, erased, erased, scope, candidate.bindings.value, () => null), false);
});

test("an unopened generic retains its authored native return as a qualified deferred embedding", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = await buildNativeInt32Input(fixture, `
    export function choose<T extends number>(value: T): Native { return value; }
  `, true);
  const output = analyzeHostProgram(input);
  assert.equal(output.kind, "ok", JSON.stringify(output.diagnostics));
  assert.deepEqual(output.diagnostics, []);
  const chapter = output.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const published = chapter.bodies.filter(row => row.instance.body.includes(";choose];"));
  assert.deepEqual(published.map(row => row.kind), ["template"]);
  const [template] = published;
  const [returned] = template.tir.root.statements.nodes;
  const { expression } = returned;
  const value = expression.tsonic;
  assert.equal(value.conversion.kind, "deferred");
  const { result, invocation } = value.conversion.deferred;
  assert.equal(invocation.rule, "embed");
  assert.equal(invocation.input.role, "return");
  assert.deepEqual(invocation.input.context.occurrence, { body: template.tir.body, node: expression.id });
  assert.deepEqual(invocation.input.context.origin, expression.origin);
  assert.equal(invocation.input.from.type, value.type);
  assert.equal(invocation.input.to.type, value.convertedType);
  assert.equal(result, value.convertedType);
  const { terms } = output.value.index.types;
  assert.equal(terms[value.type].kind, "param");
  assert.deepEqual(invocation.input.context.bindings.methodBindings,
    [{ kind: "rigid", parameter: terms[value.type].parameter }]);
  assert.deepEqual(terms[result], { kind: "primitive", primitive: "int32" });
});

test("a demanded generic settles the retained embedding once and publishes its authored identity", async tester => {
  const create = wiring.rules.createRuleTable;
  let embeddings = 0;
  tester.mock.method(wiring.rules, "createRuleTable", (...args) => {
    const rules = create(...args);
    return { ...rules, embed(input, work) {
      if (work?.unit?.query === "boundEmbedding") embeddings += 1;
      return rules.embed(input, work);
    } };
  });
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    function choose<T extends boolean>(value:T):boolean { return value; }
    export function first(value:boolean):boolean { return choose<boolean>(value); }
    export function second(value:boolean):boolean { return choose<boolean>(value); }
  `, ["first", "second"]);
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok");
  const typed = typeSourceBarrier(input, source.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const bodies = [...typed.value.bodies.values()].filter(body => body.body.includes(";choose];"));
  const template = bodies.find(body => body.bindings.kind === "parametric");
  const selected = bodies.find(body => body.bindings.kind === "instantiated");
  assert.equal(bodies.length, 2);
  const original = template.root.statements.nodes[0].expression;
  const completed = selected.root.statements.nodes[0].expression;
  assert.equal(original.tsonic.conversion.kind, "deferred");
  assert.equal(completed.id, original.id);
  assert.strictEqual(completed.origin, original.origin);
  assert.deepEqual(completed.tsonic.conversion, { kind: "identity" });
  assert.equal(completed.tsonic.type, completed.tsonic.convertedType);
  assert.equal(embeddings, 1);
  const { result: output, summaries: outputSummaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(output.kind, "ok", JSON.stringify(output.diagnostics));
  const chapter = output.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const execution = chapter.bodies.find(row => row.kind === "selected" && row.instance.body === selected.body);
  assert.deepEqual(execution.tir.root.statements.nodes[0].expression.tsonic.conversion, { kind: "identity" });
  assert.equal(bodySummaries(outputSummaries, execution.instance).length, 1);
});

test("a native generic uses its placed integer signature and reports only the incompatible binding", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { admitTypePublicationStep, createTypePublicationWork, typePublicationRefusalOf, verifyDirectNativeSignature, viewTypes }
    = await import("../../packages/host/dist/ir-types/index.js");
  const definition = "function choose<T extends number>(value:T):Native { return value; }";
  const good = await buildNativeInt32Input(fixture, definition
    + " export function run(value:Native):Native { return choose<Native>(value); }", true, ["run"]);
  const captured = captureSourceBarrier(good);
  assert.equal(captured.kind, "ok");
  const ready = typeSourceBarrier(good, captured.value, createAccount(good.limits.dataflow));
  assert.equal(ready.kind, "ok", JSON.stringify(ready.diagnostics));
  const bodies = [...ready.value.bodies.values()];
  const call = bodies.find(body => body.body.includes(";run];") && body.bindings.kind === "instantiated");
  const chosen = bodies.find(body => body.body.includes(";choose];") && body.bindings.kind === "instantiated");
  const original = bodies.find(body => body.body === chosen.body && body.bindings.kind === "parametric");
  const checked = captured.value.modules.flatMap(source => source.module.bodies).find(body => body.body === call.body);
  const [inventory] = checked.candidateLists;
  const { appliedSignature, bindings } = inventory.candidates[0];
  const table = viewTypes(captured.value.types);
  const erased = table.signatures[appliedSignature.value];
  const source = table.signatures[original.signature];
  const selected = table.signatures[chosen.signature];
  const scope = captured.value.descriptions.get(source.declaration).generics;
  assert.notEqual(selected.id, erased.id);
  assert.equal(table.terms[erased.result].primitive, "float64");
  assert.equal(table.terms[selected.result].primitive, "int32");
  assert.equal(table.terms[selected.parameters[0].type].primitive, "int32");
  assert.equal(chosen.root.statements.nodes[0].expression.tsonic.conversion.kind, "identity");
  assert.equal(analyzeHostProgram(good).kind, "ok");
  const unopened = await buildNativeInt32Input(fixture, definition
    + " export function run<T>(value:Native):Native { return choose<Native>(value); }", true);
  const published = analyzeHostProgram(unopened);
  assert.equal(published.kind, "ok");
  const chapter = published.value.modules.find(row => row.module === unopened.snapshot.entryPoint);
  const called = chapter.bodies.filter(body => body.instance.body.includes(";choose];"));
  assert.deepEqual(called.map(body => body.kind), ["template"]);

  const steps = [];
  assert.equal(verifyDirectNativeSignature(table, source, erased, selected, scope, bindings.value, (work, entries) => {
    steps.push({ work, entries });
    return null;
  }), true);
  const total = key => steps.reduce((sum, step) => sum + step[key], 0);
  for (const [maximumWork, maximumCreatedRecords] of [[total("work") - 1, total("entries")], [total("work"), total("entries") - 1]]) {
    const work = createTypePublicationWork({ maximumWork, maximumCreatedRecords });
    const admit = (steps, entries) => admitTypePublicationStep(work, steps, entries);
    const stopped = verifyDirectNativeSignature(table, source, erased, selected, scope, bindings.value, admit);
    assert.equal(stopped === typePublicationRefusalOf(work), true);
    const unread = { get declaration() { assert.fail("a stopped signature proof cannot reopen the original"); } };
    assert.equal(verifyDirectNativeSignature(table, unread, erased, selected, scope, bindings.value, admit) === stopped, true);
  }
  assert.equal(verifyDirectNativeSignature(table, source, erased, erased, scope, bindings.value, () => null), false,
    "the checker row cannot itself satisfy the selected native completion");

  const loss = await buildNativeInt32Input(fixture, definition
    + " export function run(value:number):Native { return choose<number>(value); }", true, ["run"]);
  const ruleTable = wiring.rules.createRuleTable;
  const lower = wiring.lowerMir.lowerToMir;
  const earned = [];
  try {
    wiring.rules.createRuleTable = deps => {
      const rules = ruleTable(deps);
      return { ...rules, embed: (input, work) => {
        const result = rules.embed(input, work);
        if (result.kind === "ok" && result.value.kind === "error")
          earned.push({ input, unit: work.unit, result, run: typeWork => rules.embed(input, { ...work, typeWork }) });
        return result;
      } };
    };
    wiring.lowerMir.lowerToMir = (deps, body, ...rest) => {
      assert.equal(body.root.kind, "SourceFile", "only the independent module initializer reaches Lower");
      return lower(deps, body, ...rest);
    };
    const refused = analyzeHostProgram(loss);
    assert.equal(refused.kind, "refused");
    assert.equal("value" in refused, false);
    assert.equal(earned.length, 1);
    const [own] = earned;
    const [emission] = own.result.emissions;
    assert.equal(refused.diagnostics.length, 1);
    assert.strictEqual(refused.diagnostics[0], emission.diagnostic);
    assert.equal(emission.diagnostic.code.rendered, "TSONIC_INCOMPATIBLE_NATIVE_FLOW");
    assert.deepEqual(emission.diagnostic.arguments.map(argument => argument.value), ["float64", "int32", "return", "lossy-numeric"]);
    assert.deepEqual(emission.identity.unit, { request: own.unit,
      position: { kind: "source-node", node: { kind: "body", value: own.input.context.occurrence } } });
    assert.equal(own.unit.query, "boundEmbedding");
    assert.strictEqual(emission.diagnostic.site.origin, own.input.context.origin);
    assert.strictEqual(own.result.positions[0].error.causes[0].diagnostic, emission.identity);
    for (const [maximumWork, maximumCreatedRecords] of [[2, 22], [3, 21]]) {
      const work = createTypePublicationWork({ maximumWork, maximumCreatedRecords });
      const stopped = own.run(work);
      assert.equal(stopped.kind, "refused");
      assert.strictEqual(stopped, typePublicationRefusalOf(work));
      assert.strictEqual(own.run(work), stopped);
    }
    for (const [maximumRecords, reached, bindingComplete] of [[22, false, false], [23, true, false], [26, true, false], [27, true, true]]) {
      earned.length = 0;
      const bounded = analyzeHostProgram({ ...loss, limits: { ...loss.limits, query: { maximumRecords } } });
      assert.equal(bounded.kind, "refused");
      assert.equal(earned.length, Number(reached));
      const diagnostics = bounded.diagnostics;
      if (reached) assert.strictEqual(diagnostics[0], earned[0].result.emissions[0].diagnostic);
      const stop = diagnostics.filter(row => row.source === "query");
      assert.equal(stop.length, 1);
      assert.equal(stop[0].code.rendered, "TSONIC_COMPILER_RESOURCE_LIMIT");
      if (bindingComplete) assert.equal(stop[0].evidence[1], "safetyDiagnostics");
      assert.equal(diagnostics.length, Number(reached) + 1);
    }
  } finally {
    wiring.rules.createRuleTable = ruleTable;
    wiring.lowerMir.lowerToMir = lower;
  }
});

test("a concrete incompatible native return reports one completed detector and leaves independent typing available", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { createTypePublicationWork, typePublicationRefusalOf } = await import("../../packages/host/dist/ir-types/index.js");
  const input = await buildNativeInt32Input(fixture, `
    export function incompatible(value: number): Native { return value; }
    export function independent(value: Native): Native { return value; }
  `, true, ["incompatible", "independent"]);
  const resume = wiring.infer.resumeSolveGroup;
  const elaborate = wiring.elaborate.elaborate;
  const createRules = wiring.rules.createRuleTable;
  const detectors = [];
  const ready = [];
  const reached = [];
  try {
    wiring.rules.createRuleTable = deps => {
      const rules = createRules(deps);
      const flow = rules.constraints.flow;
      return { ...rules, constraints: { ...rules.constraints, flow: { ...flow, evaluate: (value, work) => {
        const result = flow.evaluate(value, work);
        if (result.kind === "ok" && "emission" in result.value)
          reached.push(typeWork => flow.evaluate(value, { ...work, typeWork }));
        return result;
      } } } };
    };
    wiring.infer.resumeSolveGroup = (deps, paused, answers) => {
      const step = resume(deps, paused, answers);
      if (step.kind === "done" && step.value.kind === "ok") for (const emission of step.value.value.emissions) {
        const { position } = emission.identity.unit;
        assert.equal(position.kind, "source-node");
        const occurrence = deps.checkedNodeOf(position.node);
        assert.equal(occurrence.kind, "Identifier");
        assert.equal(occurrence.text, "value");
        assert.equal(emission.diagnostic.site.origin === occurrence.origin, true);
        const actual = step.value.value.positions.find(row => row.position.kind === "source-node"
          && row.position.node.value.body === position.node.value.body && row.position.node.value.node === position.node.value.node);
        assert.equal(actual.error.causes[0].diagnostic === emission.identity, true);
        detectors.push(emission);
      }
      return step;
    };
    wiring.elaborate.elaborate = (deps, selected) => {
      assert.equal(selected.body.body.includes(";incompatible];"), false);
      const result = elaborate(deps, selected);
      if (selected.body.body.includes(";independent];")) ready.push(result.kind);
      return result;
    };
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "refused");
    assert.equal("value" in result, false);
    assert.equal(detectors.length, 1);
    assert.equal(result.diagnostics.length, 1);
    assert.equal(result.diagnostics[0] === detectors[0].diagnostic, true);
    assert.equal(detectors[0].diagnostic.code.rendered, "TSONIC_INCOMPATIBLE_NATIVE_FLOW");
    assert.deepEqual(detectors[0].diagnostic.arguments.map(argument => argument.value), ["float64", "int32", "return", "lossy-numeric"]);
    assert.ok(ready.length > 0);
    assert.equal(ready.every(kind => kind === "ok"), true);
    assert.equal(reached.length, 1);
    for (const [maximumWork, maximumCreatedRecords, expected] of [[2, 23, "work"], [3, 22, "created-records"], [3, 23, null]]) {
      const account = createTypePublicationWork({ maximumWork, maximumCreatedRecords });
      const decision = reached[0](account);
      if (expected === null) {
        assert.equal(decision.kind, "ok");
        assert.equal(decision.value.decision.kind, "error");
        assert.deepEqual(decision.value.emission.diagnostic, detectors[0].diagnostic);
      } else {
        assert.equal(decision.kind, "refused");
        assert.deepEqual(decision.diagnostics[0].evidence.slice(0, 1), [expected]);
        assert.equal(decision === typePublicationRefusalOf(account), true);
        assert.equal(reached[0](account) === decision, true);
      }
    }
  } finally {
    wiring.infer.resumeSolveGroup = resume;
    wiring.elaborate.elaborate = elaborate;
    wiring.rules.createRuleTable = createRules;
  }
});

test("known native integer domains refuse a narrowing with no selected checked transfer", async () => {
  const { nativeIntegerPairInput } = await import("./fixtures/native-int32-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const imports = 'import type { int64 } from "native-fixture";\n';
  const input = await nativeIntegerPairInput(fixture, imports + "export function read(source:int64):Native { return source; }", ["read"]);
  const lower = wiring.lowerMir.lowerToMir;
  let refused;
  wiring.lowerMir.lowerToMir = () => assert.fail("An incompatible integer transfer must refuse before MIR.");
  try { refused = analyzeHostProgram(input); }
  finally { wiring.lowerMir.lowerToMir = lower; }
  assert.equal(refused.kind, "refused");
  assert.equal("value" in refused, false);
  assert.equal(refused.diagnostics.length, 1);
  const [diagnostic] = refused.diagnostics;
  assert.equal(diagnostic.code.rendered, "TSONIC_INCOMPATIBLE_NATIVE_FLOW");
  assert.deepEqual(diagnostic.arguments.map(argument => argument.value), ["int64", "int32", "return", "lossy-numeric"]);
  assert.equal(diagnostic.site.origin.length, "source".length);
  const file = input.snapshot.source.input.packages.files.find(row => row.path === "/project/src/main.ts");
  assert.equal(diagnostic.site.origin.start, file.text.lastIndexOf("source"));
  const wider = await nativeIntegerPairInput(fixture, imports + "export function read(source:Native):int64 { return source; }", ["read"]);
  assert.equal(analyzeHostProgram(wider).kind, "ok");
});

test("native returns preserve exact integer storage and diagnose a nonliteral Float64 transfer", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { createTypePublicationWork, typePublicationRefusalOf } = await import("../../packages/host/dist/ir-types/index.js");
  const { readyModuleRoot, readyModuleStatements } = await import("./fixtures/chapter-syntax.mjs");
  const moduleRead = "const size = 4; export function read(): number { return size; }";
  const cases = [
    [moduleRead, "int64", "size"],
    ["export function read(): number { const size = 9_007_199_254_740_993; return size; }", "int64", "size"],
    ["export function read(size = (9_007_199_254_740_993)): number { return size; }", "int64", "size"],
    ["const left = 9_007_199_254_740_993; const right = 2; export function read(): number { return left + right; }", "uint64", "left + right"],
  ];
  const createRules = wiring.rules.createRuleTable;
  const detections = [];
  try {
    wiring.rules.createRuleTable = deps => {
      const rules = createRules(deps);
      const flow = rules.constraints.flow;
      return { ...rules, constraints: { ...rules.constraints, flow: { ...flow, evaluate: (input, work) => {
        const result = flow.evaluate(input, work);
        if (input.constraint.role === "return" && result.kind === "ok" && "emission" in result.value) {
          detections.push({ emission: result.value.emission, work, input, facts: deps.selectedNativeFacts,
            run: (typeWork, floatingFormats) => createRules({
              ...deps, selectedNativeFacts: { ...deps.selectedNativeFacts, floatingFormats },
            }).constraints.flow.evaluate(input, { ...work, typeWork }),
          });
        }
        return result;
      } } } };
    };
    for (const [source, carrier, returned] of cases) {
      let input = analysisInput(fixture, "sdk-minimal", source, ["read"]);
      if (carrier === "uint64") input = { ...input, snapshot: { ...input.snapshot, nativeFacts: { ...input.snapshot.nativeFacts,
        integerOverflow: [{ carrier: "int64", operation: "add", result: "uint64", law: "wrap" }],
      } } };
      assert.equal(captureSourceBarrier(input).kind, "ok");
      const result = analyzeHostProgram(input);
      assert.equal(result.kind, "refused", source);
      assert.equal("value" in result, false);
      assert.equal(detections.length, 1);
      const [detection] = detections.splice(0);
      const [diagnostic] = result.diagnostics;
      assert.equal(result.diagnostics.length, 1);
      assert.equal(diagnostic === detection.emission.diagnostic, true);
      assert.equal(diagnostic.code.rendered, "TSONIC_INCOMPATIBLE_NATIVE_FLOW");
      assert.deepEqual(diagnostic.arguments.map(argument => argument.value), [carrier, "float64", "return", "lossy-numeric"]);
      assert.equal(diagnostic.site.origin === detection.input.origin, true);
      assert.equal(diagnostic.site.origin.start, source.lastIndexOf(returned), source);
      assert.equal(diagnostic.site.origin.length, returned.length, source);
      assert.deepEqual(detection.emission.identity.unit, { request: detection.work.unit,
        position: { kind: "source-node", node: { kind: "body", value: detection.input.constraint.occurrence } },
      });
      if (source !== moduleRead) continue;
      const [format] = detection.facts.floatingFormats;
      assert.equal(format.interchange, "ieee754-binary64");
      const unrelatedFormat = { ...format, carrier: "float32",
        get interchange() { assert.fail("an unrelated floating carrier supplied its interchange law"); } };
      for (const rows of [[format], [unrelatedFormat, format]]) {
        const formatReads = [];
        const formats = rows.slice();
        for (const [index, row] of rows.entries()) {
          Object.defineProperty(formats, index, { get() { formatReads.push(index); return row; } });
        }
        const formatHeaderWork = 1;
        const fixedDomainWork = 1;
        const detectorWork = 3;
        const exactWork = formatHeaderWork + rows.length + fixedDomainWork + detectorWork;
        for (const [maximumWork, maximumCreatedRecords] of [
          ...Array.from({ length: exactWork }, (_, work) => [work, 23]), [exactWork, 22], [exactWork, 23],
        ]) {
          const account = createTypePublicationWork({ maximumWork, maximumCreatedRecords });
          formatReads.length = 0;
          const selected = detection.run(account, formats);
          const reads = Array.from({ length: Math.min(Math.max(0, maximumWork - formatHeaderWork), rows.length) }, (_, index) => index);
          assert.deepEqual(formatReads, reads);
          if (maximumWork === exactWork && maximumCreatedRecords === 23) {
            assert.equal(selected.kind, "ok");
            assert.deepEqual(selected.value.emission.diagnostic, diagnostic);
          } else {
            assert.equal(selected.kind, "refused");
            assert.equal(selected.diagnostics[0].evidence[0], maximumWork < exactWork ? "work" : "created-records");
            assert.equal(selected === typePublicationRefusalOf(account), true);
            assert.equal(detection.run(account, formats) === selected, true);
            assert.deepEqual(formatReads, reads);
          }
        }
      }
      for (const unselected of [[], [{ ...format, interchange: "ieee754-binary32" }]]) {
        const missing = createTypePublicationWork({ maximumWork: 4, maximumCreatedRecords: 23 });
        assert.throws(() => detection.run(missing, unselected), /embedding of int64 into float64 \(return\)/u);
        assert.equal(typePublicationRefusalOf(missing), null);
      }
    }
  } finally {
    wiring.rules.createRuleTable = createRules;
  }

  const accepted = analysisInput(fixture, "sdk-minimal", `
    export function required(size: number): number { return size; }
    export function inferred(size = (9_007_199_254_740_993)) { return size; }
    export function contextual(): number { return 9_007_199_254_740_994; }
    export const omitted = inferred();
  `, ["required", "contextual"]);
  const good = analyzeHostProgram(accepted);
  assert.equal(good.kind, "ok", JSON.stringify(good.diagnostics));
  const { index: { types }, modules } = good.value;
  const chapter = modules.find(row => row.module === accepted.snapshot.entryPoint);
  const declarations = readyModuleStatements(readyModuleRoot(chapter.tree));
  for (const [name, primitive, conversion] of [
    ["required", "float64", "identity"], ["inferred", "int64", "identity"], ["contextual", "float64", "convert"],
  ]) {
    const declaration = declarations.find(row => row.kind === "FunctionDeclaration" && row.name.text === name);
    const body = chapter.bodies.find(row => row.kind === "selected" && row.instance.body === declaration.tsonic.signatures[0].body);
    assert.ok(body);
    assert.deepEqual(types.terms[body.tir.completion], { kind: "primitive", primitive });
    assert.equal(body.tir.root.statements.nodes[0].expression.tsonic.conversion.kind, conversion);
    const lowered = body.mir.blocks.flatMap(block => block.statements).filter(statement =>
      statement.kind === "assign" && statement.value.kind === "convert");
    assert.equal(lowered.length, Number(conversion === "convert"));
    if (conversion === "convert") {
      const [transfer] = lowered;
      assert.equal(transfer.value.operation.decision.operation.embedding.conversion, "literal-fit");
      const operand = body.mir.constants[transfer.value.operand.constant];
      assert.equal(operand.value.value.value.numerator, 9_007_199_254_740_994n);
    }
  }
  const inexact = analysisInput(fixture, "sdk-minimal",
    "export function read(): number { return 9_007_199_254_740_993; }", ["read"]);
  const refused = analyzeHostProgram(inexact);
  assert.equal(refused.kind, "refused");
  assert.deepEqual(refused.diagnostics.map(row => [row.code.rendered, ...row.arguments.map(argument => argument.value)]),
    [["TSONIC_INCOMPATIBLE_NATIVE_FLOW", "literal", "float64", "return", "lossy-numeric"]]);
});

test("a failed recursive native specialization leaves an independently demanded binding ready in either order", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const original = "function choose<T extends number>(value:T, again:boolean):Native{if(again){return choose<T>(value,false);}return value;}";
  const createRules = wiring.rules.createRuleTable;
  const lower = wiring.lowerMir.lowerToMir;
  const discover = wiring.summaries.dependenciesOf;
  const constrain = wiring.infer.constraintsOf;
  const earned = [];
  const inspected = [];
  const lowered = [];
  const originals = [];
  try {
    wiring.infer.constraintsOf = (deps, group) => {
      const result = constrain(deps, group);
      if (result.kind === "done" && result.value.kind === "refused")
        originals.push(...result.value.diagnostics.filter(row => row.code.rendered === "TS2304"));
      return result;
    };
    wiring.rules.createRuleTable = deps => {
      const rules = createRules(deps);
      return { ...rules, embed: (input, work) => {
        const answer = rules.embed(input, work);
        if (answer.kind === "ok") earned.push({ input, answer, unit: work.unit });
        return answer;
      } };
    };
    wiring.summaries.dependenciesOf = (deps, input) => {
      if (input.tir.body.includes(";choose];")) inspected.push(input.tir);
      return discover(deps, input);
    };
    wiring.lowerMir.lowerToMir = (deps, body, ...rest) => {
      lowered.push(body);
      return lower(deps, body, ...rest);
    };
    for (const [badFirst, withTemplate] of [[true, false], [false, false], [true, true], [false, true]]) {
      const bad = badFirst ? "aBad" : "zBad";
      const good = badFirst ? "zGood" : "aGood";
      const badSource = `export function ${bad}(value:number):Native{return choose<number>(value,true);}`;
      const goodSource = `export function ${good}(value:Native):Native{return choose<Native>(value,true);}`;
      const first = badFirst ? bad : good;
      const second = badFirst ? good : bad;
      const template = withTemplate ? "export function template<U>(value:U):boolean{return missing;}" : "";
      const independent = "export function independent(value:Native):Native{return value;}";
      const input = await buildNativeInt32Input(fixture, template + original + (badFirst ? badSource + goodSource : goodSource + badSource) + independent,
        true, withTemplate ? ["template", first, second, "independent"] : [first, second, "independent"]);
      earned.length = 0;
      inspected.length = 0;
      lowered.length = 0;
      originals.length = 0;
      const result = analyzeHostProgram(input);
      assert.equal(result.kind, "refused");
      assert.deepEqual(earned.map(row => row.answer.value.kind), badFirst ? ["error", "decided"] : ["decided", "error"]);
      const invalid = earned.find(row => row.answer.value.kind === "error");
      const valid = earned.find(row => row.answer.value.kind === "decided");
      assert.deepEqual(invalid.input.context.occurrence, valid.input.context.occurrence);
      assert.notDeepEqual(invalid.unit.key, valid.unit.key);
      assert.equal(result.diagnostics.length, withTemplate ? 2 : 1);
      assert.strictEqual(result.diagnostics.find(row => row.source === "rules"), invalid.answer.emissions[0].diagnostic);
      assert.equal(originals.length, Number(withTemplate));
      if (withTemplate) assert.strictEqual(result.diagnostics.find(row => row.code.rendered === "TS2304"), originals[0]);
      assert.equal(inspected.length, 1);
      const [healthy] = inspected;
      assert.equal(lowered.includes(healthy), true);
      assert.deepEqual(lowered.flatMap(body => {
        const owner = fixture.ids.decodeDefId(body.owner);
        assert.equal(owner.kind, "decoded");
        const name = owner.value.segments.at(-1)?.name;
        return name === undefined ? [] : [name];
      }).sort(), ["choose", good, "independent"].sort());
      const healthyReturn = healthy.root.statements.nodes[1].expression;
      assert.deepEqual(healthyReturn.tsonic.conversion, { kind: "identity" });
      assert.equal(healthyReturn.tsonic.type, valid.input.from.type);
    }
  } finally {
    wiring.rules.createRuleTable = createRules;
    wiring.summaries.dependenciesOf = discover;
    wiring.infer.constraintsOf = constrain;
    wiring.lowerMir.lowerToMir = lower;
  }
});
const readyTyping = (constraints, solution, template = null) => ({ kind: "ready", constraints, solution, template });

test("a refused required child does not hide its module's independent authored annotation error", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = analysisInput(fixture, "sdk-minimal");
  const imported = "import { missing } from './library.js';";
  const child = "export function read(): boolean { return missing; }";
  const annotation = "export type Invalid = readonly number;";
  const healthy = "export function independent(value: boolean): boolean { return !value; }";
  for (const [main, expected] of [
    [[imported, child, annotation, healthy], [2305, 1354]],
    [[imported, annotation, child, healthy], [2305, 1354]],
    [[imported.replace("missing", "value as missing"), child, annotation, healthy], [1354]],
    [[imported, child, annotation.replace("readonly ", ""), healthy], [2305]],
    [[imported.replace("missing", "value as missing"), child, annotation.replace("readonly ", ""), healthy], []],
  ]) {
    const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": main.join("\n"), "library.ts": "export const value: boolean = true;" },
      libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
    const selected = { ...input, snapshot };
    const capture = captureSourceBarrier(selected);
    assert.equal(capture.kind, "ok");
    const module = capture.value.modules.find(row => row.module.module === snapshot.entryPoint).module;
    const originals = module.checkerDiagnostics;
    assert.deepEqual(originals.map(row => row.code.number), expected);
    const typed = typeSourceBarrier(selected, capture.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, expected.length === 0 ? "ok" : "diagnosed");
    assert.deepEqual(typed.diagnostics.map(row => row.code.number), expected);
    for (const [position, diagnostic] of typed.diagnostics.entries()) assert.strictEqual(diagnostic, originals[position]);
    assert.equal("initializationRoots" in typed.value, expected.length === 0);
  }
});

test("an unknown callee reports its original checker error without replay or a partial Program", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const rejected = "export function read(callee: unknown): boolean { return callee(); }";
  const independent = "export function other(): boolean { return missing; }";
  for (const [rows, codes] of [[[rejected, independent], ["TS18046", "TS2304"]],
    [[independent, rejected], ["TS2304", "TS18046"]]]) {
    const input = analysisInput(fixture, "sdk-minimal", rows.join("\n"));
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const original = checked.checkerDiagnostics.find(row => row.code.rendered === "TS18046");
    assert.ok(original);
    const fn = checked.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration" && node.name.text === "read");
    const call = fn.body.statements.nodes[0].expression;
    const application = call.tsonic.application;
    assert.equal(application.kind, "unavailable");
    assert.equal(application.reason, "checker-error");
    assert.equal(application.causes.length, 1);
    const cause = application.causes[0].diagnostic.diagnostic;
    assert.equal(cause.module, checked.module);
    assert.equal(checked.checkerDiagnostics[cause.index] === original, true);
    const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "refused");
    assert.deepEqual(typed.diagnostics.map(row => row.code.rendered), codes);
    assert.equal(typed.diagnostics.find(row => row.code.rendered === "TS18046") === original, true);
    const published = analyzeHostProgram(input);
    assert.equal(published.kind, "refused");
    assert.equal("value" in published, false);
    assert.deepEqual(published.diagnostics.map(row => row.code.rendered), codes);
  }
});

test("the original Forms refusal and an independent checker error both survive either authored order", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const denied = "export declare const absent: boolean;";
  const checker = "export function read(): boolean { return missing; }";
  const forms = "TSONIC_SOURCE_FORM_UNSUPPORTED";
  for (const [rows, codes] of [[[denied, checker], [forms, "TS2304"]], [[checker, denied], ["TS2304", forms]]]) {
    const input = analysisInput(fixture, "sdk-minimal", rows.join("\n"));
    const source = captureSourceBarrier(input);
    assert.equal(source.kind, "ok");
    const actual = source.value.modules.find(row => row.module.module === input.snapshot.entryPoint);
    const original = actual.module.checkerDiagnostics.find(row => row.code.rendered === "TS2304");
    const typed = typeSourceBarrier(input, source.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "refused");
    assert.equal("value" in typed, false);
    assert.deepEqual(typed.diagnostics.map(row => row.code.rendered), codes);
    assert.strictEqual(typed.diagnostics.find(row => row.code.rendered === "TS2304"), original);
  }
});

test("a refused module initializer retains its original cause while independent declarations are checked", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const broken = "export const value: boolean = missing;";
  const inferred = "export const value = missing;";
  const separate = "export type Invalid = readonly number;";
  for (const [sourceText, codes] of [
    [broken, ["TS2304"]], [inferred, ["TS2304"]], [`${broken}\n${separate}`, ["TS2304", "TS1354"]],
    [`${separate}\n${broken}`, ["TS1354", "TS2304"]],
  ]) {
    const input = analysisInput(fixture, "sdk-minimal", sourceText);
    const source = captureSourceBarrier(input);
    assert.equal(source.kind, "ok");
    const authored = source.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.checkerDiagnostics;
    const typed = typeSourceBarrier(input, source.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "refused");
    assert.equal(Object.hasOwn(typed, "value"), false);
    assert.deepEqual(typed.diagnostics.map(row => row.code.rendered), codes);
    for (const diagnostic of typed.diagnostics) assert.equal(authored.includes(diagnostic), true);
  }
});

test("a separate initializer retains the original failure of its actual destination annotation", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const local = "export function read():boolean { let value:Missing=true; return !value; }";
  const both = local.replace("=true", "=missingValue");
  const independent = "export type Invalid = readonly number;";
  for (const [source, codes] of [[local, ["TS2304"]], [both, ["TS2304", "TS2304"]], [`${local}\n${independent}`, ["TS2304", "TS1354"]],
    [`${independent}\n${local}`, ["TS1354", "TS2304"]], [local.replace("Missing", "boolean"), []]]) {
    const input = analysisInput(fixture, "sdk-minimal", source, ["read"]);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, codes.length === 0 ? "ok" : "refused");
    assert.deepEqual(typed.diagnostics.map(row => row.code.rendered), codes);
    if (codes.length === 0) continue;
    assert.equal(Object.hasOwn(typed, "value"), false);
    const originals = module.checkerDiagnostics.filter(row => row.code.rendered === "TS2304");
    assert.deepEqual(originals.map(row => row.site.origin.start), source === both
      ? [source.indexOf("Missing"), source.indexOf("missingValue")] : [source.indexOf("Missing")]);
    const retained = typed.diagnostics.filter(row => row.code.rendered === "TS2304");
    assert.equal(retained.every((row, index) => row === originals[index]), true);
  }
});

test("authored debugger statements reach Forms at their exact checked occurrences without hiding an independent error", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const independent = "export function independent(): boolean { return missing; }";
  const nested = "export function nested(): boolean { debugger; return missing; }";
  const unsupported = "TSONIC_SOURCE_FORM_UNSUPPORTED";
  for (const [sourceText, codes] of [
    [`debugger;\n${independent}`, [unsupported, "TS2304"]],
    [`${independent}\ndebugger;`, ["TS2304", unsupported]],
    [nested, [unsupported, "TS2304"]],
    ["export function repeated(): boolean { debugger; debugger; return true; }", [unsupported, unsupported]],
  ]) {
    const input = analysisInput(fixture, "sdk-minimal", sourceText);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const main = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint);
    const authored = main.nodes.filter(node => node.kind === "DebuggerStatement");
    assert.deepEqual(authored.map(node => [node.origin.start, node.origin.length, node.tsonic]),
      [...sourceText.matchAll(/debugger;/gu)].map(match => [match.index, "debugger;".length, null]));
    const originalChecker = main.module.checkerDiagnostics.find(row => row.code.rendered === "TS2304");
    const report = wiring.validate.formDiagnostics;
    const earned = new Map();
    wiring.validate.formDiagnostics = (deps, site, unit) => {
      assert.equal(site.report === site.cut && authored.includes(site.report), true);
      assert.equal(earned.has(site.report), false);
      const result = report(deps, site, unit);
      earned.set(site.report, result.diagnostics[0]);
      assert.deepEqual(result.value.report.position, { kind: "module-node", module: main.module.module, node: site.report.id });
      return result;
    };
    try {
      const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
      assert.equal(typed.kind, "refused");
      assert.equal(Object.hasOwn(typed, "value"), false);
      assert.deepEqual(typed.diagnostics.map(row => row.code.rendered), codes);
      const forms = typed.diagnostics.filter(row => row.code.rendered === unsupported);
      assert.equal(forms.length, authored.length);
      for (const [position, node] of authored.entries()) {
        assert.equal(forms[position] === earned.get(node) && forms[position].site.origin === node.origin, true);
        assert.deepEqual(forms[position].arguments, [{ kind: "text", value: "DebuggerStatement" }]);
      }
      assert.equal(typed.diagnostics.find(row => row.code.rendered === "TS2304") === originalChecker, true);
    } finally {
      wiring.validate.formDiagnostics = report;
    }
  }
  const denied = analyzeHostProgram(analysisInput(fixture, "sdk-minimal", "debugger;"));
  assert.equal(denied.kind, "refused");
  assert.deepEqual(denied.diagnostics.map(row => row.code.rendered), [unsupported]);
  assert.equal(Object.hasOwn(denied, "value"), false);
  const quoted = analysisInput(fixture, "sdk-minimal", 'export function text(): string { return "debugger;"; }');
  const captured = captureSourceBarrier(quoted);
  assert.equal(captured.kind, "ok");
  const typed = typeSourceBarrier(quoted, captured.value, createAccount(quoted.limits.dataflow));
  assert.equal(typed.kind, "ok");
  assert.deepEqual(typed.diagnostics, []);
  const control = analyzeHostProgram(analysisInput(fixture, "sdk-minimal",
    "/* debugger; */ function debuggerValue(): boolean { return true; } export function read(): boolean { return debuggerValue(); }"));
  assert.equal(control.kind, "ok");
  assert.deepEqual(control.diagnostics, []);
});

test("excluded executable expressions report only their authored outer Forms occurrence", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const unsupported = "TSONIC_SOURCE_FORM_UNSUPPORTED";
  const root = "/project/node_modules/dependency";
  const independent = "export function independent(): boolean { return missing; }";
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }];
  for (const [file, form, expression] of [
    ["main.tsx", "JsxElement", "<div><span>{import('dependency')}</span></div>"],
    ["main.tsx", "JsxSelfClosingElement", "<div callback={() => { debugger; }} />"],
    ["main.tsx", "JsxFragment", "<><div /></>"],
    ["main.ts", "DynamicImport", "import('dependency')"],
    ["main.ts", "DynamicImport", "import('dependency', { with: { type: 'json' } })"],
    ["main.ts", "DynamicImport", "import(name)"],
  ]) {
    for (const earlier of [true, false]) {
      const containing = `export function choose(name: string): boolean { ${expression}; return true; }`;
      const authored = (earlier ? [containing, independent] : [independent, containing]).join("\n");
      const input = { ...analysisInput(fixture, "sdk-minimal", authored), snapshot: fixture.projectSnapshot({
        sourceFiles: { [file]: authored }, libraries,
        extraFiles: { [root + "/package.json"]: JSON.stringify({ name: "dependency", version: "1.0.0", types: "index.ts" }) },
        otherPackages: [{ root, name: "dependency", modules: { "index.ts": ["source", "export type Item = boolean;", false] } }],
      }) };
      const captured = captureSourceBarrier(input);
      assert.equal(captured.kind, "ok");
      const main = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint);
      const cut = main.nodes.find(row => row.kind === "ExcludedExpression");
      const start = authored.indexOf(expression);
      assert.deepEqual(cut.origin, { module: main.module.module, start, length: expression.length, derived: [] });
      assert.deepEqual([cut.form, cut.tsonic], [form, null]);
      assert.equal(main.nodes.filter(node => node.kind === "ExcludedExpression").length, 1);
      assert.equal(main.nodes.some(node => node.parent === cut.id), false, "excluded operands were not opened");
      assert.deepEqual(main.module.moduleLinks, []);
      const original = main.module.checkerDiagnostics.find(item => item.code.rendered === "TS2304");
      const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
      assert.equal(typed.kind, "refused");
      assert.equal(Object.hasOwn(typed, "value"), false);
      assert.deepEqual(typed.diagnostics.map(row => row.code.rendered), earlier ? [unsupported, "TS2304"] : ["TS2304", unsupported]);
      const reported = typed.diagnostics.find(row => row.code.rendered === unsupported);
      assert.equal(reported.site.origin === cut.origin, true);
      assert.deepEqual(reported.arguments, [{ kind: "text", value: form }]);
      assert.equal(typed.diagnostics.find(row => row.code.rendered === "TS2304") === original, true);
    }
  }
});

test("type-only import retains its actual declaration and leaves an excluded dependency unopened", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const root = "/project/node_modules/dependency";
  const dependency = fixture.moduleOf(fixture.packageOf(root), "index.ts");
  const make = (source, entries = []) => ({
    ...analysisInput(fixture, "sdk-minimal", source),
    snapshot: fixture.projectSnapshot({
      sourceFiles: { "main.ts": source }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
      externalEntries: entries.map(name => ({ module: fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts"), name })),
      extraFiles: { [root + "/package.json"]: JSON.stringify({ name: "dependency", version: "1.0.0", types: "index.ts" }) },
      otherPackages: [{ root, name: "dependency", modules: { "index.ts": ["source",
        "export type Item = boolean; export function denied(): boolean { import('dependency'); return true; }", false] } }],
    }),
  });
  const input = make("export type Offered = import('dependency').Item; export function ordinary(): Offered { return true; }");
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const [upstream] = captured.value.modules.find(row => row.module.module === dependency).module.tree.statements.nodes;
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const annotation = checked.tree.statements.nodes[0].type;
  assert.equal(annotation.kind, "ImportType");
  assert.deepEqual(annotation.tsonic.referencedDefinitions, [upstream.tsonic.definition]);
  const good = analyzeHostProgram(input);
  assert.equal(good.kind, "ok", JSON.stringify(good.diagnostics));
  const { index, modules } = good.value;
  const chapter = modules.find(row => row.module === dependency);
  assert.equal(chapter.tree.kind, "checked-root");
  assert.equal(chapter.bodies.length, 0);
  const excluded = chapter.tree.root.statements.nodes.find(node => node.kind === "FunctionDeclaration");
  assert.equal(excluded.body.statements.nodes[0].expression.kind, "ExcludedExpression");
  assert.equal(excluded.body.statements.nodes[0].expression.form, "DynamicImport");
  assert.equal(index.initialization.modules.some(row => {
    const body = fixture.ids.decodeBodyId(row.instance.body);
    assert.equal(body.kind, "decoded");
    const owner = fixture.ids.decodeDefId(body.value.owner);
    assert.equal(owner.kind, "decoded");
    return owner.value.module === dependency;
  }), false);
  const entered = analyzeHostProgram(make("import {denied} from 'dependency'; export function run(): boolean { return denied(); }", ["run"]));
  assert.equal(entered.kind, "refused");
  assert.deepEqual(entered.diagnostics.map(row => [row.code.rendered, row.site.origin.module]),
    [["TSONIC_SOURCE_FORM_UNSUPPORTED", dependency]]);
  assert.equal(Object.hasOwn(entered, "value"), false);
});

test("selected throw refuses the immediate effect-only operand, keeping independent diagnostics in either source order", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const effect = "function effect(): void { return; }";
  const checker = "export function independent(): boolean { return missing; }";
  const code = "TSONIC_EFFECT_ONLY_THROW_OPERAND";
  for (const operand of ["effect()", "(effect())", "((effect()))"]) {
    const consumer = `export function run(): void { throw ${operand}; }`;
    for (const [rows, ordered] of [
      [[effect, consumer], [code]], [[effect, consumer, checker], [code, "TS2304"]],
      [[effect, checker, consumer], ["TS2304", code]],
    ]) {
      const source = rows.join("\n");
      const input = analysisInput(fixture, "sdk-minimal", source);
      const captured = captureSourceBarrier(input);
      assert.equal(captured.kind, "ok");
      const original = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
      const result = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
      assert.equal(result.kind, "refused", operand);
      assert.equal("value" in result, false);
      assert.deepEqual(result.diagnostics.map(row => row.code.rendered), ordered);
      const diagnostic = result.diagnostics.find(row => row.code.rendered === code);
      assert.equal(diagnostic.source, "rules");
      assert.equal(diagnostic.site.kind, "source");
      assert.equal(diagnostic.site.origin.module, input.snapshot.entryPoint);
      assert.equal(source.slice(diagnostic.site.origin.start, diagnostic.site.origin.start + diagnostic.site.origin.length), operand);
      if (ordered.includes("TS2304")) assert.strictEqual(result.diagnostics.find(row => row.code.rendered === "TS2304"),
        original.checkerDiagnostics.find(row => row.code.rendered === "TS2304"));
      const published = analyzeHostProgram(input);
      assert.equal(published.kind, "refused");
      assert.equal("value" in published, false);
      assert.deepEqual(published.diagnostics, result.diagnostics);
    }
  }
  const literal = analysisInput(fixture, "sdk-minimal", 'export function run(): void { throw "message"; }');
  const captured = captureSourceBarrier(literal);
  assert.equal(captured.kind, "ok");
  assert.equal(typeSourceBarrier(literal, captured.value, createAccount(literal.limits.dataflow)).kind, "ok");
  for (const [parameters, operand] of [["message: string", "message"], ["", "void effect()"], ["", "(void effect())"]]) {
    const input = analysisInput(fixture, "sdk-minimal", `${effect} export function run(${parameters}): void { throw ${operand}; }`);
    assert.equal(analyzeHostProgram(input).kind, "ok", operand);
  }
});

test("Elaborate transports the selected throw Rules refusal by identity with its actual call decision", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const elaborate = wiring.elaborate.elaborate;
  const reports = [];
  wiring.elaborate.elaborate = (deps, input) => {
    const statement = input.body.root.kind === "Block" ? input.body.root.statements.nodes[0] : null;
    if (statement?.kind !== "ThrowStatement" || input.typing.kind !== "ready") return elaborate(deps, input);
    const actual = input.typing.solution.constraints.find(row =>
      row.constraint.body === input.body.body && row.decision.kind === "call").decision.application;
    const original = deps.rules.checkThrowOperandUse;
    const refusals = [];
    const result = elaborate({ ...deps, rules: { ...deps.rules, checkThrowOperandUse: evidence => {
      assert.strictEqual(evidence.instance, input.instance);
      assert.deepEqual(evidence.statement, { body: input.body.body, node: statement.id });
      assert.deepEqual(evidence.operand, { body: input.body.body, node: statement.expression.id });
      assert.strictEqual(evidence.origin, statement.expression.origin);
      assert.equal(evidence.selected.kind, "application");
      assert.deepEqual(evidence.selected.producer, { body: input.body.body, node: statement.expression.expression.id });
      assert.strictEqual(evidence.selected.decision, actual);
      assert.deepEqual(deps.typeOf(actual.result), { kind: "intrinsic", intrinsic: "void" });
      const refusal = original(evidence);
      assert.equal(refusal.kind, "refused");
      refusals.push(refusal);
      return refusal;
    } } }, input);
    assert.equal(result.kind, "no-result");
    assert.equal("value" in result, false);
    assert.equal(refusals.length, 1);
    assert.equal(result.causes.length, 1);
    assert.equal(result.causes[0].kind, "producer");
    assert.strictEqual(result.causes[0].refusal, refusals[0]);
    assert.strictEqual(result.diagnostics[0], refusals[0].diagnostics[0]);
    reports.push(result.diagnostics[0]);
    return result;
  };
  try {
    const result = analyzeHostProgram(analysisInput(fixture, "sdk-minimal",
      "function effect(): void { return; } export function run(): void { throw (effect()); }"));
    assert.equal(result.kind, "refused");
    assert.equal(reports.length, 1);
    assert.strictEqual(result.diagnostics[0], reports[0]);
  } finally {
    wiring.elaborate.elaborate = elaborate;
  }
});

test("actual reads and call candidates cannot demand a Forms-refused producer", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const constraints = wiring.infer.constraintsOf;
  const declared = wiring.decls.declaredSignatureOf;
  const resume = wiring.infer.resumeConstraintsOf;
  const reportForms = wiring.validate.formDiagnostics;
  try {
    for (const [producer, value] of [
      ["export declare const hidden = true;", "hidden"],
      ["export declare function hidden(value: boolean = true): boolean { return value; }", "hidden(true)"],
    ]) {
      const input = analysisInput(fixture, "sdk-minimal", `${producer}
export function read(): boolean { return ${value}; }
export function healthy(value: boolean): boolean { return !value; }`);
      const captured = captureSourceBarrier(input);
      assert.equal(captured.kind, "ok");
      const source = captured.value;
      const [denied, read, healthy] = source.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes;
      const owner = denied.kind === "VariableStatement" ? denied.declarationList.declarations.nodes[0] : denied;
      const definition = owner.kind === "VariableDeclaration" ? owner.tsonic.declaration.definition : owner.tsonic.definition;
      let deniedGroup = null;
      let healthyGroups = 0;
      let denial = null;
      let actualReport = null;
      wiring.validate.formDiagnostics = (deps, site, unit) => {
        const result = reportForms(deps, site, unit);
        if (site.cut === denied) actualReport = result.value;
        return result;
      };
      wiring.infer.constraintsOf = (deps, group) => {
        const result = constraints(deps, group);
        if (group.bodies.includes(healthy.tsonic.body)) healthyGroups += 1;
        if (!group.bodies.includes(read.tsonic.body)) return result;
        assert.equal(result.kind, "paused");
        denial = result.requests.find(request => request.kind === "form-cut");
        assert.ok(denial);
        assert.equal(deps.structuralCuts.declaration(definition), true);
        assert.equal(denial.at.body, read.tsonic.body);
        assert.equal(typeof denial.at.node, "number");
        assert.equal(denial.definition, definition);
        assert.equal(result.requests.some(request => request.kind === "inferred-part" && request.part.definition === definition
          || request.kind === "declaredSignatureOf" && request.request.definition === definition), false);
        deniedGroup = group;
        return result;
      };
      wiring.decls.declaredSignatureOf = (deps, request, cuts) => {
        assert.notEqual(request.definition, definition, "a denied endpoint must not start");
        return declared(deps, request, cuts);
      };
      wiring.infer.resumeConstraintsOf = (deps, paused, answers) => {
        assert.notStrictEqual(paused.group, deniedGroup, "a denied demand cannot supply a fabricated answer");
        return resume(deps, paused, answers);
      };
      const typed = typeSourceBarrier(input, source, createAccount(input.limits.dataflow));
      assert.equal(typed.kind, "refused");
      assert.ok(denial);
      assert.equal(healthyGroups, 1);
      assert.equal(typed.diagnostics.length, 1);
      assert.ok(actualReport);
      assert.strictEqual(typed.diagnostics[0], actualReport.diagnostics[0]);
      assert.equal(typed.diagnostics[0].code.rendered, "TSONIC_SOURCE_FORM_UNSUPPORTED");
    }
  } finally {
    wiring.infer.constraintsOf = constraints;
    wiring.decls.declaredSignatureOf = declared;
    wiring.infer.resumeConstraintsOf = resume;
    wiring.validate.formDiagnostics = reportForms;
  }
});

test("enclosing typing stops before another root after the actual Query or Types owner exhausts", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { usedPublicationWork } = await import("../../packages/host/dist/ir-types/work.js");
  const input = analysisInput(fixture, "sdk-minimal", `export function first() { return 1; }
export function later(value: boolean): boolean { return !value; }`);
  const ample = captureSourceBarrier(input);
  assert.equal(ample.kind, "ok");
  const maximumWork = usedPublicationWork(ample.value.typeWork);
  const forms = wiring.validate.formDiagnostics;
  const constraints = wiring.infer.constraintsOf;
  const elaborate = wiring.elaborate.elaborate;
  try {
    for (const [maximumRecords, owner] of [[0, "query"], [7, "ir-types"]]) {
      const selected = { ...input, limits: { ...input.limits, query: { maximumRecords },
        instantiation: { ...input.limits.instantiation, maximumWork } } };
      const captured = captureSourceBarrier(selected);
      assert.equal(captured.kind, "ok");
      assert.equal(usedPublicationWork(captured.value.typeWork), maximumWork);
      let formsStarted = 0;
      let constraintsStarted = 0;
      wiring.validate.formDiagnostics = (...args) => {
        assert.notEqual(owner, "query", "the database stops before the first producer");
        formsStarted += 1;
        return forms(...args);
      };
      wiring.infer.constraintsOf = (deps, group) => {
        constraintsStarted += 1;
        assert.equal(owner, "ir-types");
        assert.equal(constraintsStarted, 1, "no next independent root after shared Types stops");
        assert.strictEqual(deps.typeWork, captured.value.typeWork);
        return constraints(deps, group);
      };
      wiring.elaborate.elaborate = () => assert.fail("shared exhaustion must not start elaboration");
      const stopped = typeSourceBarrier(selected, captured.value, createAccount(input.limits.dataflow));
      assert.equal(stopped.kind, "refused");
      assert.equal("value" in stopped, false);
      assert.deepEqual(stopped.diagnostics.map(row => row.source), [owner]);
      const actual = fixture.types.typePublicationRefusalOf(captured.value.typeWork);
      if (owner === "ir-types") {
        assert.equal(actual.kind, "refused");
        assert.strictEqual(stopped.diagnostics[0], actual.diagnostics[0]);
        assert.equal(stopped.diagnostics[0].arguments.some(row => row.kind === "number" && row.value === maximumWork), true);
        assert.equal(formsStarted, 0);
        assert.equal(constraintsStarted, 1);
      } else {
        assert.equal(actual, null);
        assert.equal(formsStarted, 0);
        assert.equal(constraintsStarted, 0);
      }
    }
  } finally {
    wiring.validate.formDiagnostics = forms;
    wiring.infer.constraintsOf = constraints;
    wiring.elaborate.elaborate = elaborate;
  }
});

test("the enclosing typed barrier retains the actual Types and Query completion stops for one selected endpoint", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { usedPublicationWork } = await import("../../packages/host/dist/ir-types/work.js");
  const input = analysisInput(fixture, "sdk-minimal", `export function first(value: boolean): boolean { return value; }
export function caller(value: boolean): boolean { return first(value); }
export function later(value: boolean): boolean { return !value; }`);
  const { signatureRequestData, typePublicationRefusalOf } = fixture.types;
  const declared = wiring.decls.declaredSignatureOf;
  const constraints = wiring.infer.constraintsOf;
  const elaborate = wiring.elaborate.elaborate;
  let prefix = null;
  let selectedRequest = null;
  try {
    wiring.decls.declaredSignatureOf = (deps, request, cuts) => {
      if (request.bindings.kind === "instantiated") {
        assert.equal(prefix, null);
        prefix = usedPublicationWork(deps.typeWork);
        selectedRequest = request;
      }
      return declared(deps, request, cuts);
    };
    const healthy = captureSourceBarrier(input);
    assert.equal(healthy.kind, "ok");
    assert.equal(typeSourceBarrier(input, healthy.value, createAccount(input.limits.dataflow)).kind, "ok");
    assert.ok(prefix > 0 && selectedRequest !== null);
    const selected = { ...input, limits: { ...input.limits, query: { maximumRecords: 9 },
      instantiation: { ...input.limits.instantiation, maximumWork: prefix } } };
    const captured = captureSourceBarrier(selected);
    assert.equal(captured.kind, "ok");
    const source = captured.value;
    const [first, caller] = source.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes;
    assert.strictEqual(selectedRequest.definition, first.tsonic.definition);
    const groups = [];
    let producerStop = null;
    wiring.infer.constraintsOf = (deps, group) => {
      assert.equal(producerStop, null, "the next inference root must remain unread");
      groups.push(group);
      return constraints(deps, group);
    };
    wiring.decls.declaredSignatureOf = (deps, request, cuts) => {
      assert.equal(producerStop, null, "no later semantic endpoint or key may be demanded");
      const result = declared(deps, request, cuts);
      if (request.bindings.kind === "instantiated") {
        assert.deepEqual(request, selectedRequest);
        assert.equal(result.kind, "done");
        assert.equal(result.value.kind, "refused");
        producerStop = result.value;
      }
      return result;
    };
    wiring.elaborate.elaborate = () => assert.fail("no elaboration from an uncomputed group");
    const stopped = typeSourceBarrier(selected, source, createAccount(input.limits.dataflow));
    assert.equal(stopped.kind, "refused");
    assert.equal("value" in stopped, false);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].bodies.includes(caller.tsonic.body), true);
    assert.deepEqual(stopped.diagnostics.map(row => row.source), ["ir-types", "query"]);
    assert.strictEqual(typePublicationRefusalOf(source.typeWork), producerStop);
    assert.strictEqual(stopped.diagnostics[0], producerStop.diagnostics[0]);
    assert.deepEqual(stopped.diagnostics[1].evidence, ["query.maximumRecords", ...stopped.diagnostics[0].evidence.slice(1)]);
    assert.equal(stopped.diagnostics[1].arguments.some(row => row.kind === "number" && row.value === selected.limits.query.maximumRecords), true);
    const declarations = { modules: source.modules, types: source.types, typeWork: source.typeWork,
      bindingScopeOf: definition => source.descriptions.get(definition).generics,
      typeExpansion: selected.limits.instantiation.typeExpansion };
    const { cuts } = checkedInputs.checkedSourceViews(source.modules);
    const database = query.createDatabase(declarations, { maximumRecords: 2 }, () => assert.fail("a stopped endpoint cannot recurse"));
    const endpoint = { name: "declaredSignatureOf", keyData: signatureRequestData, answerPolicy: { kind: "refusal-only" },
      compute: ({ inputs }, request) => {
        const result = declared(inputs, request, cuts);
        assert.equal(result.kind, "done");
        assert.strictEqual(result.value, producerStop);
        return result.value;
      } };
    const repeated = database.run(endpoint, selectedRequest);
    assert.equal(database.isRecordLimitRefusal(repeated), true);
    const [originalTypes, originalQuery] = database.diagnostics();
    assert.strictEqual(originalTypes, producerStop.diagnostics[0]);
    assert.strictEqual(originalQuery, repeated.diagnostics[0]);
    assert.deepEqual(database.errorOf({ request: { query: endpoint.name, key: signatureRequestData(selectedRequest) },
      position: { kind: "result" } }), { kind: "uncomputed" });
  } finally {
    wiring.decls.declaredSignatureOf = declared;
    wiring.infer.constraintsOf = constraints;
    wiring.elaborate.elaborate = elaborate;
  }
});

test("a native sum payload fits the actual advertised int32 arm before selecting injection", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { selectNativeSumPayload } = await import("../../packages/host/dist/rules/sums.js");
  const { createTypePublicationWork, typePublicationRefusalOf, verifyNativeFacts } = await import("../../packages/host/dist/ir-types/index.js");
  const { usedPublicationRecords, usedPublicationWork } = await import("../../packages/host/dist/ir-types/work.js");
  const input = await buildNativeInt32Input(fixture, `
    export function widen(value: Native | string): Native | string { return value; }
    export function integer(): Native { return 3; }
    export function text(): string { return "peer"; }
  `, true);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", checked.diagnostics[0]?.message);
  const chapter = checked.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [widen, integer, text] = chapter.tree.statements.nodes.filter(node => node.kind === "FunctionDeclaration");
  const storage = widen.parameters.nodes[0].type.tsonic.type.value;
  const offered = integer.type.tsonic.type.value;
  const peer = text.type.tsonic.type.value;
  const literal = integer.body.statements.nodes[0].expression;
  const source = literal.tsonic.value.views.read.value;
  const native = input.snapshot.nativeFacts;
  assert.deepEqual(verifyNativeFacts(native), []);
  assert.deepEqual(fixture.types.readType(checked.value.types, offered), { kind: "primitive", primitive: "int32" });
  assert.deepEqual(fixture.types.readType(checked.value.types, storage).members.toSorted((left, right) => left - right),
    [offered, peer].toSorted((left, right) => left - right));
  const request = { source, storage, advertised: offered };
  const unit = { query: "solutionOf", key: "selected-native-sum" };
  const deps = { types: checked.value.types, selectedNativeFacts: native };
  const read = ({ source, storage, advertised }, maximumWork = 10000, maximumCreatedRecords = 10000,
    typeWork = createTypePublicationWork({ maximumWork, maximumCreatedRecords })) => {
    const result = selectNativeSumPayload(deps, source, storage, advertised, literal.origin, { typeWork, unit });
    if (result?.kind === "refused") {
      assert.strictEqual(typePublicationRefusalOf(typeWork), result);
      const unread = { get types() { assert.fail("a stopped selection cannot open the type arena"); } };
      assert.strictEqual(selectNativeSumPayload(unread, source, storage, advertised, literal.origin, { typeWork, unit }), result);
    }
    return result;
  };
  const ample = createTypePublicationWork({ maximumWork: 10000, maximumCreatedRecords: 10000 });
  const admitted = read(request, undefined, undefined, ample);
  assert.equal(admitted.kind, "ok", JSON.stringify(admitted.diagnostics));
  assert.deepEqual(admitted.value, { from: source, to: storage, alternative: offered, fit: "literal-fit" });
  assert.equal(read({ ...request, advertised: peer }).value, "unavailable");
  assert.equal(read({ ...request, storage: offered }), null);
  const requestAndSelection = 1 + 2;
  assert.equal(read({ ...request, source: offered }, 10000, requestAndSelection - 1).kind, "refused");
  assert.deepEqual(read({ ...request, source: offered }, 10000, requestAndSelection).value,
    { from: offered, to: storage, alternative: offered, fit: "identity" });
  assert.deepEqual(read({ ...request, advertised: null }).value, admitted.value);
  const unopened = { get source() { assert.fail("a first admission cut leaves the source unread"); } };
  assert.equal(fixture.types.nativeSumPayloadOf(fixture.types.viewTypes(deps.types), unopened, native,
    work => work <= 1).kind, "resource-stop");
  assert.equal(read(request, 1).kind, "refused");
  const work = usedPublicationWork(ample);
  const records = usedPublicationRecords(ample);
  assert.equal(read(request, work - 1, records).kind, "refused");
  assert.equal(read(request, work, records - 1).kind, "refused");
  assert.deepEqual(read(request, work, records).value, admitted.value);
});

test("an authored overload retains its native argument payload in the wider implementation formal", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { accountFailure, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { lowerToMir } = await import("../../packages/host/dist/lower-mir/index.js");
  const { lowerMirDeps } = await import("../../packages/host/dist/pipeline/lower-mir-step.js");
  const { instanceKey } = await import("../../packages/host/dist/ir-types/index.js");
  const { tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js");
  const input = await buildNativeInt32Input(fixture, `
    function choose(value: Native): boolean;
    function choose(value: string): boolean;
    function choose(value: Native | string): boolean { return true; }
    export function run(): boolean { choose("peer"); return choose(3); }
  `, true, ["run"]);
  const selected = input;
  const captured = captureSourceBarrier(selected);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const typed = typeSourceBarrier(selected, captured.value, createAccount(selected.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const caller = [...typed.value.bodies.values()].find(row => row.bindings.kind === "instantiated" && row.owner.endsWith(";run]"));
  const call = caller.root.statements.nodes[1].expression;
  const textCall = caller.root.statements.nodes[0].expression;
  const application = call.tsonic.application.decision;
  const { decision } = application.callee;
  const placed = fixture.types.readSignature(captured.value.types, decision.completion.signature);
  const advertised = fixture.types.readSignature(captured.value.types, decision.advertised.signature);
  assert.notEqual(placed.declaration, advertised.declaration);
  assert.deepEqual(decision.parameters, [{ kind: "sum-argument", parameter: 0, argument: 0, component: null, passing: "by-value",
    injection: { from: call.arguments.nodes[0].tsonic.convertedType, to: placed.parameters[0].type,
      alternative: advertised.parameters[0].type, fit: "literal-fit" } }]);
  const [numeric] = decision.parameters;
  const [peer] = textCall.tsonic.application.decision.callee.decision.parameters;
  assert.equal(peer.kind, "sum-argument");
  assert.equal(peer.injection.to, numeric.injection.to);
  assert.notEqual(peer.injection.alternative, numeric.injection.alternative);
  const checkedCall = captured.value.checked.nodeOf({ kind: "body", value: { body: caller.body, node: call.id } });
  assert.equal(checkedCall.tsonic.application.kind, "available");
  assert.equal(call.id, checkedCall.id);
  const interner = captured.value.types;
  const defs = { completionSelector: fixture.types.internType(interner, { kind: "primitive", primitive: "int32" }),
    exceptionStorage: fixture.types.internType(interner, { kind: "intrinsic", intrinsic: "unknown" }) };
  const run = { interner, defs, table: fixture.types.viewTypes(interner), selectedNativeFacts: selected.snapshot.nativeFacts,
    lowering: selected.limits.lowering, declarationOf: typed.value.declarationOf,
    bodyOf: actual => typed.value.bodies.get(instanceKey(actual)) ?? null,
    bodyOwner: actual => captured.value.checked.bodies.get(actual)?.owner ?? null,
    fieldInitializerOf: () => assert.fail("there is no field initializer in the actual source") };
  const key = instanceKey(caller);
  const provided = typed.value.required.entriesByInstance.get(key).provided;
  const unit = { request: { query: "mirBody", key }, position: { kind: "result" } };
  const lowered = lowerToMir(lowerMirDeps(run, unit), caller, [], provided);
  assert.equal(lowered.kind, "ok", lowered.diagnostics[0]?.message);
  const artifact = lowered.value;

  const callBlock = node => artifact.blocks.find(block => block.terminator.kind === "call" && block.terminator.tir.node === node.id);
  const selectedCall = callBlock(call);
  const other = callBlock(textCall).terminator.arguments[0].operand;
  const actual = selectedCall.terminator.arguments[0].operand;
  assert.notEqual(actual.place, other.place);
  assert.equal(artifact.places[actual.place].storage, artifact.places[other.place].storage);
  const complete = analyzeHostProgram(selected);
  assert.equal(complete.kind, "ok", complete.diagnostics[0]?.message);
  const chapter = complete.value.modules.find(row => row.module === selected.snapshot.entryPoint);
  const row = chapter.bodies.find(value => value.kind === "selected" && value.instance.body === caller.body);
  const statements = row.mir.blocks.flatMap(block => block.statements);
  const [transfer] = statements.filter(statement => statement.tir.node === call.id && statement.kind === "assign" && statement.value.kind === "convert"
    && statement.value.operation.decision.operation.kind === "conversion"
    && statement.value.operation.decision.operation.embedding.kind === "native-sum");
  assert.ok(transfer);
  const { injection } = transfer.value.operation.decision.operation.embedding;
  assert.equal(transfer.value.operand.kind, "constant");
  assert.equal(row.mir.constants[transfer.value.operand.constant].type, injection.from);
  const [effect] = row.mir.blocks.map(block => block.terminator).filter(terminator => terminator.kind === "call" && terminator.tir.node === call.id);
  assert.deepEqual(effect.arguments, [{ kind: "value", passing: "by-value", operand: { kind: "place", place: transfer.place } }]);
  assert.equal(row.mir.places[transfer.place].storage, injection.to);
});

test("an unexecuted overload keeps a qualified wider result obligation rather than publishing a decided call", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { accountFailure, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { forwardedOverloadOf } = await import("../../packages/host/dist/ir-tir/index.js");
  const { instanceKey } = await import("../../packages/host/dist/ir-types/index.js");
  const { tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js");
  const input = await buildNativeInt32Input(fixture, `
    export function choose(input: Native): Native;
    export function choose(input: string): string;
    export function choose(input: Native | string): Native | string { return input; }
    export function pending(): Native { return choose(3); }
    export function run(): Native { return choose(3); }
  `, true, ["run"]);
  const selected = input;
  const checked = captureSourceBarrier(selected);
  assert.equal(checked.kind, "ok", checked.diagnostics[0]?.message);
  const typed = typeSourceBarrier(selected, checked.value, createAccount(selected.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const template = [...typed.value.bodies.values()].find(row => row.owner.endsWith(";pending]"));
  assert.equal(template.bindings.kind, "parametric");
  const invocation = template.root.statements.nodes[0].expression;
  assert.equal(invocation.tsonic.application.kind, "deferred");
  const pending = invocation.tsonic.application.deferred.invocation;
  assert.equal(pending.rule, "overload-result");
  assert.deepEqual(pending.input.context.occurrence, { body: template.body, node: invocation.id });
  const { selection } = pending.input;
  assert.equal(selection.parameters[0].kind, "sum-argument");
  assert.equal(selection.parameters[0].injection.to, selection.completion.completion);
  assert.equal(selection.parameters[0].injection.alternative, invocation.tsonic.application.deferred.result);
  assert.equal(Object.hasOwn(selection, "result"), false);
  const actual = [...typed.value.bodies.values()].find(row => row.body === selection.api.body && row.bindings.kind === "instantiated");
  const authored = checked.value.checked.bodies.get(selection.api.body);
  const placement = fixture.types.readSignature(checked.value.types, actual.signature);
  const advertised = fixture.types.readSignature(checked.value.types, selection.advertised.signature);
  const [provided] = typed.value.required.entriesByInstance.get(instanceKey(actual)).provided;
  const proof = { selection, advertised, implementation: { checked: authored, selected: actual, placement, provided },
    types: fixture.types.viewTypes(checked.value.types), native: selected.snapshot.nativeFacts };
  const verify = (request, account = createAccount(selected.limits.dataflow)) =>
    forwardedOverloadOf(request, tirReadyReadAdmission(account));
  const offered = verify(proof);
  assert.equal(offered.kind, "complete");
  assert.equal(offered.value.result, invocation.tsonic.application.deferred.result);
  assert.equal(offered.value.evidence.formal, authored.params[0].declaration);
  assert.deepEqual(offered.value.evidence.returned, { body: actual.body, node: authored.root.statements.nodes[0].id });
  const caller = [...typed.value.bodies.values()].find(row => row.owner.endsWith(";run]") && row.bindings.kind === "instantiated");
  const bound = caller.root.statements.nodes[0].expression.tsonic.application;
  assert.equal(bound.kind, "decided");
  assert.deepEqual(bound.decision.callee.forwarding, offered.value.evidence);
  assert.equal(bound.decision.callee.decision.result, offered.value.result);
  assert.notEqual(bound.decision.callee.decision.completion.completion, offered.value.result);
  assert.deepEqual(verify({ ...proof, advertised: placement }), { kind: "complete", value: null });
  const account = createAccount({ ...selected.limits.dataflow, maximumWork: 2 });
  const stopped = verify({ get selection() { assert.fail("unadmitted selection"); } }, account);
  assert.equal(stopped.kind, "resource-stop");
  assert.equal(stopped.stop === accountFailure(account), true);

  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const published = analyzeHostProgram(selected);
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
  const chapter = published.value.modules.find(row => row.module === selected.snapshot.entryPoint);
  const { mir } = chapter.bodies.find(row => row.kind === "selected" && row.instance.body === caller.body);
  const call = mir.blocks.map(row => row.terminator).find(term => term.kind === "call" && term.tir.node === caller.root.statements.nodes[0].expression.id);
  const projection = mir.blocks[call.next].statements[1];
  assert.equal(projection.value.operation.decision.operation.kind, "native-sum-projection");
  assert.deepEqual(projection.value.operand, { kind: "place", place: call.destination });
  assert.equal(mir.places[call.destination].storage, call.callee.resolution.forwarding.physical);
  assert.equal(mir.places[projection.place].storage, call.callee.resolution.decision.result);
  const parsedMir = structuredClone(mir);
});

test("foreign overload results project only the actual physical normal return and keep discarded calls", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { viewTypes } = await import("../../packages/host/dist/ir-types/index.js");
  const main = `
    import { choose } from "./choices.js";
    export function run(flag: boolean): boolean {
      try { return choose(flag); } finally { choose(flag); }
    }
  `;
  const choices = `
    export function choose(input: boolean): boolean;
    export function choose(input: string): string;
    export function choose(input: boolean | string): boolean | string { return input; }
  `;
  const provisional = analysisInput(fixture, "sdk-minimal", main, ["run"]);
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": main, "choices.ts": choices },
    externalEntries: provisional.snapshot.contributions.externalEntries,
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const input = { ...provisional, snapshot };
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const row = chapter.bodies.find(value => value.kind === "selected" && value.tir.owner.endsWith(";run]"));
  const calls = row.mir.blocks.filter(block => block.terminator.kind === "call");
  assert.equal(calls.length, 2);
  const used = calls.find(block => block.terminator.destination !== null);
  const discarded = calls.find(block => block.terminator.destination === null);
  assert.ok(used.terminator.callee.resolution.forwarding);
  assert.ok(discarded.terminator.callee.resolution.forwarding);
  assert.notEqual(used.terminator.callee.resolution.activation.body, row.mir.body);
  const projections = row.mir.blocks.flatMap(block => block.statements)
    .filter(statement => statement.kind === "assign" && statement.value.kind === "convert"
      && statement.value.operation.decision.operation.kind === "native-sum-projection");
  assert.equal(projections.length, 1);
  assert.strictEqual(row.mir.blocks[used.terminator.next].statements[1], projections[0]);
  assert.deepEqual(projections[0].value.operand, { kind: "place", place: used.terminator.destination });

  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", checked.diagnostics[0]?.message);
  const typed = typeSourceBarrier(input, checked.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const original = [...typed.value.bodies.values()].find(body => body.body === row.tir.body && body.bindings.kind === "instantiated");
  const { lowerToMir } = await import("../../packages/host/dist/lower-mir/index.js");
  const { lowerMirDeps } = await import("../../packages/host/dist/pipeline/lower-mir-step.js");
  const interner = checked.value.types;
  const run = { interner, table: viewTypes(interner), bodyOf: instance => typed.value.bodies.get(fixture.types.instanceKey(instance)) ?? null, declarationOf: typed.value.declarationOf,
    bodyOwner: body => checked.value.checked.bodies.get(body)?.owner ?? null, selectedNativeFacts: input.snapshot.nativeFacts,
    defs: { completionSelector: insertFixtureType(fixture.types, interner, { kind: "primitive", primitive: "int32" }),
      exceptionStorage: insertFixtureType(fixture.types, interner, { kind: "intrinsic", intrinsic: "unknown" }) },
    lowering: input.limits.lowering };
  const unit = { request: { query: "mirBody", key: [original.body, fixture.types.artifactBindingsData(original.bindings)] }, position: { kind: "result" } };
  const lowered = lowerToMir(lowerMirDeps(run, unit), original, [], [1]);
  assert.equal(lowered.kind, "ok", lowered.diagnostics[0]?.message);
  const production = lowered.value.blocks.find(block => block.terminator.kind === "call" && block.terminator.destination !== null);
  const normal = lowered.value.blocks[production.terminator.next];
  const [, transfer] = normal.statements;
  assert.equal(transfer.kind, "assign");
  assert.deepEqual(transfer.value.operand, { kind: "place", place: production.terminator.destination });
});

test("synchronous forwarding evidence requires the actual selected formal and unchanged returned operand", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { accountFailure, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { instanceKey } = await import("../../packages/host/dist/ir-types/index.js");
  const { synchronousForwardingOf } = await import("../../packages/host/dist/ir-tir/index.js");
  const { tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    export function forward(input: boolean | string): boolean | string { return ((input)); }
    export function peer(input: boolean | string): boolean | string { return ((input)); }
    export function replaced(input: boolean | string): boolean | string { const saved = input; return saved; }
  `, ["forward", "peer", "replaced"]);
  const capture = captureSourceBarrier(input);
  assert.equal(capture.kind, "ok", capture.diagnostics[0]?.message);
  const typed = typeSourceBarrier(input, capture.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const module = capture.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const evidence = name => {
    const declaration = module.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration" && node.name.text === name);
    const checked = module.bodies.find(body => body.owner === declaration.tsonic.definition);
    const selected = [...typed.value.bodies.values()].find(body => body.body === checked.body && body.bindings.kind === "instantiated");
    const placement = fixture.types.readSignature(capture.value.types, selected.signature);
    const [provided] = typed.value.required.entriesByInstance.get(instanceKey({ body: selected.body, bindings: selected.bindings })).provided;
    assert.equal(provided, 1);
    return { checked, selected, placement, provided };
  };
  const forward = evidence("forward");
  const peer = evidence("peer");
  const verify = (offered, account = createAccount(input.limits.dataflow)) => synchronousForwardingOf(offered, tirReadyReadAdmission(account));
  const returned = forward.checked.root.statements.nodes[0];
  assert.deepEqual(verify(forward), { kind: "complete", value: {
    formal: forward.checked.params[0].declaration,
    local: { body: forward.checked.body, local: forward.checked.params[0].local },
    read: { body: forward.checked.body, node: returned.expression.expression.expression.id },
    returned: { body: forward.checked.body, node: returned.id }, physical: forward.placement.result,
  } });
  assert.equal(peer.placement.result, forward.placement.result);
  for (const invalid of [evidence("replaced"), { ...forward, selected: peer.selected }, { ...forward, placement: peer.placement },
    { ...forward, provided: 0 }]) assert.deepEqual(verify(invalid), { kind: "complete", value: null });
  const low = createAccount({ ...input.limits.dataflow, maximumWork: 3 });
  const opaque = { get checked() { assert.fail("the original stop leaves every body input unread"); } };
  const refusal = verify(opaque, low);
  assert.equal(refusal.kind, "resource-stop");
  assert.strictEqual(refusal.stop, accountFailure(low));
  assert.strictEqual(verify(opaque, low).stop, refusal.stop);
});

test("a valid wider return does not discharge a different advertised native result, even when discarded", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const selected = (text, names) => {
    const input = analysisInput(fixture, "sdk-minimal", text, names);
    return input;
  };
  const direct = analyzeHostProgram(selected('export function run(): boolean | string { return "wrong"; }', ["run"]));
  assert.equal(direct.kind, "ok", direct.diagnostics[0]?.message);
  const family = `
    export function choose(input: boolean): boolean;
    export function choose(input: string): string;
    export function choose(input: boolean | string): boolean | string { return "wrong"; }
  `;
  for (const caller of [
    'export function run(flag: boolean): boolean { return choose(flag); }',
    'export function run(flag: boolean): boolean | string { return choose(flag); }',
    'export function run(flag: boolean): void { choose(flag); }',
  ]) {
    const input = selected(family + caller, ["run"]);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "refused");
    assert.equal("value" in result, false);
    assert.deepEqual(result.diagnostics.map(diagnostic => diagnostic.code.name), ["TSONIC_INCOMPATIBLE_NATIVE_OVERLOAD_RESULT"]);
    assert.equal(result.diagnostics[0].site.origin.start, (family + caller).lastIndexOf("choose(flag)"));
    assert.equal(result.diagnostics[0].related[0].site.origin.start, family.indexOf('return "wrong"'));
  }
});

test("an inferred constructor uses the solved native operand of its actual checked binder", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { nativeConstructorArgumentsOf } = await import("../../packages/host/dist/ir-hir/index.js");
  const input = await buildNativeInt32Input(fixture, `
    class Tagged<T> { constructor(readonly value: T) {} }
    function choose(input: Native): Native;
    function choose(input: string): string;
    function choose(input: Native | string): Native | string { return input; }
    export function run(): boolean { new Tagged(choose(3)); return true; }
  `, true, ["run"]);
  const active = { ...input, snapshot: { ...input.snapshot, nativeFacts: { ...input.snapshot.nativeFacts } } };
  const result = analyzeHostProgram(active);
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
  const expression = caller.tir.root.statements.nodes[0].expression;
  const { decision, receiver } = expression.tsonic.classConstruction;
  assert.equal(decision.target.kind, "declared");
  assert.notEqual(decision.target.receiver, decision.selection.instance);
  assert.equal(decision.target.receiver, receiver.storage);
  const table = result.value.index.types;
  const constructor = table.signatures[decision.target.signature];
  assert.deepEqual(table.terms[constructor.parameters[0].type], { kind: "primitive", primitive: "int32" });
  assert.equal(table.terms[receiver.storage].arguments[0], constructor.parameters[0].type);
  assert.equal(decision.target.parameters[0].kind, "argument");

  const capture = captureSourceBarrier(active);
  assert.equal(capture.kind, "ok", capture.diagnostics[0]?.message);
  const checked = capture.value.checked.bodies.get(caller.tir.body);
  const syntax = checked.root.statements.nodes[0].expression;
  const application = syntax.tsonic.application.value;
  const candidate = checked.candidateLists[application.candidates.value].candidates[0];
  const sourceTypes = fixture.types.viewTypes(capture.value.types);
  const int32 = sourceTypes.terms.findIndex(term => term.kind === "primitive" && term.primitive === "int32");
  const operand = application.arguments[0];
  const at = { body: checked.body, node: syntax.id };
  const request = { at, syntax, candidate, terms: sourceTypes.terms,
    original: sourceTypes.signatures[application.selection.originalSignature], applied: sourceTypes.signatures[application.resolvedSignature.value] };
  const stop = {};
  const qualify = (offered, maximumWork, maximumRecords) => {
    let work = 0;
    let records = 0;
    let reads = 0;
    const result = nativeConstructorArgumentsOf({ ...offered, operandType(position, reference) {
      reads += 1;
      assert.equal(position, 0);
      assert.deepEqual(reference, { body: checked.body, node: operand.expression });
      return int32;
    } }, (nextWork, nextRecords) => {
      if (work + nextWork > maximumWork || records + nextRecords > maximumRecords) return stop;
      work += nextWork;
      records += nextRecords;
      return null;
    });
    return { result, work, records, reads };
  };
  const complete = qualify(request, Infinity, Infinity);
  assert.equal(complete.reads, 1);
  assert.deepEqual(complete.result, { kind: "refined", arguments: [int32] });
  for (const [work, records] of [[0, complete.records], [complete.work - 1, complete.records], [complete.work, complete.records - 1]]) {
    const refused = qualify(request, work, records);
    assert.equal(refused.result.kind, "resource-stop");
    assert.strictEqual(refused.result.stop, stop);
    if (work === 0) assert.equal(refused.reads, 0);
  }
  const [contribution] = candidate.contributions;
  for (const crossed of [
    { ...contribution, source: { kind: "body", value: { body: checked.body, node: syntax.id } } },
    { ...contribution, parameter: request.original.parameters[0].declaration },
    { ...contribution, role: "context" },
  ]) {
    const opposite = qualify({ ...request, candidate: { ...candidate, contributions: [crossed] } }, Infinity, Infinity);
    assert.deepEqual(opposite.result, { kind: "checked" });
    assert.equal(opposite.reads, 0);
  }
});

test("native method dispatch keeps the actual receiver and its independently placed result", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = await buildNativeInt32Input(fixture, `
    function choose(value: Native): Native;
    function choose(value: string): string;
    function choose(value: Native | string): Native | string { return value; }
    class Tagged<T> {
      constructor(readonly value: T) {}
      keep<U>(peer: U): U { return peer; }
      read<U>(peer: U): T { return this.value; }
    }
    export function run(peer: boolean): Native {
      new Tagged(choose(3)).keep(peer);
      return new Tagged(choose(4)).read(peer);
    }
  `, true, ["run"]);
  const snapshot = { ...input.snapshot, nativeFacts: { ...input.snapshot.nativeFacts,
    nominalReferenceView: "preserve-reference" } };
  const result = analyzeHostProgram({ ...input, snapshot });
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const chapter = result.value.modules.find(row => row.module === snapshot.entryPoint);
  const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
  const table = result.value.index.types;
  const statements = caller.tir.root.statements.nodes;
  for (const [position, statement] of statements.entries()) {
    const call = statement.expression;
    const application = call.tsonic.application.decision;
    assert.equal(application.kind, "virtual");
    const { callee } = application;
    const { api, completion, implementationBindings } = callee.decision;
    const signature = table.signatures[completion.signature];
    assert.equal(signature.declaration, api.declaration);
    assert.equal(signature.typeParameters.length, 0);
    assert.deepEqual(table.terms[signature.parameters[0].type], { kind: "primitive", primitive: "bool" });
    const construction = call.expression.expression.tsonic.classConstruction;
    assert.equal(callee.carrier, construction.receiver.storage);
    assert.notEqual(callee.carrier, construction.decision.selection.instance);
    assert.equal(implementationBindings.selfBindings.at(-1).type, callee.carrier);
    const native = table.terms[callee.carrier].arguments[0];
    assert.equal(implementationBindings.classBindings[0].type, native);
    assert.deepEqual(table.terms[native], { kind: "primitive", primitive: "int32" });
    assert.equal(signature.result, position === 0 ? signature.parameters[0].type : native);
  }
});

test("a native generic call result retains its own field, normal-edge holder and callee bindings", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { lowerToMir } = await import("../../packages/host/dist/lower-mir/index.js");
  const { lowerMirDeps } = await import("../../packages/host/dist/pipeline/lower-mir-step.js");
  const input = await buildNativeInt32Input(fixture, `
    function choose(value: Native): Native;
    function choose(value: string): string;
    function choose(value: Native | string): Native | string { return value; }
    class Tagged<T> {
      constructor(readonly value: T) {}
      wrap<U>(value: U): Tagged<T> { return new Tagged<T>(this.value); }
    }
    export function run(flag: boolean): Native {
      return new Tagged(choose(3)).wrap(flag).value + new Tagged(choose(4)).wrap(flag).value;
    }
  `, true, ["run"]);
  const selectedNativeFacts = { ...input.snapshot.nativeFacts, nominalReferenceView: "preserve-reference",
    integerOverflow: [{ carrier: "int32", operation: "add", result: "int32", law: "wrap" },
      ...input.snapshot.nativeFacts.integerOverflow.filter(row => row.carrier !== "int32" || row.operation !== "add")] };
  const snapshot = { ...input.snapshot, nativeFacts: selectedNativeFacts };
  const selected = { ...input, snapshot };
  const { result: published, summaries: publishedSummaries } = observeAnalysis(() => analyzeHostProgram(selected));
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
  const chapter = published.value.modules.find(row => row.module === snapshot.entryPoint);
  const ready = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
  const [returned] = ready.tir.root.statements.nodes;
  const fields = [returned.expression.left, returned.expression.right];
  const facts = bodySummaries(publishedSummaries, ready.instance)[0];
  for (const field of fields) {
    const { callee } = field.expression.tsonic.application.decision;
    const { implementationBindings, result } = callee.decision;
    const nativeTypes = published.value.index.types.terms;
    assert.equal(field.tsonic.selection.decision.decision.location.kind, "data");
    assert.deepEqual(nativeTypes[field.tsonic.type], { kind: "primitive", primitive: "int32" });
    assert.equal(nativeTypes[result].arguments[0], field.tsonic.type);
    const producer = facts.arena.producers.find(row => row.kind === "created-call-result" && row.at.node === field.expression.id);
    assert.notEqual(producer, undefined, `call result ${field.expression.id} has its own native value Origin`);
    const bound = facts.arena.boundProducers.find(row => row.producer === producer.id);
    assert.deepEqual(bound.bindings, implementationBindings);
    assert.notDeepEqual(bound.bindings, ready.tir.lexicalBindings);
  }
  const captured = captureSourceBarrier(selected);
  assert.equal(captured.kind, "ok");
  const interner = captured.value.types;
  const typed = typeSourceBarrier(selected, captured.value, createAccount(selected.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const caller = [...typed.value.bodies.values()].find(row => row.owner === ready.tir.owner && row.bindings.kind === "instantiated");
  const provided = typed.value.required.entriesByInstance.get(fixture.types.instanceKey(caller)).provided;
  const run = { interner, table: fixture.types.viewTypes(interner), selectedNativeFacts, declarationOf: typed.value.declarationOf,
    bodyOf: instance => typed.value.bodies.get(fixture.types.instanceKey(instance)) ?? null, bodyOwner: body => captured.value.checked.bodies.get(body)?.owner ?? null,
    lowering: selected.limits.lowering,
    defs: { completionSelector: fixture.types.internType(interner, { kind: "primitive", primitive: "int32" }),
      exceptionStorage: fixture.types.internType(interner, { kind: "intrinsic", intrinsic: "unknown" }) },
    fieldInitializerOf: () => assert.fail("the authored field is initialized by the actual parameter property") };
  const unit = { request: { query: "mirBody", key: caller.body }, position: { kind: "result" } };
  const lowered = lowerToMir(lowerMirDeps(run, unit), caller, [], provided);
  assert.equal(lowered.kind, "ok", lowered.diagnostics[0]?.message);
  const decoded = structuredClone(lowered.value);
  const body = decoded;

  const uses = fields.map(field => body.places.find(place => place.base.kind === "place"
    && place.base.projection.kind === "field" && place.base.tir.node === field.id));
  const [first, second] = uses.map(place => body.places[place.base.place]);
  assert.equal(first.storage, second.storage);
  assert.notEqual(first.id, second.id);

});

test("a native method settles its callback formal before its body and lowers the actual code value", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { lowerToMir } = await import("../../packages/host/dist/lower-mir/index.js");
  const { lowerMirDeps } = await import("../../packages/host/dist/pipeline/lower-mir-step.js");
  const input = await buildNativeInt32Input(fixture, `
    function choose(value: Native): Native;
    function choose(value: string): string;
    function choose(value: Native | string): Native | string { return value; }
    class Tagged<T> {
      constructor(readonly value: T) {}
      map<U>(callback: (value: T) => U): U { return callback(this.value); }
    }
    export function run(): Native {
      new Tagged(choose(3)).map(value => value + 1);
      return new Tagged(choose(4)).map(value => value + 2);
    }
  `, true, ["run"]);
  const originalFacts = input.snapshot.nativeFacts;
  const selectedNativeFacts = { ...originalFacts, nativeCallableCreation: "native-value",
    integerOverflow: [{ carrier: "int32", operation: "add", result: "int32", law: "wrap" },
      ...originalFacts.integerOverflow.filter(row => row.carrier !== "int32" || row.operation !== "add")] };
  const selected = { ...input, snapshot: { ...input.snapshot, nativeFacts: selectedNativeFacts } };
  const captured = captureSourceBarrier(selected);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const interner = captured.value.types;
  const typed = typeSourceBarrier(selected, captured.value, createAccount(selected.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const table = fixture.types.viewTypes(interner);
  const bodies = [...typed.value.bodies.values()];
  const caller = bodies.find(row => row.owner.endsWith(";run]") && row.bindings.kind === "instantiated");
  const statements = caller.root.statements.nodes;
  const creators = [];
  for (const statement of statements) {
    const call = statement.expression;
    const application = call.tsonic.application.decision;
    assert.equal(application.kind, "virtual");
    const closure = call.arguments.nodes[0];
    const { callable } = closure.tsonic;
    assert.equal(closure.kind, "ArrowFunction");
    assert.equal(closure.tsonic.closure.decision.execution.kind, "pure");
    const child = bodies.find(body => body.body === callable.template.body);
    assert.equal(child.bindings.kind, "parametric");
    const reached = typed.value.required.dependencies.filter(row => row.reason === "code" && row.target.kind === "body"
      && row.target.execution.instance.body === child.body);
    assert.equal(reached.length, 1);
    assert.equal(reached[0].target.execution.instance.bindings.kind, "instantiated");
    const original = typed.value.sourceNodeOf({ kind: "body", value: { body: caller.body, node: closure.id } });
    const actual = table.signatures[child.signature];
    assert.notEqual(actual.id, original.tsonic.signatures[0].signature);
    assert.deepEqual(table.terms[actual.parameters[0].type], { kind: "primitive", primitive: "int32" });
    assert.equal(actual.result, actual.parameters[0].type);
    assert.equal(application.callee.decision.bindings.methodBindings[0].type, actual.result);
    const [mapping] = application.callee.decision.parameters;
    assert.equal(mapping.kind, "converted-argument");
    assert.equal(mapping.conversion.kind, "callable");
    assert.equal(mapping.conversion.from, closure.tsonic.convertedType);
    creators.push({ closure, child });
  }
  const required = typed.value.required.entriesByInstance.get(fixture.types.instanceKey(caller)).provided;
  const run = { interner, table, selectedNativeFacts, declarationOf: typed.value.declarationOf, bodyOf: instance => typed.value.bodies.get(fixture.types.instanceKey(instance)) ?? null,
    bodyOwner: body => captured.value.checked.bodies.get(body)?.owner ?? null, lowering: selected.limits.lowering,
    defs: { completionSelector: fixture.types.internType(interner, { kind: "primitive", primitive: "int32" }),
      exceptionStorage: fixture.types.internType(interner, { kind: "intrinsic", intrinsic: "unknown" }) },
    fieldInitializerOf: () => assert.fail("no field initializer is demanded by the actual caller") };
  const unit = { request: { query: "mirBody", key: caller.body }, position: { kind: "result" } };
  const lowered = lowerToMir(lowerMirDeps(run, unit), caller, [], required);
  assert.equal(lowered.kind, "ok", lowered.diagnostics[0]?.message);
  const decoded = structuredClone(lowered.value);
  const body = decoded;

  const created = body.blocks.flatMap(block => block.statements.filter(statement => statement.kind === "assign" && statement.value.kind === "closure"));
  assert.equal(created.length, 2);
  for (const [position, statement] of created.entries()) {
    assert.equal(statement.tir.node, creators[position].closure.id);
    assert.deepEqual(statement.value, { kind: "closure", instance: { body: creators[position].child.body, bindings: { kind: "parametric" } }, captures: [] });
  }

});

test("a native code value keeps its actual creator through argument transport without activation", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { accountFailure, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { InvocationAccount } = await import("../../packages/host/dist/dataflow/account.js");
  const input = await buildNativeInt32Input(fixture, `
    function choose(value: Native): Native;
    function choose(value: string): string;
    function choose(value: Native | string): Native | string { return value; }
    class Tagged<T> {
      constructor(readonly value: T) {}
      bind<U>(callback: (value: T) => U): T { return this.value; }
    }
    function carry(): Native {
      new Tagged(choose(3)).bind(value => value + 1);
      return new Tagged(choose(4)).bind(value => value + 2);
    }
    export function run(): Native { return carry(); }
  `, true, ["run"]);
  const native = input.snapshot.nativeFacts;
  const snapshot = { ...input.snapshot, nativeFacts: { ...native, nativeCallableCreation: "native-value",
    integerOverflow: [{ carrier: "int32", operation: "add", result: "int32", law: "wrap" },
      ...native.integerOverflow.filter(row => row.carrier !== "int32" || row.operation !== "add")] } };
  const selected = { ...input, snapshot };
  const capture = captureSourceBarrier(selected);
  assert.equal(capture.kind, "ok", capture.diagnostics[0]?.message);
  const account = createAccount(selected.limits.dataflow);
  const typed = typeSourceBarrier(selected, capture.value, account);
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const { result: analysis, inventory } = observeAnalysis(() => analyzeTypedSource(selected, typed.value, account));
  assert.equal(analysis.kind, "ok", analysis.diagnostics[0]?.message);
  const { mir } = analysis.value;
  const selectedBody = instance => typed.value.bodies.get(fixture.types.instanceKey(instance));
  const selectedInstance = [...typed.value.bodies.values()].find(row => row.bindings.kind === "instantiated" && row.owner.endsWith(";carry]"));
  const graph = mir.get(fixture.types.instanceKey(selectedInstance));
  const creators = graph.blocks.flatMap(block => block.statements.filter(row => row.kind === "assign" && row.value.kind === "closure"));
  assert.equal(creators.length, 2);
  assert.notEqual(creators[0].value.instance.body, creators[1].value.instance.body);
  const calls = graph.blocks.map(block => block.terminator).filter(term => term.kind === "call" && term.callee.kind === "virtual");
  assert.equal(calls.length, 2);
  for (const [index, formation] of creators.entries()) {
    const call = calls[index];
    assert.deepEqual(formation.value.captures, []);
    assert.equal(formation.value.instance.bindings.kind, "parametric");
    const [edge] = inventory.dependencies.filter(row => row.reason === "dispatch" && row.at.body === call.tir.body && row.at.node === call.tir.node);
    assert.equal(selectedBody(edge.target.execution.instance).owner.endsWith("/bind]"), true);
    const [argument] = call.arguments;
    assert.equal(argument.kind, "value");
    assert.equal(argument.operand.kind, "place");
    let place = argument.operand.place;
    const seen = new Set();
    while (place !== formation.place) {
      assert.equal(seen.has(place), false);
      seen.add(place);
      const saves = graph.blocks.flatMap(block => block.statements).filter(row => row.kind === "assign" && row.place === place);
      assert.equal(saves.length, 1);
      assert.equal(saves[0].value.kind === "use" || saves[0].value.kind === "convert", true);
      assert.equal(saves[0].value.operand.kind, "place");
      place = saves[0].value.operand.place;
    }
    assert.equal(typed.value.required.operations.some(row => row.kind === "body" && row.execution.instance.body === formation.value.instance.body), false);
  }
  assert.equal(analyzeHostProgram(selected).kind, "ok");
});

test("a checked union keeps its exact type through an unchanged template return", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    export function forward(value: boolean | string): boolean | string { return value; }
    export function run(): boolean { return true; }
  `, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const { value: source } = captured;
  const module = source.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [authored] = module.tree.statements.nodes;
  const typed = typeSourceBarrier(input, source, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const instances = [...typed.value.bodies.values()].filter(body => body.body === authored.tsonic.body);
  assert.equal(instances.length, 1);
  const [forward] = instances;
  assert.equal(forward.bindings.kind, "parametric");
  const signature = fixture.types.readSignature(source.types, forward.signature);
  assert.equal(fixture.types.readType(source.types, signature.result).kind, "union");
  assert.equal(signature.parameters[0].type, signature.result);
  const [returned] = forward.root.statements.nodes;
  assert.equal(returned.kind, "ReturnStatement");
  assert.equal(returned.expression.id, authored.body.statements.nodes[0].expression.id);
  assert.equal(returned.expression.tsonic.conversion.kind, "identity");
  assert.equal(returned.expression.tsonic.type, signature.result);
});

test("a checked closure and an independent body retain their original checker errors", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  for (const expression of ["flag => !missing", "function(flag: boolean): boolean { return !missing; }"]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      function accept(callback: (value: boolean) => boolean): boolean { return true; }
      export function create(): boolean { return accept(${expression}); }
      export function separate(): boolean { return !other; }
    `, ["create", "separate"]);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const originals = module.checkerDiagnostics.filter(row => row.code.number === 2304);
    assert.equal(originals.length, 2);
    const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "refused");
    assert.equal("value" in typed, false);
    assert.equal(typed.diagnostics.length, originals.length);
    for (const original of originals) assert.equal(typed.diagnostics.filter(row => row === original).length, 1);
  }
});

test("a cut executable declaration leaves its same-body sibling roles eligible", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const elaborate = wiring.elaborate.elaborate;
  try {
    for (const [returned, unavailable] of [["allowed", false], ["missing", true]]) {
      const input = analysisInput(fixture, "sdk-minimal", `export function live(flag: boolean): boolean {
  declare const denied = true;
  const allowed = !flag;
  return ${returned};
}`);
      const capture = captureSourceBarrier(input);
      assert.equal(capture.kind, "ok");
      const ready = capture.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
      const [callable] = ready.tree.statements.nodes;
      const [denied, allowed] = callable.body.statements.nodes;
      const deniedValue = denied.declarationList.declarations.nodes[0].initializer;
      const allowedValue = allowed.declarationList.declarations.nodes[0].initializer;
      const actual = allowedValue.tsonic;
      let visits = 0;
      Object.defineProperty(deniedValue, "tsonic", { get() { assert.fail("a cut initializer has no operand demand"); } });
      Object.defineProperty(allowedValue, "tsonic", { get() { visits += 1; return actual; } });
      let attempted = null;
      wiring.elaborate.elaborate = (deps, inputs) => {
        const result = elaborate(deps, inputs);
        if (inputs.body.body === callable.tsonic.body) attempted = result;
        return result;
      };
      const typed = typeSourceBarrier(input, capture.value, createAccount(input.limits.dataflow));
      assert.equal(typed.kind, "refused");
      assert.equal("value" in typed, false);
      assert.ok(visits > 0, "the same checked executable's independently ready unary is visited");
      const forms = typed.diagnostics.find(row => row.source === "validate");
      assert.equal(forms.code.rendered, "TSONIC_SOURCE_FORM_UNSUPPORTED");
      const remaining = typed.diagnostics.filter(row => row !== forms);
      if (unavailable) {
        const original = ready.checkerDiagnostics.find(row => row.code.number === 2304);
        assert.ok(original);
        assert.equal(remaining.length, 1);
        assert.strictEqual(remaining[0], original);
      } else {
        assert.deepEqual(remaining, []);
        assert.equal(attempted?.kind, "no-result");
        assert.equal(attempted.causes.some(cause => cause.kind === "form" && cause.cut.diagnostics[0] === forms), true);
      }
    }
  } finally {
    wiring.elaborate.elaborate = elaborate;
  }
});

test("a completed Forms report cannot cut a copied or foreign checked occurrence", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = analysisInput(fixture, "sdk-minimal", "export declare function hidden(): boolean { return true; }");
  const capture = captureSourceBarrier(input);
  assert.equal(capture.kind, "ok");
  const check = wiring.validate.formDiagnostics;
  const groups = wiring.infer.groupsOf;
  try {
    wiring.infer.groupsOf = () => assert.fail("no typing after a crossed Forms position");
    wiring.validate.formDiagnostics = (deps, site, unit) => {
      const result = check(deps, site, unit);
      const cut = result.value;
      assert.equal(cut.node.kind, "FunctionDeclaration");
      assert.equal(site.cut === cut.node, true, "the detector's actual original cut");
      return { ...result, value: { ...cut, node: { ...cut.node } } };
    };
    assert.throws(() => typeSourceBarrier(input, capture.value, createAccount(input.limits.dataflow)),
      error => error.cause?.owner === "pipeline" && error.message === "A Forms cut requires its actual checked syntax in the qualified module.");
  } finally {
    wiring.validate.formDiagnostics = check;
    wiring.infer.groupsOf = groups;
  }
});

test("actual import syntax retains qualified B1 occurrences without inventing a default clause binding", async () => {
  const { modules } = fixture.checkedModulesOf({
    "main.ts": "import defaultValue, { value as renamed, 'value' as quoted } from './leaf.js'; import * as space from './leaf.js'; import './leaf.js';",
    "leaf.ts": "export function value(input: boolean): boolean { return input; } export { value as default };",
  });
  const main = modules.find(module => module.module === fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts"));
  const { elaborateImport } = await import("../../packages/host/dist/elaborate/imports.js");
  for (const statement of main.tree.statements.nodes) {
    const typed = elaborateImport(statement);
    assert.equal(typed.id, statement.id);
    assert.equal(typed.moduleSpecifier.tsonic.target, statement.tsonic.target.value);
    assert.equal(typed.tsonic.target, statement.tsonic.target.value);
    assert.throws(() => elaborateImport({ ...statement, tsonic: { ...statement.tsonic,
      target: { kind: "unavailable", reason: "not-provided", causes: [] } } }), /actual checked module target/);
    const clause = statement.importClause;
    if (clause === null) assert.equal(typed.importClause, null);
    else if (clause.name === null) assert.equal(typed.importClause.tsonic, null);
    else {
      assert.deepEqual(typed.importClause.tsonic.binding, clause.tsonic.bindings[0]);
      const cloned = structuredClone(statement);
      assert.equal(elaborateImport(cloned).importClause.name.text, clause.name.text,
        "equal qualified occurrences are not required to share an allocated reference object");
      assert.throws(() => elaborateImport({ ...statement, importClause: { ...clause,
        tsonic: { ...clause.tsonic, bindings: [] } } }), /checked binding occurrence/);
      assert.throws(() => elaborateImport({ ...statement, importClause: { ...clause, name: { ...clause.name,
        tsonic: { ...clause.name.tsonic, binding: { ...clause.tsonic.bindings[0],
          value: { ...clause.tsonic.bindings[0].value, node: clause.id + 1 } } } } } }), /checked binding occurrence/);
    }
    const named = clause?.namedBindings;
    if (named?.kind === "NamedImports") {
      const selected = typed.importClause.namedBindings.elements.nodes;
      assert.deepEqual(selected.map(node => node.tsonic.binding), named.elements.nodes.map(node => node.tsonic.bindings[0]));
      const first = named.elements.nodes[0];
      assert.throws(() => elaborateImport({ ...statement, importClause: { ...clause, namedBindings: { ...named,
        elements: { ...named.elements, nodes: [{ ...first, tsonic: { ...first.tsonic, bindings: [] } }] } } } }), /one actual checked binding occurrence/);
      for (const selected of named.elements.nodes) {
        const property = selected.propertyName;
        if (property === null) continue;
        const bad = { ...selected, propertyName: { ...property, tsonic: { ...property.tsonic,
          binding: { ...selected.tsonic.bindings[0], value: { ...selected.tsonic.bindings[0].value, node: selected.id + 1 } } } } };
        assert.throws(() => elaborateImport({ ...statement, importClause: { ...clause,
          namedBindings: { ...named, elements: { ...named.elements, nodes: [bad] } } } }), /checked binding occurrence/);
      }
    } else if (named?.kind === "NamespaceImport") {
      assert.deepEqual(typed.importClause.namedBindings.tsonic.binding, named.tsonic.bindings[0]);
      assert.throws(() => elaborateImport({ ...statement, importClause: { ...clause,
        namedBindings: { ...named, tsonic: { ...named.tsonic, bindings: [] } } } }), /one actual checked binding occurrence/);
      assert.throws(() => elaborateImport({ ...statement, importClause: { ...clause, namedBindings: { ...named,
        name: { ...named.name, tsonic: { ...named.name.tsonic,
          binding: { kind: "body", value: { body: main.bodies[0].body, node: named.id } } } } } } }), /checked binding occurrence/);
    }
  }
});

test("actual named, quoted, local and namespace exports retain checked B1 names without runtime values", async () => {
  const { modules } = fixture.checkedModulesOf({
    "main.ts": "import { value } from './leaf.js'; export { value }; export { value as renamed, 'value' as 'quoted' } from './leaf.js'; export * as space from './leaf.js'; export * from './leaf.js';",
    "leaf.ts": "export function value(input: boolean): boolean { return input; }",
  });
  const main = modules.find(module => module.module === fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts"));
  const { elaborateExport } = await import("../../packages/host/dist/elaborate/imports.js");
  const statements = main.tree.statements.nodes.filter(node => node.kind === "ExportDeclaration");
  assert.equal(statements.length, 4);
  for (const statement of statements) {
    const typed = elaborateExport(statement);
    assert.equal(typed.id, statement.id);
    assert.equal(typed.tsonic.target, statement.tsonic.target.value);
    assert.equal(typed.moduleSpecifier === null, statement.moduleSpecifier === null);
    assert.throws(() => elaborateExport({ ...statement, tsonic: { ...statement.tsonic,
      target: { kind: "unavailable", reason: "not-provided", causes: [] } } }), /actual checked module target/u);
    if (statement.moduleSpecifier !== null)
      assert.throws(() => elaborateExport({ ...statement, tsonic: { ...statement.tsonic,
        target: { kind: "available", value: null } } }), /present exactly/u);
    const clause = statement.exportClause;
    if (clause === null) assert.equal(typed.exportClause, null);
    else if (clause.kind === "NamespaceExport") {
      assert.deepEqual(typed.exportClause.tsonic, { definition: clause.tsonic.definition, binding: clause.tsonic.binding });
      assert.equal(typed.exportClause.name.tsonic.role, "declaration-name");
      assert.throws(() => elaborateExport({ ...statement, exportClause: { ...clause, name: { ...clause.name,
        tsonic: { ...clause.name.tsonic, declaration: { kind: "definition", definition: main.tree.tsonic.definition } } } } }),
      /genuine checked same-node declaration/u);
    } else {
      for (const [index, original] of clause.elements.nodes.entries()) {
        const selected = typed.exportClause.elements.nodes[index];
        assert.equal(selected.tsonic.binding, original.tsonic.binding);
        assert.equal(selected.name.tsonic.binding, original.tsonic.binding);
        for (const field of ["name", "propertyName"]) {
          const name = original[field];
          if (name === null) continue;
          assert.equal(selected[field].id, name.id);
          const foreign = { ...original.tsonic.binding,
            value: { ...original.tsonic.binding.value, node: original.id + 1 } };
          const changed = { ...original, [field]: { ...name, tsonic: { ...name.tsonic, binding: foreign } } };
          assert.throws(() => elaborateExport({ ...statement, exportClause: { ...clause,
            elements: { ...clause.elements, nodes: [changed] } } }), /checked binding occurrence/u);
        }
      }
    }
  }
});

test("real bodyless call, method, construct and index formals retain definitions without execution locals", async () => {
  const program = ready('export function value(argument: boolean): boolean { return argument; } interface Callable { (value: number): number; method(value: boolean): boolean; new(value: string): Callable; [key: number]: number; [""]: number; [tag]: string; } declare const tag: symbol;');
  const { types } = fixture;
  const records = new Map();
  for (const group of program.inputs.groups) {
    const answer = program.database.run(program.queries.solutionOf, group.id);
    assert.equal(answer.kind, "completed");
    for (const set of answer.value.constraints.constraints) records.set(set.body, { constraints: set, solution: answer.value.solution });
  }
  const bodies = new Map();
  const deps = { cuts: program.domain.sources.cuts, objectLiteralOfMethod: program.domain.sources.objectLiteralOfMethod, bodyOf: identity => program.domain.sources.bodies.get(identity) ?? null, types: program.interner, typeWork: program.base.declarations.typeWork, rules: program.inputs.inference.rules, nodeOf: program.domain.nodeOf, bindingOf: program.inputs.inference.bindingOf,
    nominalOf: program.scopes.nominalOf, classDescriptionOf: program.classDescriptionOf, nativeMethodHoldingOf: null, bindingScopeOf: program.inputs.inference.bindingScopeOf,
    typeOf: type => types.readType(program.interner, type), signatureOf: signature => types.readSignature(program.interner, signature),
    staticStorageOf: () => null,
    memberSelectionOf: () => assert.fail("This fixture has no selected accessor."),
    enumValueTypeOf: () => assert.fail("This fixture has no enum value occurrence."),
    checkerDiagnosticsOf: () => program.checked.checkerDiagnostics };
  const orderedBodies = [...program.checked.bodies.filter(body => body.root.kind !== "SourceFile"),
    ...program.checked.bodies.filter(body => body.root.kind === "SourceFile")];
  for (const source of orderedBodies) {
    const record = records.get(source.body);
    const answer = wiring.elaborate.elaborate(deps, { instance: { body: source.body, bindings: { kind: "parametric" } },
      scope: program.descriptions.get(source.owner).generics, body: source, layoutAlias: null, typing: readyTyping(record.constraints, record.solution),
      nestedBodies: source.nestedBodies.map(body => bodies.get(body)), initializers: [] });
    assert.equal(answer.kind, "ok");
    bodies.set(source.body, answer.value);
  }
  const module = [...bodies.values()].find(body => body.root.kind === "SourceFile");
  const { kind: role, node: declaration } = module.root.statements.nodes[1];
  assert.equal(role, "ready-statement");
  assert.equal(declaration.kind, "InterfaceDeclaration");
  assert.deepEqual(declaration.members.nodes.slice(0, 4).map(member => member.parameters.nodes[0].tsonic.local), [null, null, null, null]);
  assert.deepEqual(declaration.members.nodes.slice(0, 4).map(member => member.parameters.nodes[0].tsonic.passing), ["by-value", "by-value", "by-value", null]);
  const empty = declaration.members.nodes[4].name;
  const unresolved = declaration.members.nodes[5].name;
  assert.equal(empty.tsonic.kind, "declaration");
  assert.deepEqual(empty.tsonic.key, { kind: "available", value: { kind: "text", value: "" } });
  assert.equal(unresolved.tsonic.key.kind, "unavailable");
  assert.equal(empty.expression.tsonic.role, "declaration-name-expression");
  assert.equal(unresolved.expression.tsonic.role, "declaration-name-expression");
  assert.equal("type" in unresolved.expression.tsonic, false);
  assert.deepEqual(module.root.statements.nodes[1].node.members.nodes[5].name.tsonic, unresolved.tsonic);
  const executing = [...bodies.values()].find(body => body.root.kind === "Block");
  assert.notEqual(executing.root.statements.nodes[0].expression.tsonic.role, "declaration-name-expression");
});

for (const annotation of ["boolean", null]) test(`real ${annotation ?? "inferred"} local retains its qualified declaration and separate initializer`, () => {
  const program = ready(`export function local(): boolean { const value${annotation === null ? "" : `: ${annotation}`} = true; return value; }`);
  const { types } = fixture;
  const records = new Map();
  for (const group of program.inputs.groups) {
    const answer = program.database.run(program.queries.solutionOf, group.id);
    assert.equal(answer.kind, "completed");
    assert.equal(answer.diagnostics.length, 0);
    for (const set of answer.value.constraints.constraints) records.set(set.body, { constraints: set, solution: answer.value.solution });
  }
  const deps = { cuts: program.domain.sources.cuts, objectLiteralOfMethod: program.domain.sources.objectLiteralOfMethod, bodyOf: identity => program.domain.sources.bodies.get(identity) ?? null, types: program.interner, typeWork: program.base.declarations.typeWork, rules: program.inputs.inference.rules, nodeOf: program.domain.nodeOf, bindingOf: program.inputs.inference.bindingOf,
    nominalOf: program.scopes.nominalOf, classDescriptionOf: program.classDescriptionOf, nativeMethodHoldingOf: null, bindingScopeOf: program.inputs.inference.bindingScopeOf,
    typeOf: type => types.readType(program.interner, type), signatureOf: signature => types.readSignature(program.interner, signature),
    staticStorageOf: () => null,
    memberSelectionOf: () => assert.fail("This fixture has no selected accessor."),
    enumValueTypeOf: () => assert.fail("This fixture has no enum value occurrence."),
    checkerDiagnosticsOf: () => program.checked.checkerDiagnostics };
  const inputOf = (body, nestedBodies) => ({ instance: { body: body.body, bindings: { kind: "parametric" } },
    scope: program.descriptions.get(body.owner).generics, body, layoutAlias: null,
    typing: readyTyping(records.get(body.body).constraints, records.get(body.body).solution), nestedBodies, initializers: [] });
  const initializer = program.checked.bodies.find(body => body.root.kind === "TrueKeyword");
  const initialized = wiring.elaborate.elaborate(deps, inputOf(initializer, []));
  assert.equal(initialized.kind, "ok");
  const source = program.checked.bodies.find(body => body.root.kind === "Block");
  const input = inputOf(source, [initialized.value]);
  const result = wiring.elaborate.elaborate(deps, input);
  assert.equal(result.kind, "ok");
  const declaration = result.value.root.statements.nodes[0].declarationList.declarations.nodes[0];
  const local = result.value.locals[0];
  assert.equal(declaration.initializer === initialized.value.root, true, "the actual child syntax has one semantic owner");
  assert.equal(declaration.tsonic.initializer, initializer.body);
  assert.deepEqual(declaration.tsonic.declaration, { kind: "local", local: { body: source.body, local: local.id } });
  assert.equal(local.storage, initialized.value.completion);
  assert.equal(local.declaration.kind, "item");
  assert.equal(local.declaration.value.owner, initializer.owner);
  assert.equal(local.declaration.value.node, declaration.id);
  assert.throws(() => wiring.elaborate.elaborate(deps, { ...input, nestedBodies: [] }), /actual direct body inventory/u);
  assert.throws(() => wiring.elaborate.elaborate(deps, { ...input, nestedBodies: [initialized.value, initialized.value] }), /unique completed body/u);
  assert.throws(() => wiring.elaborate.elaborate(deps, { ...input, nestedBodies: [{ ...initialized.value,
    bindings: { kind: "instantiated", bindings: { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] } } }] }), /same actual bindings/u);
  assert.throws(() => wiring.elaborate.elaborate(deps, { ...input, nestedBodies: [{ ...initialized.value, owner: source.owner }] }), /actual declaration, expression and execution result/u);
  assert.throws(() => wiring.elaborate.elaborate(deps, { ...input, nestedBodies: [{ ...initialized.value,
    root: { ...initialized.value.root, parent: null } }] }), /actual declaration, expression and execution result/u);
  const checkedLocal = source.locals[0];
  const original = checkedLocal.declaration;
  checkedLocal.declaration = { kind: "body", value: { body: source.body, node: declaration.id } };
  assert.throws(() => wiring.elaborate.elaborate(deps, input), /actual checked declaration of a non-parameter local/u);
  checkedLocal.declaration = original;
  assert.equal(wiring.elaborate.elaborate(deps, input).kind, "ok");
});

function ready(source, scope = "post-forms owner") {
  const captured = fixture.checkedModuleOf(source);
  const domain = checkedDomain(captured.checked, fixture.hir);
  const scopes = fixture.hir.deriveDeclarationScopes(captured.checked, domain.nodes);
  return readyChecked(captured, domain, scopes, scope);
}

function readyChecked({ checked, interner, typeWork, snapshot, owner, classDescriptionOf }, domain, scopes, scope = "post-forms owner") {
  const modules = owner?.modules ?? [{ module: checked, nodes: domain.nodes }];
  const items = new Map();
  for (const { module, nodes } of modules) {
    for (const item of module.items) items.set(item.definition, nodes[item.node]);
    items.set(module.tree.tsonic.definition, module.tree);
  }
  const formSites = scope === "source"
    ? wiring.validate.indexFormDiagnostics({ role: "source", scopeOf: domain.sources.formScopeOf }, checked) : [];
  const sources = checkedInputs.checkedSourceViews(modules, undefined, new Map([[checked.module, formSites]]));
  const descriptions = owner?.descriptions ?? new Map(wiring.decls.describeDefinitions({ module: checked, nodes: domain.nodes }, scopes, []).definitions
    .map(description => [description.definition, description]));
  const bindingScopeOf = definition => descriptions.get(definition)?.generics ?? assert.fail("actual checked scope required");
  const declarations = { modules, types: interner, typeWork, typeExpansion: EXPANSION, bindingScopeOf };
  const rulesDeps = { types: interner,
    selectedNativeFacts: snapshot.nativeFacts, typeExpansion: EXPANSION };
  const inference = inferStep.inferDepsOf({ typeWork, declarations, declarationSourceOf: sources.declarationSourceOf,
    structuralCuts: sources.structuralCuts, cuts: sources.cuts, checkedNodeOf: sources.nodeOf, checkedParentOf: sources.parentOf, rules: rulesDeps,
    nativeNominalHoldingOf: () => null, isNativeProperty: null,
    callableFamilyOf: domain.callableFamilyOf,
    bindingScopeOf,
    hirBody: body => domain.bodyOf.get(body) ?? assert.fail("actual checked body"),
    checkerDiagnosticsOf: module => module === checked.module ? checked.checkerDiagnostics : assert.fail("actual diagnostic module"),
    itemOf: definition => items.get(definition) ?? assert.fail("actual checked declaration"), bindings: [checked.bindings], ...fixture.hir.createModuleBindingViews([checked.bindings]), limits: LIMITS, graph: GRAPH });
  const grouped = wiring.infer.groupsOf(inference, checked.bodies.filter(body => !sources.structuralCuts.body(body.body)).map(body => body.body));
  assert.equal(grouped.kind, "ok");
  const types = fixture.types.viewTypes(interner);
  const declarationOf = definition => {
    const node = items.get(definition);
    const description = descriptions.get(definition);
    return node === undefined || description === undefined ? null : { scope: description.generics,
      family: domain.callableFamilyOf(definition),
      parameterCount: "parameters" in node && "nodes" in node.parameters ? node.parameters.nodes.length : null,
      endpoints: "signatures" in node.tsonic ? node.tsonic.signatures : [] };
  };
  const placementViews = { types, declarationOf };
  const base = { declarations, instantiation: { maximumWork: 65536, maximumCreatedRecords: 65536 } };
  const forms = registration.formDiagnosticsQuery(base, site => formSites.includes(site));
  const inputs = { inference, groups: grouped.value, sources, forms, projectForms: new Map(), groupForms: function* (group) {
    for (const body of group.bodies) for (const site of formSites) {
      const authored = domain.bodyOf.get(body);
      if (site.scope.kind === "execution" ? site.scope.body === body : site.scope.kind === "module-header" && authored.root === checked.tree)
        yield { kind: "forms-prerequisite", site, source: { kind: "body", value: { body, node: authored.root.id } } };
    }
  }, bindingScopeOf: scopes.bindingScopeOf, placementViews };
  const { queries } = registration.createSourceSemanticQueries(base, inputs);
  const noCycleInThisCase = () => assert.fail("these ready-group/declared-signature cases must not close an active key");
  const database = observeQueryCalls(query.createDatabase(base, { maximumRecords: 65536 }, noCycleInThisCase));
  const node = checked.tree.statements.nodes.find(row => row.tsonic?.signatures?.some(endpoint => endpoint.role === "api-body"));
  const endpoint = node.tsonic.signatures.find(endpoint => endpoint.role === "api-body");
  assert.equal(endpoint !== undefined, true);
  const signature = { definition: endpoint.declaration, endpoint: endpoint.role, ordinal: 0, bindings: { kind: "parametric" } };
  return { checked, interner, snapshot, domain, scopes, descriptions, base, inputs, queries, database, signature, declarationOf, rulesDeps,
    classDescriptionOf: owner === undefined ? classDescriptionOf : owner.classDescriptionOf };
}

test("a rejected conditional initializer retains its checker diagnostic without rejecting an independent initializer", () => {
  const program = ready(`type Greeting = "Hello" | "World";
    export function run(flag:boolean):boolean {
      const invalid:Greeting = flag ? "Hello" : "wrong";
      const healthy:boolean = flag;
      return healthy;
    }`);
  const [diagnostic] = program.checked.checkerDiagnostics;
  assert.equal(diagnostic.code.number, 2322);
  const [invalid, healthy] = program.checked.tree.statements.nodes[1].body.statements.nodes
    .slice(0, 2).map(row => row.declarationList.declarations.nodes[0]);
  const solve = declaration => {
    const group = program.inputs.groups.find(row => row.bodies.includes(declaration.tsonic.initializer));
    return program.database.run(program.queries.solutionOf, group.id);
  };
  assert.equal(invalid.tsonic.declaredType.kind, "available");
  assert.equal(invalid.initializer.tsonic.views.read.kind, "available");
  const refused = solve(invalid);
  assert.equal(refused.kind, "refused");
  assert.equal(refused.diagnostics.length, 1);
  assert.equal(refused.diagnostics[0] === diagnostic, true);
  assert.equal(solve(healthy).kind, "completed");
});

test("WT-1 actual add declaration computes once when total requests it cold or warm", async tester => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const source = `
    export const answer = 42;
    export function add(left: Native, right: Native): Native { return left + right; }
    export function total(): Native { return add(20, 22); }
    export function count(limit: Native): Native {
      let current: Native = 0;
      while (current < limit) current = current + 1;
      return current;
    }
  `;
  const original = await buildNativeInt32Input(fixture, source, true);
  const previous = original.snapshot.nativeFacts;
  const input = { ...original, snapshot: { ...original.snapshot, nativeFacts: { ...previous, integerOverflow: [
    { carrier: "int32", operation: "add", result: "int32", law: "wrap" },
    ...previous.integerOverflow.filter(row => row.carrier !== "int32" || row.operation !== "add"),
  ] } } };
  const build = () => {
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
    const { module } = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint);
    const domain = checkedDomain(module, fixture.hir);
    const scopes = fixture.hir.deriveDeclarationScopes(module, domain.nodes);
    return readyChecked({ checked: module, interner: captured.value.types, typeWork: captured.value.typeWork, snapshot: input.snapshot,
      owner: captured.value }, domain, scopes);
  };
  const cold = build();
  const add = program => program.checked.tree.statements.nodes.find(row => row.kind === "FunctionDeclaration" && row.name.text === "add");
  const totalGroup = program => {
    const total = program.checked.tree.statements.nodes.find(row => row.kind === "FunctionDeclaration" && row.name.text === "total");
    return program.inputs.groups.find(group => group.bodies.includes(total.tsonic.body));
  };
  const declaration = add(cold).tsonic.definition;
  const requests = [];
  const producer = wiring.decls.declaredSignatureOf;
  tester.mock.method(wiring.decls, "declaredSignatureOf", (deps, request, cuts) => {
    if (request.definition === declaration) requests.push(request);
    return producer(deps, request, cuts);
  });
  const dependencies = program => program.database.requests.filter(row => row.query === "declaredSignatureOf" && row.key.definition === declaration);
  const resultOf = program => {
    const result = program.database.run(program.queries.solutionOf, totalGroup(program).id);
    assert.equal(result.kind, "completed", result.diagnostics[0]?.message);
    assert.deepEqual(result.diagnostics, []);
    return result.value.solution;
  };
  const coldSolution = resultOf(cold);
  assert.equal(requests.length, 1);
  const [request] = requests;
  assert.deepEqual(dependencies(cold).map(row => row.key), [request]);
  const warm = build();
  assert.equal(add(warm).tsonic.definition, request.definition);
  assert.equal(warm.database.run(warm.queries.declaredSignatureOf, request).kind, "completed");
  const warmSolution = resultOf(warm);
  assert.deepEqual(dependencies(warm).map(row => row.key), [request]);
  assert.equal(requests.length, 2);
  assert.equal(resultOf(warm) === warmSolution, true);
  assert.equal(requests.length, 2);
  for (const [instance, artifact] of [[cold, coldSolution], [warm, warmSolution]]) {
    const [call] = artifact.constraints.filter(row => row.decision.kind === "call");
    assert.equal(call.decision.application.api.declaration, declaration);
    const signature = fixture.types.readSignature(instance.interner, call.decision.application.api.signature);
    assert.deepEqual(fixture.types.readType(instance.interner, signature.result), { kind: "primitive", primitive: "int32" });
  }
});

test("closure constraints retain the distinct creator, capture declaration and concise return", () => {
  for (const annotation of [": boolean", ""]) {
    const program = ready(`export function create(flag: boolean): () => boolean { return ()${annotation} => !flag; }`);
    const [owner] = program.checked.tree.statements.nodes;
    const closure = owner.body.statements.nodes[0].expression;
    assert.equal(closure.kind, "ArrowFunction");
    const creator = program.domain.bodyOf.get(owner.tsonic.body);
    const created = program.domain.bodyOf.get(closure.tsonic.body);
    const group = program.inputs.groups.find(row => row.bodies.includes(creator.body));
    assert.equal(group.bodies.includes(created.body), true);
    assert.notEqual(created.root.id, closure.id);
    assert.strictEqual(created.root, closure.body);
    const deps = program.inputs.inference;
    const initial = wiring.infer.constraintsOf(deps, group);
    assert.equal(initial.kind, "paused");
    const responses = initial.requests.map(row => {
      assert.equal(row.kind, "declaredSignatureOf");
      const response = program.database.run(program.queries.declaredSignatureOf, row.request);
      assert.equal(response.kind, "completed");
      return { kind: row.kind, value: response.value };
    });
    const step = wiring.infer.resumeConstraintsOf(deps, initial.paused, responses);
    assert.equal(step.kind, "done");
    assert.equal(step.value.kind, "ok", step.value.diagnostics[0]?.message);
    const sets = step.value.value.constraints;
    const creatorSet = sets.find(row => row.body === creator.body);
    const executionSet = sets.find(row => row.body === created.body);
    const [creation] = creatorSet.constraints.filter(row => row.kind === "closure");
    assert.deepEqual(creation.occurrence, { body: creator.body, node: closure.id });
    assert.equal(creation.created, created.body);
    assert.equal(creation.callable, closure.tsonic.views.read.value);
    assert.notEqual(creation.result, creation.callable);
    const physical = fixture.types.readType(program.interner, creation.result);
    assert.deepEqual(physical, { kind: "open", group: group.id, variable: creatorSet.variables.find(row => row.occurrence.node === closure.id).id });
    const creatorReturn = creatorSet.constraints.find(row => row.kind === "flow" && row.role === "return");
    assert.equal(creatorReturn.from, creation.result);
    const [capture] = creation.captures;
    assert.equal(creation.captures.length, 1);
    assert.deepEqual(capture.local, { body: creator.body, local: creator.params[0].local });
    assert.deepEqual(capture.incoming, { kind: "parameter", passing: "by-value" });
    assert.equal(capture.reassignable, creator.locals[capture.local.local].mutable);
    assert.equal(capture.type, owner.parameters.nodes[0].type.tsonic.type.value);
    const [operand] = executionSet.constraints.filter(row => row.kind === "op");
    const [transfer] = executionSet.constraints.filter(row => row.kind === "flow" && row.role === "return");
    assert.deepEqual(transfer.occurrence, { body: created.body, node: closure.body.id });
    assert.equal(transfer.from, operand.result);
    assert.equal(creation.completion, transfer.to);
    assert.equal(executionSet.constraints.some(row => row.kind === "closure"), false);
    assert.equal(creatorSet.constraints.some(row => row.kind === "op"), false);
    assert.equal(fixture.types.readType(program.interner, transfer.to).kind, annotation ? "primitive" : "open");
  }
});

test("a contextually typed closure reads its own formal without requesting its pending return", () => {
  const program = ready(`
    function accept(callback: (value: boolean) => boolean): boolean { return true; }
    export function create(): boolean { return accept(value => !value); }
  `);
  const [, creator] = program.checked.tree.statements.nodes;
  const [closure] = creator.body.statements.nodes[0].expression.arguments.nodes;
  const execution = program.domain.bodyOf.get(closure.tsonic.body);
  const [parameter] = closure.parameters.nodes;
  const group = program.inputs.groups.find(row => row.bodies.includes(creator.tsonic.body));
  assert.equal(group.bodies.includes(execution.body), true);
  assert.equal(parameter.type, null);
  assert.equal(closure.type, null);
  const deps = program.inputs.inference;
  const step = wiring.infer.constraintsOf(deps, group);
  assert.equal(step.kind, "paused");
  assert.equal(step.requests.some(row => row.kind === "declaredSignatureOf" && row.request.definition === execution.owner), false);
  const responses = step.requests.map(row => {
    assert.equal(row.kind, "declaredSignatureOf");
    const result = program.database.run(program.queries.declaredSignatureOf, row.request);
    assert.equal(result.kind, "completed");
    return { kind: row.kind, value: result.value };
  });
  const complete = wiring.infer.resumeConstraintsOf(deps, step.paused, responses);
  assert.equal(complete.kind, "done");
  assert.equal(complete.value.kind, "ok", complete.value.diagnostics[0]?.message);
  const child = complete.value.value.constraints.find(row => row.body === execution.body);
  const calling = complete.value.value.constraints.find(row => row.body === creator.tsonic.body);
  const [application] = calling.constraints.filter(row => row.kind === "call");
  const [creation] = calling.constraints.filter(row => row.kind === "closure");
  assert.equal(application.application.arguments[0].type, creation.result);
  const [operation] = child.constraints.filter(row => row.kind === "op");
  const [transfer] = child.constraints.filter(row => row.kind === "flow");
  const capturedFormal = fixture.types.readSignature(program.interner, closure.tsonic.signatures[0].signature).parameters[0];
  assert.equal(capturedFormal.declaration, execution.locals[0].declaration.value.owner);
  const [slot] = application.application.arguments[0].closure.formals;
  const inputType = fixture.types.readType(program.interner, slot.type);
  assert.equal(inputType.kind, "open");
  assert.equal(slot.declaration.owner, capturedFormal.declaration);
  assert.deepEqual(slot.local, { body: execution.body, local: execution.locals[0].id });
  assert.deepEqual(operation.operands, [slot.type]);
  assert.deepEqual(transfer.occurrence, { body: execution.body, node: closure.body.id });
  assert.equal(transfer.role, "return");
  assert.equal(transfer.from, operation.result);
  assert.equal(fixture.types.readType(program.interner, transfer.to).kind, "open");
  const creationRule = deps.rules.constraints.closure;
  const events = [];
  const observed = { ...deps, rules: { ...deps.rules, constraints: { ...deps.rules.constraints, closure: {
    enumerate(input, work) {
      const result = creationRule.enumerate(input, work);
      assert.equal(result.kind, "ok");
      const [atom] = result.value;
      const returned = fixture.types.readType(program.interner, creation.completion).variable;
      const constructed = fixture.types.readType(program.interner, creation.result).variable;
      assert.deepEqual(atom.reads, [returned, inputType.variable].sort((left, right) => left - right));
      assert.deepEqual(atom.bounds, [constructed]);
      events.push("enumerated");
      return result;
    }, evaluate(input, work) {
      assert.equal(input.constraint, creation);
      const formal = input.reads.find(row => row.variable === inputType.variable);
      const completion = input.reads.find(row => row !== formal);
      assert.equal(formal.value.type, capturedFormal.type);
      assert.equal(formal.error, null);
      assert.equal(completion.variable, fixture.types.readType(program.interner, creation.completion).variable);
      assert.equal(completion.value.type, capturedFormal.type);
      assert.equal(completion.error, null);
      events.push("completed-operand");
      return creationRule.evaluate(input, work);
    },
  } } } };
  const unit = { query: "solutionOf", key: group.id };
  const placement = wiring.infer.solveGroup(observed, group, complete.value.value, unit);
  assert.equal(placement.kind, "paused");
  assert.equal(placement.paused.kind, "closure");
  const [request] = placement.requests;
  assert.equal(request.kind, "placeSignature");
  assert.equal(request.placement.instance.body, execution.body);
  assert.deepEqual(request.placement.parts.map(row => [row.part.definition, row.part.part.kind, row.type]),
    [[execution.owner, "return", capturedFormal.type]]);
  const placed = wiring.decls.placeSignature(program.base.declarations, request.placement, unit, deps.cuts);
  assert.equal(placed.kind, "done");
  assert.equal(placed.value.kind, "ok");
  assert.equal(placed.value.value.signature.declaration, execution.owner);
  assert.throws(() => wiring.infer.resumeSolveGroup(observed, placement.paused, [{ kind: request.kind, value: placed.value.value }]),
    /not decided yet: the selected capture-free native callable formation law/u);
  assert.deepEqual(events, ["enumerated", "completed-operand"]);
});

test("unused capture-free callable values retain their real templates without activating them", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { accountFailure, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { instanceKey, verifyNativeFacts } = await import("../../packages/host/dist/ir-types/index.js");
  const { tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `export function run(flag: boolean): boolean {
    ((value: boolean): boolean => !value);
    (function(value: boolean): boolean { return !value; });
    return flag;
  }`, ["run"]);
  assert.throws(() => analyzeHostProgram(input), /the selected capture-free native callable formation law/u);
  const nativeFacts = { ...input.snapshot.nativeFacts, nativeCallableCreation: "native-value" };
  assert.deepEqual(verifyNativeFacts(nativeFacts), []);
  assert.equal(verifyNativeFacts({ ...nativeFacts, nativeCallableCreation: "allocated" })
    .some(row => row.site.field === "nativeCallableCreation"), true);
  const selected = { ...input, snapshot: { ...input.snapshot, nativeFacts } };
  const captured = captureSourceBarrier(selected);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const typed = typeSourceBarrier(selected, captured.value, createAccount(selected.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const ready = [...typed.value.bodies.values()].find(body => body.bindings.kind === "instantiated" && body.owner.endsWith(";run]"));
  const codeValues = ready.root.statements.nodes.slice(0, 2).map(row => row.expression.expression);
  assert.deepEqual(codeValues.map(row => row.kind), ["ArrowFunction", "FunctionExpression"]);
  assert.notEqual(codeValues[0].tsonic.callable.template.body, codeValues[1].tsonic.callable.template.body);
  for (const closure of codeValues) {
    const template = closure.tsonic.callable.template.body;
    const child = typed.value.bodies.get(instanceKey({ body: template, bindings: { kind: "parametric" } }));
    assert.equal(child.root === closure.body, true);
    assert.equal(child.params[0] === closure.parameters.nodes[0], true);
    assert.equal(typed.value.required.operations.some(row => row.kind === "body" && row.execution.instance.body === template), false);
    assert.equal(fixture.types.readType(captured.value.types, closure.tsonic.type).calls[0], child.signature);
    assert.deepEqual(closure.tsonic.closure.decision.execution, { kind: "pure" });
  }
  assert.notEqual(codeValues[0].tsonic.callable.template.body, codeValues[1].tsonic.callable.template.body);
  const program = analyzeHostProgram(selected);
  assert.equal(program.kind, "ok", program.diagnostics[0]?.message);
  const rows = program.value.modules.flatMap(module => module.bodies);
  const live = rows.find(row => row.kind === "selected" && row.tir.owner === ready.owner);
  for (const closure of codeValues) {
    const body = closure.tsonic.callable.template.body;
    assert.deepEqual(rows.filter(row => row.instance.body === body).map(row => row.kind), ["template"]);
    assert.equal(live.mir.blocks.some(block => block.terminator.tir.node === closure.id
      || block.statements.some(statement => statement.tir.node === closure.id)), false);
  }
});

test("two cold dependent body requests report one exact Forms detector without reading the denied endpoint or next operand", () => {
  const actual = ready(`export function first(flag: boolean): boolean { return hidden(flag); }
export function later(flag: boolean): boolean { return hidden(flag); }
export declare function hidden(flag: boolean): boolean { return flag; }
export declare function unopened(flag: boolean): boolean { return flag; }`, "source");
  const [first, later, hidden, unopened] = actual.checked.tree.statements.nodes;
  const original = wiring.validate.formDiagnostics;
  const reports = [];
  try {
    for (const caller of [first, later]) {
      const call = caller.body.statements.nodes[0].expression;
      Object.defineProperty(call, "arguments", { get: () => assert.fail("a blocked callee cannot pull its next authored operand") });
    }
    for (const owner of [hidden, unopened])
      Object.defineProperty(owner.tsonic, "signatures", { get: () => assert.fail("a denied checked endpoint cannot be read") });
    wiring.validate.formDiagnostics = (deps, site, unit) => {
      const result = original(deps, site, unit);
      assert.strictEqual(site.cut, hidden);
      assert.deepEqual(unit.key, [actual.checked.module, site.report.id]);
      reports.push(result.value);
      return result;
    };
    for (const caller of [first, later]) {
      const group = actual.inputs.groups.find(group => group.bodies.includes(caller.tsonic.body));
      const result = actual.database.run(actual.queries.solutionOf, group.id);
      assert.equal(result.kind, "refused");
      assert.equal("value" in result, false);
      assert.equal(result.diagnostics.length, 1);
      assert.strictEqual(result.diagnostics[0], reports[0].diagnostics[0]);
    }
    assert.equal(reports.length, 1);
    assert.deepEqual(actual.database.diagnostics(), reports[0].diagnostics);
    const completed = actual.database.errorOf(reports[0].report);
    assert.equal(completed.kind, "completed");
    assert.strictEqual(completed.error, reports[0].error);
  } finally {
    wiring.validate.formDiagnostics = original;
  }
});

test("a Forms producer rejects a crossed detector before reading the report payload", () => {
  const actual = ready(`export function healthy(flag: boolean): boolean { return flag; }
export declare function denied(flag: boolean): boolean { return flag; }`, "source");
  const sites = wiring.validate.indexFormDiagnostics({ role: "source", scopeOf: actual.domain.sources.formScopeOf }, actual.checked);
  const [site] = sites;
  assert.equal(sites.length, 1);
  const deps = { owns: offered => offered.module === site.module && offered.report.id === site.report.id && offered === site };
  const unit = { query: "formDiagnostics", key: [site.module, site.report.id] };
  const crossed = { module: site.module, report: { id: site.report.id,
    get origin() { return assert.fail("a crossed detector has no readable report origin"); } },
    get cut() { return assert.fail("a crossed detector has no readable cut payload"); },
    get kind() { return assert.fail("a crossed detector has no readable diagnostic role"); } };
  assert.throws(() => wiring.validate.formDiagnostics(deps, crossed, unit), /actual qualified detector/u);
  const accepted = wiring.validate.formDiagnostics(deps, site, unit);
  assert.equal(accepted.kind, "ok");
  assert.strictEqual(accepted.value.node, site.cut);
  assert.deepEqual(accepted.value.report.request, unit);
  assert.strictEqual(accepted.value.diagnostics[0].site.origin, site.report.origin);
});

for (const [mode, operand, extra] of [
  ["clean", "flag", ""],
  ["unrelated checker error", "flag", "\nexport function other(flag: boolean): boolean { return missingElsewhere; }"],
  ["nested checked call", "helper(flag)", "\nfunction helper(flag: boolean): boolean { return flag; }"],
]) test(`a checked call through an uncut alias stops at the denied actual candidate before semantic arguments: ${mode}`, () => {
  const actual = ready(`export function wanted(flag: boolean): boolean { return selected(${operand}); }
const selected = hidden;
export declare function hidden(value: boolean): boolean;${extra}`, "source");
  const [caller, alias, hidden, other] = actual.checked.tree.statements.nodes;
  const call = caller.body.statements.nodes[0].expression;
  const body = actual.domain.bodyOf.get(caller.tsonic.body);
  const selected = call.expression.tsonic.resolution;
  const aliasDefinition = alias.declarationList.declarations.nodes[0].tsonic.declaration.definition;
  assert.deepEqual(selected, { kind: "declarations", definitions: [aliasDefinition] });
  assert.equal(actual.inputs.sources.structuralCuts.declaration(aliasDefinition), false);
  const group = actual.inputs.groups.find(group => group.bodies.includes(body.body));
  assert.deepEqual(actual.checked.checkerDiagnostics.map(diagnostic => diagnostic.code.number), mode === "unrelated checker error" ? [2304] : []);
  if (mode === "unrelated checker error") {
    assert.equal(group.bodies.includes(other.tsonic.body), false);
    const otherUse = other.body.statements.nodes[0].expression;
    const otherRead = otherUse.tsonic.value.views.read;
    assert.equal(otherRead.kind, "unavailable");
    assert.equal(otherRead.reason, "checker-error");
    assert.equal(otherRead.causes[0].diagnostic.diagnostic.index, 0);
    actual.inputs.inference.checkerDiagnosticsOf = () => assert.fail("the unrelated body has no demanded checker witness");
  }
  if (mode === "nested checked call") {
    const nested = call.arguments.nodes[0];
    assert.equal(nested.tsonic.application.kind, "available");
    const nestedList = nested.tsonic.application.value.candidates;
    assert.equal(nestedList.kind, "available");
    const [nestedCandidate] = body.candidateLists[nestedList.value].candidates;
    assert.equal(nestedCandidate.declaration, other.tsonic.definition);
    Object.defineProperty(nestedCandidate, "declaration", { get: () => assert.fail("checker-only argument evidence cannot discover nested candidates") });
    Object.defineProperty(nested, "arguments", { get: () => assert.fail("nested checker evidence has its own verified argument reference") });
  }
  assert.equal(call.tsonic.application.kind, "available");
  const selectedList = call.tsonic.application.value.candidates;
  assert.equal(selectedList.kind, "available");
  const [candidate] = body.candidateLists[selectedList.value].candidates;
  assert.equal(candidate.declaration, hidden.tsonic.definition);
  assert.equal(actual.inputs.sources.structuralCuts.declaration(candidate.declaration), true);
  Object.defineProperty(call, "arguments", { get: () => assert.fail("the denied candidate's next argument must stay unread") });
  Object.defineProperty(candidate, "bindings", { get: () => assert.fail("the denied candidate's bindings must stay unread") });
  Object.defineProperty(hidden.tsonic, "signatures", { get: () => assert.fail("the denied candidate's endpoint must stay unread") });
  const report = wiring.validate.formDiagnostics;
  let original;
  try {
    wiring.validate.formDiagnostics = (deps, site, unit) => {
      assert.equal(site.cut === hidden, true, "the alias candidate's actual denied declaration");
      const result = report(deps, site, unit);
      [original] = result.diagnostics;
      return result;
    };
    const result = actual.database.run(actual.queries.solutionOf, group.id);
    assert.equal(result.kind, "refused");
    assert.equal("value" in result, false);
    assert.ok(original);
    assert.equal(result.diagnostics.length, 1);
    assert.strictEqual(result.diagnostics[0], original);
  } finally {
    wiring.validate.formDiagnostics = report;
  }
});

test("the actual original checker argument witness has priority over a candidate-only Forms cut", () => {
  const actual = ready(`export function wanted(flag: boolean): boolean { return selected(missing); }
const selected = hidden;
export declare function hidden(value: boolean): boolean;`, "source");
  const [caller, , hidden] = actual.checked.tree.statements.nodes;
  const call = caller.body.statements.nodes[0].expression;
  const body = actual.domain.bodyOf.get(caller.tsonic.body);
  assert.equal(call.tsonic.application.kind, "available");
  assert.equal(call.tsonic.application.value.resolvedSignature.kind, "available");
  const argument = call.arguments.nodes[0];
  const [argumentRole] = call.tsonic.application.value.arguments;
  assert.deepEqual(argumentRole, { kind: "value", expression: argument.id });
  const reference = { kind: "body", value: { body: body.body, node: argumentRole.expression } };
  assert.equal(actual.inputs.sources.nodeOf(reference) === argument, true);
  const read = argument.tsonic.value.views.read;
  assert.equal(read.kind, "unavailable");
  assert.equal(read.reason, "checker-error");
  assert.deepEqual(read.causes, [{ kind: "diagnostic", diagnostic: { kind: "checker",
    diagnostic: { module: actual.checked.module, index: 0 } } }]);
  const selected = call.tsonic.application.value.candidates;
  assert.equal(selected.kind, "available");
  const [candidate] = body.candidateLists[selected.value].candidates;
  assert.equal(candidate.declaration, hidden.tsonic.definition);
  assert.equal(actual.inputs.sources.structuralCuts.declaration(candidate.declaration), true);
  Object.defineProperty(call, "arguments", { get: () => assert.fail("checker evidence must use the verified argument reference") });
  Object.defineProperty(candidate, "bindings", { get: () => assert.fail("the checker witness must precede candidate bindings") });
  Object.defineProperty(hidden.tsonic, "signatures", { get: () => assert.fail("the checker witness must precede candidate endpoints") });
  const report = wiring.validate.formDiagnostics;
  try {
    wiring.validate.formDiagnostics = () => assert.fail("the original checker refusal does not demand the Forms producer");
    const group = actual.inputs.groups.find(group => group.bodies.includes(body.body));
    const result = actual.database.run(actual.queries.solutionOf, group.id);
    assert.equal(result.kind, "refused");
    assert.equal("value" in result, false);
    assert.deepEqual(result.diagnostics.map(diagnostic => diagnostic.code.number), [2304]);
    assert.strictEqual(result.diagnostics[0], actual.checked.checkerDiagnostics[0]);
  } finally {
    wiring.validate.formDiagnostics = report;
  }
});

test("Forms indexes a grouped module declaration header separately from a local execution role", () => {
  const actual = ready(`export function healthy(flag: boolean): boolean {
  declare const local = true;
  return flag;
}
export declare const first = true, second = false;`, "source");
  const [callable, top] = actual.checked.tree.statements.nodes;
  const [local] = callable.body.statements.nodes;
  const sites = wiring.validate.indexFormDiagnostics({ role: "source", scopeOf: actual.domain.sources.formScopeOf }, actual.checked);
  assert.equal(sites.length, 2);
  const [execution, header] = sites;
  assert.equal(execution.cut === local, true);
  assert.equal(execution.scope.kind, "execution");
  assert.equal(execution.scope.body, callable.tsonic.body);
  assert.equal(execution.scope.root === callable.body, true);
  assert.equal(header.cut === top, true);
  assert.equal(header.scope.kind, "declaration-header");
  assert.deepEqual(header.scope.declaration, { owner: actual.checked.tree.tsonic.definition, node: top.id });
  const moduleBody = actual.checked.bodies.find(body => body.root === actual.checked.tree);
  const moduleGroup = actual.inputs.groups.find(group => group.bodies.includes(moduleBody.body));
  assert.ok(moduleGroup);
  assert.deepEqual([...actual.inputs.groupForms(moduleGroup)].map(prerequisite => prerequisite.site.report.id), []);
  const callableGroup = actual.inputs.groups.find(group => group.bodies.includes(callable.tsonic.body));
  assert.ok(callableGroup);
  assert.deepEqual([...actual.inputs.groupForms(callableGroup)].map(prerequisite => prerequisite.site.report.id), [execution.report.id]);
  for (const declaration of top.declarationList.declarations.nodes) {
    const cut = actual.inputs.sources.formOfDeclaration(declaration.tsonic.declaration.definition);
    assert.equal(cut?.cut === top && cut.report === header.report, true);
  }
});

test("actual type production exposes its first qualified work and entry refusals without reading a producer", () => {
  const produce = wiring.decls.produceType;
  try {
    for (const [maximumWork, maximumCreatedRecords, dimension] of [[0, 100, "work"], [10000, 0, "result-entries"]]) {
      const program = ready("function healthy(): boolean { return true; } export type Keys<T> = keyof T;");
      const [, alias] = program.checked.tree.statements.nodes;
      const owner = alias.tsonic.definition;
      const request = { component: { root: { kind: "item", value: { owner, node: alias.type.id } }, path: [] },
        bindings: fixture.types.rigidBindings(program.inputs.bindingScopeOf(owner)) };
      const base = { ...program.base, instantiation: { maximumWork, maximumCreatedRecords } };
      let qualified = 0;
      const inputs = { ...program.inputs, sources: { ...program.inputs.sources,
        nodeOf: source => {
          qualified += 1;
          assert.deepEqual(source, request.component.root);
          return program.inputs.sources.nodeOf(source);
        } } };
      const { database, bind } = registration.createSourceSemanticDatabase(base, { maximumRecords: 65536 });
      const { queries, productionRefusalOf } = bind(inputs);
      wiring.decls.produceType = () => assert.fail("paid type production has not admitted its first producer");
      assert.equal(productionRefusalOf(), null);
      const refused = database.run(queries.produceType, request);
      assert.equal(refused.kind, "refused");
      const original = productionRefusalOf();
      assert.equal(original.kind, "refused");
      assert.equal(original.diagnostics.length, 1);
      assert.strictEqual(refused.diagnostics[0], original.diagnostics[0]);
      assert.equal(refused.diagnostics[0].arguments[0].value, `type production ${dimension}`);
      assert.deepEqual(refused.diagnostics[0].site, { kind: "source", origin: alias.type.origin });
      assert.strictEqual(database.run(queries.produceType, request).diagnostics[0], original.diagnostics[0]);
      assert.equal(qualified, 1);
    }
  } finally {
    wiring.decls.produceType = produce;
  }
});

test("callable comparison uses the selected reference law independently of callable formation", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { verifyNativeFacts } = await import("../../packages/host/dist/ir-types/index.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `type Callback = (value: string) => string;
export function same(left: Callback, right: Callback): boolean { return left === right; }`, ["same"]);
  const run = nativeFacts => analyzeHostProgram({ ...input, snapshot: { ...input.snapshot, nativeFacts } });
  const original = input.snapshot.nativeFacts;
  assert.throws(() => run({ ...original, nativeCallableCreation: "allocated-reference" }), /selected native callable equality law/u);
  assert.throws(() => run({ ...original, nativeReferenceEquality: "nominal" }), /selected native callable equality law/u);
  assert.equal(verifyNativeFacts({ ...original, nativeReferenceEquality: "invocation-list" })
    .some(finding => finding.site.field === "nativeReferenceEquality"), true);
  const retired = { ...original, nativeCallableEquality: "reference-identity" };
  delete retired.nativeReferenceEquality;
  assert.equal(verifyNativeFacts(retired).some(finding => finding.site.field === "nativeReferenceEquality"), true);
  const result = run({ ...original, nativeReferenceEquality: "callable" });
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const selected = result.value.modules.flatMap(module => module.bodies)
    .find(row => row.kind === "selected" && row.tir.owner.endsWith(";same]"));
  const [comparison] = selected.mir.blocks.flatMap(block => block.statements)
    .filter(row => row.kind === "assign" && row.value.kind === "binary");
  const decision = comparison.value.operation.decision;
  assert.deepEqual(decision.operation, { kind: "reference-identity", negated: false });
  assert.deepEqual(decision.execution, { kind: "pure" });
  assert.equal(decision.operands.length, 2);
  for (const operand of decision.operands) assert.equal(result.value.index.types.terms[operand].kind, "callable");
});

test("nominal identity uses two actual reference classes and its independent selected law", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Page {}
    class Derived extends Page {}
    export function different(left: Page, right: Derived): boolean { return left !== right; }
  `, ["different"]);
  const run = nativeReferenceEquality => analyzeHostProgram({ ...input, snapshot: { ...input.snapshot,
    nativeFacts: { ...input.snapshot.nativeFacts, nativeReferenceEquality } } });
  assert.throws(() => run("callable"), /selected native nominal equality law/u);
  const result = run("nominal");
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const body = result.value.modules.flatMap(row => row.bodies).find(row => row.kind === "selected" && row.tir.owner.endsWith(";different]"));
  const [statement] = body.mir.blocks.flatMap(row => row.statements).filter(row => row.kind === "assign" && row.value.kind === "binary");
  const decision = statement.value.operation.decision;
  assert.deepEqual(decision.operation, { kind: "reference-identity", negated: true });
  assert.deepEqual(decision.execution, { kind: "pure" });
  const types = decision.operands.map(type => result.value.index.types.terms[type]);
  assert.equal(types.every(type => type.kind === "declared" && type.facet === "instance"), true);
  assert.deepEqual(types.map(type => type.definition.slice(type.definition.lastIndexOf(";") + 1)), ["Page]", "Derived]"]);
});

test("optional operands retain their storage and use absence or the selected identity family", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const fixture = await loadFrontFixture();
  for (const [source, model, other, kind, negated, operands] of [
    ["class Page {} export function compare(left: Page | undefined, right: Page): boolean { return left === right; }",
      "nominal", "callable", "reference-identity", false, ["optional", "declared"]],
    ["type Read = () => string; export function compare(left: Read | undefined, right: Read | null): boolean { return left !== right; }",
      "callable", "nominal", "reference-identity", true, ["optional", "optional"]],
    ["class Page {} export function compare(value: Page | null): boolean { return null === value; }",
      null, null, "absence-test", false, ["intrinsic", "optional"]],
  ]) {
    const input = analysisInput(fixture, "sdk-minimal", source, ["compare"]);
    const run = nativeReferenceEquality => analyzeHostProgram({ ...input, snapshot: { ...input.snapshot,
      nativeFacts: { ...input.snapshot.nativeFacts, nativeReferenceEquality } } });
    if (other !== null) assert.throws(() => run(other), new RegExp(`selected native ${model} equality law`));
    const result = run(model);
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const body = result.value.modules.flatMap(row => row.bodies).find(row => row.kind === "selected" && row.tir.owner.endsWith(";compare]"));
    const [statement] = body.mir.blocks.flatMap(row => row.statements).filter(row => row.kind === "assign" && row.value.kind === "binary");
    const decision = statement.value.operation.decision;
    assert.deepEqual(decision.operation, { kind, negated });
    assert.deepEqual(decision.operands.map(type => result.value.index.types.terms[type].kind), operands);
  }
});

test("a static member receiver uses the actual class value facet, not a callable endpoint", () => {
  const actual = ready(`
    export function read(): boolean { return First.flag; }
    export function other(): boolean { return Second.flag; }
    interface First { marker?: boolean; }
    class First { static flag: boolean = true; }
    class Second { static flag: boolean = true; }
  `);
  const [read, other, fragment, first] = actual.checked.tree.statements.nodes;
  const group = actual.inputs.groups.find(row => row.bodies.includes(read.tsonic.body));
  const receiver = read.body.statements.nodes[0].expression.expression;
  const crossed = other.body.statements.nodes[0].expression.expression;
  assert.equal(fragment.kind, "InterfaceDeclaration");
  assert.deepEqual(receiver.tsonic.resolution.definitions, [first.tsonic.definition]);
  const deps = actual.inputs.inference;
  const advanced = wiring.infer.constraintsOf(deps, group);
  assert.equal(advanced.kind, "paused");
  const answers = advanced.requests.map(row => {
    assert.equal(row.kind, "declaredSignatureOf");
    assert.equal(row.request.definition, read.tsonic.definition);
    const answer = actual.database.run(actual.queries.declaredSignatureOf, row.request);
    assert.equal(answer.kind, "completed");
    return { kind: "declaredSignatureOf", value: answer.value };
  });
  const completed = wiring.infer.resumeConstraintsOf(deps, advanced.paused, answers);
  assert.equal(completed.kind, "done");
  assert.equal(completed.value.kind, "ok");
  const [member] = completed.value.value.constraints[0].constraints.filter(row => row.kind === "member");
  assert.equal(member.receiver, receiver.tsonic.value.views.read.value);
  const type = fixture.types.readType(actual.interner, member.receiver);
  assert.deepEqual([type.kind, type.facet, type.definition, type.arguments], ["declared", "value", first.tsonic.definition, []]);
  receiver.tsonic.value.views.read = crossed.tsonic.value.views.read;
  assert.throws(() => wiring.infer.resumeConstraintsOf(deps, advanced.paused, answers), /a class value must retain its actual checked declaration and value facet/u);
});

test("a static block has its own execution-only placement and cannot borrow a peer's block", () => {
  const actual = ready(`
    function control(value: boolean): boolean { return value; }
    class First { static { let flag: boolean = true; flag = false; } }
    class Second { static { let flag: boolean = true; flag = false; } }
  `);
  const [, first, second] = actual.checked.tree.statements.nodes.map(declaration => declaration.members?.nodes[0]);
  const body = actual.domain.bodyOf.get(first.tsonic.body);
  const group = actual.inputs.groups.find(row => row.bodies.includes(body.body));
  assert.ok(group);
  const deps = actual.inputs.inference;
  assert.throws(() => wiring.infer.constraintsOf({ ...deps, itemOf: definition => definition === body.owner ? second : deps.itemOf(definition) }, group),
    /a class static initializer must retain its actual checked block and owner/u);
  const completed = actual.database.run(actual.queries.solutionOf, group.id);
  assert.equal(completed.kind, "completed");
  const { constraints, solution, placed } = completed.value;
  const placement = placed.get(body.body);
  assert.equal(placement.request, null);
  assert.equal(placement.signature.declaration, null);
  assert.deepEqual(placement.signature.owner, { kind: "body", value: { body: body.body, node: first.body.id } });
  assert.deepEqual(placement.signature.parameters, []);
  const typing = solution.bodies.find(row => row.body === body.body);
  assert.equal(typing.signature, placement.signature.id);
  assert.deepEqual(fixture.types.readType(actual.interner, typing.completion), { kind: "intrinsic", intrinsic: "void" });
  const flows = constraints.constraints.find(row => row.body === body.body).constraints.filter(row => row.kind === "flow");
  assert.deepEqual(flows.map(row => [row.role, row.occurrence]),
    [["assignment", { body: body.body, node: first.body.statements.nodes[1].expression.right.id }]]);
});

test("rejected construction reports independent original checker evidence before generating constraints", () => {
  const actual = ready(`
    export function rejected(): boolean {
      new Box<boolean>(1);
      return missing;
    }
    class Box<T> { constructor(value: T) {} }
  `);
  const [callable] = actual.checked.tree.statements.nodes;
  const group = actual.inputs.groups.find(row => row.bodies.includes(callable.tsonic.body));
  assert.ok(group);
  const original = actual.checked.checkerDiagnostics;
  assert.deepEqual(original.map(row => row.code.rendered), ["TS2345", "TS2304"]);
  const result = actual.database.run(actual.queries.solutionOf, group.id);
  assert.equal(result.kind, "refused");
  assert.deepEqual(result.diagnostics.map(row => row.code.rendered), ["TS2345", "TS2304"]);
  assert.equal(result.diagnostics.every((row, index) => row === original[index]), true);
});

test("an invocation without a construct signature preserves its checker error before native selection", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  for (const [statement, token, code] of [
    ["new Promise<void>();", "Promise", "TS2585"],
    ["new Missing();", "Missing", "TS2304"],
    ["new flag();", "flag", "TS2351"],
  ]) {
    const source = `export function rejected(flag:boolean): boolean { ${statement} return independent; }`;
    const input = analysisInput(fixture, "es5", source, ["rejected"]);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "refused", code);
    assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site.origin.start]), [
      [code, source.indexOf(`new ${token}`) + 4], ["TS2304", source.indexOf("independent")],
    ]);
  }
});

test("constructor constraints request their own construct endpoint without making the instance result a body operand", () => {
  const program = ready(`
    function control(): boolean { return true; }
    class First { constructor(flag: boolean) { let copied: boolean = flag; copied = false; } }
    class Second { constructor(flag: boolean) {} }
  `);
  const [first, second] = program.checked.tree.statements.nodes.slice(1).map(owner => owner.members.nodes[0]);
  const reference = first.tsonic.body;
  const group = program.inputs.groups.find(row => row.bodies.includes(reference));
  const pending = wiring.infer.constraintsOf(program.inputs.inference, group);
  assert.equal(pending.kind, "paused");
  const position = pending.requests.findIndex(row => row.request?.definition === first.tsonic.definition);
  assert.ok(position >= 0);
  assert.deepEqual(pending.requests[position], { kind: "declaredSignatureOf", request: {
    definition: first.tsonic.definition, endpoint: "api-body", ordinal: 0, bindings: { kind: "parametric" },
  } });
  const answers = pending.requests.map(row => {
    assert.equal(row.kind, "declaredSignatureOf");
    const result = program.database.run(program.queries.declaredSignatureOf, row.request);
    assert.equal(result.kind, "completed");
    return { kind: "declaredSignatureOf", value: result.value };
  });
  const construct = answers[position].value;
  assert.equal(construct.kind, "construct");
  assert.equal(construct.declaration, first.tsonic.definition);
  assert.equal(fixture.types.readType(program.interner, construct.result).kind, "declared");
  const wrong = program.database.run(program.queries.declaredSignatureOf,
    { ...pending.requests[position].request, definition: second.tsonic.definition });
  assert.equal(wrong.kind, "completed");
  assert.throws(() => wiring.infer.resumeConstraintsOf(program.inputs.inference, pending.paused,
    answers.map((row, index) => index === position ? { ...row, value: wrong.value } : row)), /actual requested declaration/);
  const done = wiring.infer.resumeConstraintsOf(program.inputs.inference, pending.paused, answers);
  assert.equal(done.kind, "done");
  assert.equal(done.value.kind, "ok");
  const constraints = done.value.value.constraints.find(row => row.body === reference);
  assert.ok(constraints);
  assert.equal(constraints.constraints.some(row => row.kind === "flow" && row.role === "return"), false);
  assert.ok(constraints.constraints.some(row => row.kind === "flow" && row.role === "assignment"));
});

test("object construction evaluates its data initializers, not the intervening method body", () => {
  const program = ready(`
    interface Reader { before:boolean; read():boolean; after:boolean; }
    export function make(flag:boolean):Reader {
      return { before:flag, read():boolean {return this.before;}, after:false };
    }
  `);
  const [, make] = program.checked.tree.statements.nodes;
  const literal = make.body.statements.nodes[0].expression;
  const [before, method, after] = literal.properties.nodes;
  assert.equal(program.checked.bodies.find(row => row.body === method.tsonic.body)?.root === method.body, true);
  Object.defineProperty(method, "body", { get() { assert.fail("construction opened the method body"); } });
  const body = make.tsonic.body;
  const group = program.inputs.groups.find(row => row.bodies.includes(body));
  const deps = program.inputs.inference;
  const step = wiring.infer.constraintsOf(deps, group);
  assert.equal(step.kind, "paused");
  const generated = wiring.infer.resumeConstraintsOf(deps, step.paused, step.requests.map(request => {
    assert.equal(request.kind, "declaredSignatureOf");
    assert.equal(request.request.definition, make.tsonic.definition);
    const answer = program.database.run(program.queries.declaredSignatureOf, request.request);
    assert.equal(answer.kind, "completed");
    return { kind: request.kind, value: answer.value };
  }));
  assert.equal(generated.kind, "done");
  assert.equal(generated.value.kind, "ok");
  const owner = generated.value.value.constraints.find(row => row.body === body);
  const creation = owner.constraints.find(row => row.kind === "construct-literal");
  assert.deepEqual(creation.occurrence, { body, node: literal.id });
  assert.deepEqual(creation.parts.map(part => [part.kind, part.occurrence]),
    [before, after].map(field => ["property", { body, node: field.id }]));
  assert.equal(creation.construction, "instance");
  assert.deepEqual(creation.parts.map(part => part.destination.declaration),
    [before, after].map(field => field.tsonic.objectMember.value[0].declaration));
  const returned = owner.constraints.find(row => row.kind === "flow" && row.role === "return");
  assert.notEqual(creation.result, creation.destination);
  assert.equal(returned.from, creation.destination);
  assert.equal(returned.to, creation.destination);
});

test("an object literal retains original shorthand and property diagnostics without inventing its shape", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  for (const [header, fields, expected] of [
    ["", "count, label: true", ["TS18004"]],
    ["type count = number;", "count, label: true", ["TS2693"]],
    ["const count = 'wrong';", "count, label: true", ["TS2322"]],
    ["const source = 'wrong';", "count: source, label: true", ["TS2322"]],
    ["", "count, label: 'wrong'", ["TS18004", "TS2322"]],
    ["const count: number = 1.25;", "count, label: true", []],
  ]) {
    const source = `type Item = { count: number; label: boolean }; ${header}
export function read(): Item { return {${fields}}; }`;
    const input = analysisInput(fixture, "sdk-minimal", source, ["read"]);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", fields);
    const main = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint);
    const original = main.module.checkerDiagnostics;
    assert.deepEqual(original.map(row => row.code.rendered), expected, fields);
    const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, expected.length === 0 ? "ok" : "refused",
      `${fields}: ${typed.diagnostics.map(row => row.code.rendered).join(", ")}`);
    assert.equal(typed.diagnostics.length, expected.length, fields);
    for (const row of original) assert.equal(typed.diagnostics.includes(row), true, fields);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, typed.kind, fields);
    assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site.origin.start]),
      original.map(row => [row.code.rendered, row.site.origin.start]), fields);
  }
});

test("structural reference construction initializes native slots in authored order, at return and local placement", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = await buildNativeInt32Input(fixture, `
    type Item = { narrow:Native; wide:number };
    export function make(value:Native):Item { return {wide:1.5, narrow:value}; }
    export function local(value:Native):Item { const result:Item = {narrow:value, wide:1.5}; return result; }
  `, true, ["make", "local"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  for (const routine of ["make", "local"]) {
    const body = [...typed.value.bodies.values()].find(row => row.bindings.kind === "instantiated" && row.owner.endsWith(";" + routine + "]"));
    assert.ok(body);
    const first = body.root.statements.nodes[0];
    const object = routine === "make" ? first.expression : first.declarationList.declarations.nodes[0].initializer;
    const chapter = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const owner = routine === "make" ? body.body : chapter.bodies.find(row => row.root.kind === "ObjectLiteralExpression" && row.root.id === object.id)?.body;
    assert.ok(owner);
    const { decision } = object.tsonic.construction.decision;
    const fields = object.properties.nodes;
    const names = routine === "make" ? ["wide", "narrow"] : ["narrow", "wide"];
    assert.equal(decision.result, body.completion);
    assert.equal(decision.execution.kind, "object-initialization");
    assert.equal(decision.operation.kind, "object-construction");
    assert.deepEqual(decision.operation.fields.map(field => [field.kind, field.name, field.source.body, field.source.node]),
      fields.map((field, index) => ["property", names[index], owner, field.id]));
    assert.deepEqual(fields.map(field => field.name.tsonic.key.value), names);
    assert.deepEqual(fields.map(field => field.initializer.tsonic.convertedType), decision.operands);
    assert.deepEqual(decision.operands.map(type => fixture.types.readType(captured.value.types, type).primitive),
      names.map(name => name === "narrow" ? "int32" : "float64"));
  }
});

test("a structural initialization slot cannot be borrowed from a same-named property of another declaration", () => {
  const program = ready(`
    type A = { flag:boolean }; type B = { flag:boolean };
    export function first():A { return {flag:true}; }
    export function second():B { return {flag:false}; }
  `);
  const [, , first, second] = program.checked.tree.statements.nodes;
  const property = first.body.statements.nodes[0].expression.properties.nodes[0];
  const peer = second.body.statements.nodes[0].expression.properties.nodes[0];
  const type = first.type.tsonic.type.value;
  const unit = { query: "constraintsOf", key: program.inputs.groups.find(group => group.bodies.includes(first.tsonic.body)).id };
  const original = property.tsonic.objectMember;
  assert.notEqual(original.value[0].declaration, peer.tsonic.objectMember.value[0].declaration);
  const project = () => program.inputs.inference.objectFieldStorage(type, property, unit);
  assert.equal(project().value.kind, "property");
  property.tsonic.objectMember = peer.tsonic.objectMember;
  assert.equal(project().value.kind, "unavailable");
  property.tsonic.objectMember = original;
  assert.equal(project().value.kind, "property");
});

test("object construction initializes inherited readonly fields from their applied native storage without calling accessors", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = await buildNativeInt32Input(fixture, `
    interface Field<T> { readonly value:T; }
    interface Wide { extra:number; }
    interface Middle<T> extends Field<T> {}
    interface Both extends Middle<Native>,Wide {}
    export function make(next:Native):Both { return { extra:1 as number, value:next }; }
    export function peer(next:Native):Field<Native> & Wide { return { value:next, extra:2 as number }; }
  `, true);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const domain = checkedDomain(module, fixture.hir);
  const program = readyChecked({ checked: module, interner: captured.value.types, typeWork: captured.value.typeWork, snapshot: input.snapshot,
    owner: captured.value }, domain, fixture.hir.deriveDeclarationScopes(module, domain.nodes));
  const [, base, wide, , , make, peer] = module.tree.statements.nodes;
  const original = [base, wide].map(owner => owner.members.nodes[0].tsonic.declaration.definition);
  for (const fn of [make, peer]) {
    const group = program.inputs.groups.find(row => row.bodies.includes(fn.tsonic.body));
    const actual = program.database.run(program.queries.solutionOf, group.id);
    assert.equal(actual.kind, "completed", actual.diagnostics?.[0]?.message);
    const solved = actual.value.solution.constraints.map(row => row.decision).filter(row => row.kind === "construct-literal");
    assert.equal(solved.length, 1);
    const { operation, operands, result, execution } = solved[0].operation;
    assert.equal(result, fn.type.tsonic.type.value);
    assert.equal(operation.kind, "object-construction");
    assert.equal(execution.kind, "object-initialization");
    const fields = fn.body.statements.nodes[0].expression.properties.nodes;
    assert.deepEqual(operation.fields.map(field => field.source), fields.map(field => ({ body:fn.tsonic.body, node:field.id })));
    assert.deepEqual(operation.fields.map(field => field.declaration), fn === make ? [original[1], original[0]] : original);
    assert.deepEqual(operands.map(type => fixture.types.readType(captured.value.types, type).primitive),
      fn === make ? ["float64", "int32"] : ["int32", "float64"]);
    assert.deepEqual(operation.fields.map(field => field.embedding.kind), ["identity", "identity"]);
  }
  const value = peer.body.statements.nodes[0].expression.properties.nodes[0];
  const group = program.inputs.groups.find(row => row.bodies.includes(peer.tsonic.body));
  const unit = { query: "constraintsOf", key: group.id };
  const project = (typeWork, protectionOf) => wiring.decls.projectObjectFieldStorage({
    declarations: { ...program.base.declarations, typeWork }, protectionOf,
    nodeOf() { assert.fail("the selected field was not admitted"); },
    declarationSourceOf() { assert.fail("the selected declaration was not admitted"); },
  }, peer.type.tsonic.type.value, value, unit);
  const protect = definition => {
    assert.equal(definition, original[0]);
    return definition;
  };
  assert.deepEqual(project(captured.value.typeWork, protect).value, { kind: "protected", marker: original[0] });
  for (const limits of [{maximumWork: 0, maximumCreatedRecords: 100}, {maximumWork: 10000, maximumCreatedRecords: 0}]) {
    const work = fixture.types.createTypePublicationWork(limits);
    const unopened = () => assert.fail("the selected declaration was inspected after exhaustion");
    const refused = project(work, unopened);
    assert.equal(refused.kind, "refused");
    assert.equal(project(work, unopened) === refused, true);
  }
});

test("a method on a composite receiver uses the chosen declaration's applied signature, not the intersection's members", async tester => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = await buildNativeInt32Input(fixture, `
    interface Data { value:boolean; }
    interface Reader<T> { read():T; }
    interface Via<T> extends Reader<T> {}
    interface Peer { read():number; }
    export function small(cell:Data & Via<Native>):Native { return cell.read(); }
    export function wide(cell:Reader<number> & Data):number { return cell.read(); }
    export function other(cell:Data & Peer):number { return cell.read(); }
    interface Generic<T> { select<U>(left:T, right:U):U; }
    export function pick(cell:Data & Generic<Native>, left:Native):boolean { return cell.select<boolean>(left,true); }
  `, true);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const domain = checkedDomain(module, fixture.hir);
  const program = readyChecked({ checked: module, interner: captured.value.types, typeWork: captured.value.typeWork, snapshot: input.snapshot,
    owner: captured.value }, domain, fixture.hir.deriveDeclarationScopes(module, domain.nodes));
  const [, , reader, , peer, small, wide, other, generic, pick] = module.tree.statements.nodes;
  tester.mock.method(wiring.decls, "membersOf", () => assert.fail("a direct method designator must not reopen a whole member inventory"));
  for (const [fn, declaring, primitive] of [[small, reader, "int32"], [wide, reader, "float64"], [other, peer, "float64"]]) {
    const group = program.inputs.groups.find(row => row.bodies.includes(fn.tsonic.body));
    const solved = program.database.run(program.queries.solutionOf, group.id);
    assert.equal(solved.kind, "completed", solved.diagnostics?.[0]?.message);
    const decisions = solved.value.solution.constraints.map(row => row.decision);
    const { member } = decisions.find(row => row.kind === "member");
    const { application } = decisions.find(row => row.kind === "call");
    const call = fn.body.statements.nodes[0].expression;
    assert.deepEqual(member.location, {kind:"method", call:{body:fn.tsonic.body, node:call.id}});
    assert.equal(member.primary, declaring.members.nodes[0].tsonic.definition);
    assert.equal(application.api.declaration, member.primary);
    const callable = fixture.types.readType(captured.value.types, member.read);
    assert.deepEqual(callable.calls, [application.completion.signature]);
    const signature = fixture.types.readSignature(captured.value.types, callable.calls[0]);
    assert.equal(fixture.types.readType(captured.value.types, signature.result).primitive, primitive);
    assert.deepEqual(member.bindings, application.implementationBindings);
  }
  const group = program.inputs.groups.find(row => row.bodies.includes(pick.tsonic.body));
  const solved = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(solved.kind, "completed", solved.diagnostics?.[0]?.message);
  const decisions = solved.value.solution.constraints.map(row => row.decision);
  const { member } = decisions.find(row => row.kind === "member");
  const { application } = decisions.find(row => row.kind === "call");
  const callable = fixture.types.readType(captured.value.types, member.read);
  const lexical = fixture.types.readSignature(captured.value.types, callable.calls[0]);
  const applied = fixture.types.readSignature(captured.value.types, application.completion.signature);
  assert.equal(lexical.declaration, generic.members.nodes[0].tsonic.definition);
  assert.equal(applied.declaration, lexical.declaration);
  assert.equal(lexical.typeParameters.length, 1);
  assert.equal(applied.typeParameters.length, 0);
  assert.equal(fixture.types.readType(captured.value.types, applied.result).primitive, "bool");
});

test("new expressions contribute the solved inputs and independent checked construction to Rules", async () => {
  const { usedPublicationRecords, usedPublicationWork } = await import("../../packages/host/dist/ir-types/work.js");
  const program = ready(`
    export function make(flag:boolean): Leaf<boolean> { return new Leaf<boolean>(argument(flag)); }
    export function peer(flag:boolean): Leaf<boolean> { return new Leaf<boolean>(flag); }
    export function empty(): Plain { return new Plain; }
    function argument(flag:boolean):boolean { return flag; }
    class Base<T> { constructor(flag:T) {} }
    class Middle<V> extends Base<V> { retained: boolean = true; }
    class Leaf<U> extends Middle<U> {}
    class PlainBase {}
    class Plain extends PlainBase {}
  `);
  const [make, peer, empty, argument, base, middle, leaf] = program.checked.tree.statements.nodes;
  const construction = callable => callable.body.statements.nodes[0].expression;
  for (const callable of [make, empty]) {
    const body = callable.tsonic.body;
    const group = program.inputs.groups.find(row => row.bodies.includes(body));
    const source = construction(callable);
    const actual = source.tsonic.application.value;
    const deps = program.inputs.inference;
    const pending = wiring.infer.constraintsOf(deps, group);
    assert.equal(pending.kind, "paused");
    assert.deepEqual(pending.requests.map(row => row.request.definition), callable === make
      ? [callable.tsonic.definition, argument.tsonic.definition] : [callable.tsonic.definition]);
    const generated = wiring.infer.resumeConstraintsOf(deps, pending.paused, pending.requests.map(request => {
      const required = program.database.run(program.queries.declaredSignatureOf, request.request);
      assert.equal(required.kind, "completed");
      return { kind: request.kind, value: required.value };
    }));
    assert.equal(generated.kind, "done");
    assert.equal(generated.value.kind, "ok");
    const ready = generated.value.value;
    const [constraints] = ready.constraints;
    const [candidate] = constraints.candidates.find(list => list.id === actual.candidates.value).candidates;
    const context = ready.selectionContexts.find(row => row.kind === "construct");
    const constraint = constraints.constraints.find(row => row.kind === "construct");
    assert.equal(constraint.kind, "construct");
    assert.deepEqual(constraint.occurrence, { body, node: source.id });
    assert.equal(constraint.application.receiver, null);
    assert.deepEqual(constraint.application.typeArguments, actual.typeArguments);
    assert.deepEqual(constraint.application.arguments.map(row => [row.kind, row.occurrence.node]),
      actual.arguments.map(row => [row.kind, row.expression]));
    assert.equal(candidate.appliedSignature.value, actual.resolvedSignature.value);
    assert.equal(candidate.endpoints.kind, "unavailable", "Checked does not grant a placed constructor endpoint");
    assert.equal(context.kind, "construct");
    assert.equal(context.selection === actual.selection, true);
    assert.equal(context.appliedSignature, actual.resolvedSignature.value);
    const type = fixture.types.readType(program.interner, constraint.application.result);
    assert.equal(type.kind, "open");
    assert.notEqual(constraint.application.result, actual.selection.instance);
    const callee = constraints.evidence.findIndex(row => row.value.component.kind === "body" && row.value.component.value.node === source.expression.id);
    assert.deepEqual(constraints.evidence.slice(callee, callee + 2).map(row => row.value.type),
      [constraint.application.callee, constraint.application.result]);
    const initial = deps.rules.constraints.construct;
    const footprint = [];
    const settledInputs = [];
    const targets = [];
    let actualInvocation;
    const checkedBody = deps.hirBody(body);
    const instrumented = { ...deps, rules: { ...deps.rules, constraints: { ...deps.rules.constraints, construct: {
      enumerate(input) {
        assert.equal(input.originalCandidate === checkedBody.candidateLists[actual.candidates.value].candidates[0], true);
        const output = initial.enumerate(input);
        footprint.push(output.value[0]);
        return output;
      },
      evaluate(input) {
        actualInvocation = input;
        settledInputs.push(...input.reads);
        const result = initial.evaluate(input);
        if (result.kind !== "construction-target-pressure") return result;
        return { ...result, complete: target => {
          targets.push(target);
          return result.complete(target);
        } };
      },
    } } } };
    const unit = { query: "solutionOf", key: group.id };
    const requests = [];
    const bases = [];
    let firstResume = null;
    let step = wiring.infer.solveGroup(instrumented, group, ready, unit);
    while (step.kind === "paused" && step.paused.kind === "class-selection") {
      const [pending] = step.requests;
      requests.push(pending);
      const query = pending.kind === "heritageOf" ? program.queries.heritageOf : program.queries.declaredSignatureOf;
      const result = program.database.run(query, pending.request);
      assert.equal(result.kind, "completed");
      if (pending.kind === "heritageOf") bases.push(result.value);
      const answer = { kind: pending.kind, request: pending.request, value: result.value };
      const state = step.paused;
      firstResume ??= () => wiring.infer.resumeSolveGroup(instrumented, state, [answer]);
      step = wiring.infer.resumeSolveGroup(instrumented, state, [answer]);
    }
    assert.equal(step.kind, "paused");
    assert.equal(step.paused.kind, "placement");
    assert.equal(step.paused.constructionOf({ body, node: source.id }).target === targets[0], true);
    assert.equal(footprint.length, 1);
    assert.deepEqual(footprint[0].key, { node: constraint.occurrence, candidate: 0, role: { kind: "application-result" } });
    assert.deepEqual(footprint[0].bounds, [type.variable]);
    if (callable === make) {
      assert.deepEqual(requests.map(row => [row.kind, row.request.declaration ?? row.request.definition]), [
        ["heritageOf", leaf.tsonic.definition], ["heritageOf", middle.tsonic.definition], ["construction-signature", actual.selection.originalOwner.owner],
      ]);
      const [target] = targets;
      assert.equal(target.kind, "declared");
      assert.equal(target.endpoint === base.members.nodes[0].tsonic.signatures[0], true);
      assert.equal(target.request === requests[2].request, true);
      assert.equal(target.signature.result, target.instance);
      assert.deepEqual(target.inherited.map(row => row.heritage.declaration.owner), [leaf.tsonic.definition, middle.tsonic.definition]);
      for (const [position, step] of target.inherited.entries()) {
        assert.equal(step.heritage === bases[position], true);
        assert.equal(step.bindings === requests[position].request.bindings, true);
        assert.equal(step.heritage.base, target.inherited[position + 1]?.heritage.instance ?? target.instance);
      }
      assert.equal(target.inherited[0].heritage.instance, actual.selection.instance);
      const result = fixture.types.readType(program.interner, target.instance);
      assert.equal(result.definition, base.tsonic.definition);
      assert.notEqual(target.instance, actual.selection.instance);
      assert.equal(target.signature.parameters[0].type, result.arguments[0]);
      assert.notEqual(target.bindings.classBindings[0].parameter, requests[0].request.bindings.classBindings[0].parameter);
      assert.throws(firstResume, /resume the active class selection once/u);
      const cross = wiring.infer.solveGroup(deps, group, ready, unit);
      assert.equal(cross.kind, "paused");
      const [firstRequest] = cross.requests;
      assert.equal(firstRequest.kind, "heritageOf");
      const firstAnswer = program.database.readCompleted(program.queries.heritageOf, firstRequest.request);
      assert.equal(firstAnswer.kind, "completed");
      assert.throws(() => wiring.infer.resumeSolveGroup(deps, cross.paused,
        [{ kind: "heritageOf", request: { ...firstRequest.request }, value: firstAnswer.value }]), /actual applied heritage answer/u);
      const prefixWork = fixture.types.createTypePublicationWork({ maximumWork: 100000, maximumCreatedRecords: 10000 });
      const prefix = wiring.infer.solveGroup({ ...deps, typeWork: prefixWork }, group, ready, unit);
      assert.equal(prefix.requests[0].kind, "heritageOf");
      for (const limits of [{ maximumWork: usedPublicationWork(prefixWork) + 1, maximumCreatedRecords: 10000 },
        { maximumWork: 100000, maximumCreatedRecords: usedPublicationRecords(prefixWork) + 1 }]) {
        const typeWork = fixture.types.createTypePublicationWork(limits);
        const cutDeps = { ...deps, typeWork };
        const pending = wiring.infer.solveGroup(cutDeps, group, ready, unit);
        const [issued] = pending.requests;
        assert.equal(issued.kind, "heritageOf");
        const unpaid = wiring.infer.resumeSolveGroup(cutDeps, pending.paused, [{ kind: "heritageOf", request: issued.request,
          value: { ...firstAnswer.value, get base() { assert.fail("an unpaid direct-base edge must not open the next type"); } } }]);
        assert.equal(unpaid.kind, "done");
        assert.equal(unpaid.value.kind, "refused");
        assert.equal(unpaid.value === fixture.types.typePublicationRefusalOf(typeWork), true);
      }
      const limitedWork = fixture.types.createTypePublicationWork({ maximumWork: 100000, maximumCreatedRecords: 10000 });
      const limited = { ...deps, typeWork: limitedWork };
      const waiting = wiring.infer.solveGroup(limited, group, ready, unit);
      assert.equal(waiting.kind, "paused");
      assert.equal(waiting.requests[0].kind, "heritageOf");
      const failure = fixture.types.admitTypePublicationStep(limitedWork, 100001);
      assert.equal(failure.kind, "resource-limit");
      const stopped = wiring.infer.resumeSolveGroup(limited, waiting.paused, [{ kind: "heritageOf",
        get request() { assert.fail("stopped constructor must not open the pending heritage request"); },
        get value() { assert.fail("stopped constructor must not open the pending heritage answer"); },
      }]);
      assert.equal(stopped.kind, "done");
      assert.equal(stopped.value === fixture.types.typePublicationRefusalOf(limitedWork), true);
      const input = fixture.types.readType(program.interner, constraint.application.arguments[0].type);
      assert.equal(input.kind, "open");
      assert.deepEqual(footprint[0].reads, [input.variable]);
      assert.deepEqual(settledInputs.map(row => row.variable), [input.variable]);
      assert.deepEqual(fixture.types.readType(program.interner, settledInputs[0].value.type), { kind: "primitive", primitive: "bool" });
    } else {
      assert.deepEqual(settledInputs, []);
      assert.deepEqual(requests.map(row => [row.kind, row.request.declaration]), [["heritageOf", actual.selection.targetClass.owner]]);
      assert.equal(targets[0].kind, "implicit");
      assert.notEqual(targets[0].instance, actual.selection.instance);
      assert.deepEqual(targets[0].owner, actual.selection.originalOwner);
      assert.equal(fixture.types.readType(program.interner, targets[0].instance).definition, actual.selection.originalOwner.owner);
      const target = targets[0];
      const poisoned = { ...target, get instance() { assert.fail("allocation result placement must be admitted before opening the target instance"); } };
      for (const caps of [{ maximumWork: 2, maximumCreatedRecords: 12 }, { maximumWork: 3, maximumCreatedRecords: 11 }]) {
        const typeWork = fixture.types.createTypePublicationWork(caps);
        const pressure = initial.evaluate({ ...actualInvocation, typeWork });
        assert.equal(pressure.kind, "construction-target-pressure");
        const refusal = pressure.complete(poisoned);
        assert.equal(refusal.kind, "refused");
        assert.equal(refusal === fixture.types.typePublicationRefusalOf(typeWork), true);
        const retry = pressure.complete({ get owner() { assert.fail("an original stop must precede any target read"); } });
        assert.equal(retry === refusal, true);
      }
      const beforeBase = wiring.rules.createRuleTable({ ...program.rulesDeps, selectedNativeFacts: {
        ...program.snapshot.nativeFacts, derivedFieldInitialization: "before-base", allocationFailure: "abort",
      } }).constraints.construct;
      const exact = beforeBase.evaluate({ ...actualInvocation,
        typeWork: fixture.types.createTypePublicationWork({ maximumWork: 3, maximumCreatedRecords: 12 }) }).complete(target);
      assert.equal(exact.kind, "ok");
      assert.equal(exact.value.decision.construction.derivedFieldInitialization, "before-base");
      assert.deepEqual(exact.value.decision.construction.execution, { kind: "allocation", failure: "abort" });
      const unavailable = wiring.rules.createRuleTable({ ...program.rulesDeps, selectedNativeFacts: {
        ...program.snapshot.nativeFacts, constructionIdentity: "unavailable",
      } }).constraints.construct;
      const refusal = unavailable.evaluate({ ...actualInvocation,
        typeWork: fixture.types.createTypePublicationWork({ maximumWork: 3, maximumCreatedRecords: 11 }) });
      assert.equal(refusal.kind, "refused");
      assert.deepEqual(refusal.diagnostics.map(row => [row.code.name, row.site.origin.start]),
        [["TSONIC_CONSTRUCTION_IDENTITY", source.origin.start]]);
    }
    if (callable === make) {
      const crossed = construction(peer).tsonic.application.value;
      assert.deepEqual(crossed.selection, actual.selection);
      assert.equal(crossed.selection === actual.selection, false);
      assert.throws(() => wiring.infer.solveGroup(instrumented, group, { ...ready,
        selectionContexts: ready.selectionContexts.map(row => row === context ? { ...row, selection: crossed.selection } : row) }, unit),
      /independent checked selection/u);
      assert.equal(footprint.length, 1);
      for (const maximumWork of [0, 1, 2]) {
        const work = fixture.types.createTypePublicationWork({ maximumWork, maximumCreatedRecords: 100 });
        let occurrences = 0;
        const stopped = wiring.infer.solveGroup({ ...instrumented, typeWork: work, checkedNodeOf: occurrence => {
          occurrences += 1;
          return deps.checkedNodeOf(occurrence);
        }, hirBody: () => assert.fail("constructor list lies beyond the reached work cut") }, group, ready, unit);
        assert.equal(stopped.kind, "done");
        assert.equal(stopped.value === fixture.types.typePublicationRefusalOf(work), true);
        assert.equal(occurrences, maximumWork === 0 ? 0 : 1);
        assert.equal(footprint.length, 1);
      }
    }
  }
  const group = program.inputs.groups.find(row => row.bodies.includes(make.tsonic.body));
  for (const callable of [make, empty]) {
    const body = callable.tsonic.body;
    const occurrence = construction(callable);
    const actual = occurrence.tsonic.application.value;
    const owner = program.inputs.groups.find(row => row.bodies.includes(body));
    const completed = program.database.run(program.queries.solutionOf, owner.id);
    assert.equal(completed.kind, "completed");
    assert.deepEqual(completed.diagnostics, []);
    const publication = completed.value;
    const { solution } = publication;
    const selected = solution.constraints.find(row => row.decision.kind === "construct");
    const { construction: plan } = selected.decision;
    assert.equal(plan.selection === actual.selection, true);
    assert.equal(plan.appliedSignature, actual.resolvedSignature.value);
    assert.equal(solution.bodies[0].completion, plan.selection.instance);
    assert.equal(plan.execution.kind, "allocation");
    if (callable === make) {
      assert.equal(plan.target.kind, "declared");
      assert.notEqual(plan.target.instance, plan.selection.instance);
      assert.equal(fixture.types.readSignature(program.interner, plan.target.signature).result, plan.target.instance);
      assert.deepEqual(plan.target.parameters, [{ kind: "argument", parameter: 0, argument: 0, component: null, passing: "by-value" }]);
    } else {
      assert.equal(plan.target.kind, "implicit");
      assert.equal("endpoint" in plan.target || "signature" in plan.target, false);
    }
  }
  const actualEdges = program.database.requests.filter(event => event.from.query === "solutionOf" && event.from.key === group.id && event.query === "heritageOf");
  assert.deepEqual(actualEdges.map(event => event.key.declaration), [leaf.tsonic.definition, middle.tsonic.definition]);
});

test("authored super uses the selected base constructor and completes with checked void", () => {
  const program = ready(`
    export function independent(flag:boolean):boolean { return flag; }
    class Root<T> { constructor(value:T) {} }
    class Middle<U> extends Root<U> {}
    class Child extends Middle<boolean> { constructor(flag:boolean) { if (flag) super(true); else super(false); } }
    class Plain {}
    class Empty extends Plain { constructor() { super(); } }
  `);
  const [, root, middle, child, plain, empty] = program.checked.tree.statements.nodes;
  for (const [derived, base, target] of [[child, middle, root], [empty, plain, plain]]) {
    const [constructor] = derived.members.nodes;
    const body = constructor.tsonic.body;
    const group = program.inputs.groups.find(row => row.bodies.includes(body));
    assert.ok(group);
    const completed = program.database.run(program.queries.solutionOf, group.id);
    assert.equal(completed.kind, "completed");
    assert.deepEqual(completed.diagnostics, []);
    const publication = completed.value;
    const solution = publication.solution;
    const [statement] = constructor.body.statements.nodes;
    const actual = derived === child ? [statement.thenStatement.expression, statement.elseStatement.expression] : [statement.expression];
    const decisions = solution.constraints.filter(row => row.decision.kind === "construct");
    assert.equal(decisions.length, actual.length);
    for (const source of actual) {
      const occurrence = { body, node: source.id };
      const selected = decisions.find(row => {
        const entry = publication.constraints.constraints.find(set => set.body === row.constraint.body)?.constraints[row.constraint.index];
        return entry?.occurrence.body === body && entry.occurrence.node === source.id;
      });
      assert.ok(selected, "the solved decision retains the actual branch-local occurrence");
      const plan = selected.decision.construction;
      const checked = source.tsonic.application.value;
      const completion = source.tsonic.views.read.value;
      assert.equal(plan.selection === checked.selection, true);
      assert.equal(plan.selection.targetClass.owner, base.tsonic.definition);
      assert.equal(plan.appliedSignature, checked.resolvedSignature.value);
      assert.notEqual(plan.selection.instance, completion);
      assert.deepEqual(plan.execution, { kind: "base-initialization", completion });
      assert.deepEqual(fixture.types.readType(program.interner, completion), { kind: "intrinsic", intrinsic: "void" });
      const evidence = publication.constructionOf(occurrence);
      assert.equal(evidence.action === plan.execution, true);
      assert.equal(plan.target.inherited === evidence.target.inherited, true);
      if (derived === child) {
        const endpoint = target.members.nodes[0].tsonic.signatures[0];
        assert.equal(plan.target.kind, "declared");
        assert.equal(plan.target.endpoint === endpoint, true);
        assert.notEqual(plan.target.instance, plan.selection.instance);
        assert.deepEqual(plan.target.inherited.map(row => [row.heritage.declaration.owner, row.heritage.instance, row.heritage.base]),
          [[base.tsonic.definition, plan.selection.instance, plan.target.instance]]);
        const formal = fixture.types.readSignature(program.interner, plan.target.signature).parameters[0];
        const argument = source.arguments.nodes[0];
        const offered = argument.tsonic.value.views.read;
        assert.equal(offered.kind, "available");
        assert.deepEqual(plan.target.parameters, [{ kind: "converted-argument", parameter: 0, argument: 0, component: null,
          passing: "by-value", conversion: { kind: "literal-fit", from: offered.value, to: formal.type } }]);
      } else {
        assert.equal(plan.target.kind, "implicit");
        assert.equal(plan.target.owner.owner, target.tsonic.definition);
        assert.deepEqual(plan.target.inherited, []);
        const set = publication.constraints.constraints.find(row => row.body === body);
        const constraint = set.constraints[selected.constraint.index];
        const contribution = publication.contributions.find(row => row.constraint.body === body
          && row.constraint.index === selected.constraint.index);
        const operands = set.evidence.filter(row => row.value.component.kind === "body" && row.value.component.value.body === body
          && (row.value.component.value.node === source.expression.id || row.value.component.value.node === source.id));
        assert.deepEqual(operands.map(row => row.value.type), [constraint.application.callee, constraint.application.result]);
        const scheme = program.inputs.inference.rules.constraints.construct;
        const evaluate = (maximumWork, action) => {
          const typeWork = fixture.types.createTypePublicationWork({ maximumWork, maximumCreatedRecords: 11 });
          const pending = scheme.evaluate({ constraint, contribution, candidates: set.candidates, evidence: operands,
            reads: [], origin: source.origin, unit: { query: "solutionOf", key: group.id }, typeWork, action,
            selection: evidence.selection, appliedSignature: evidence.appliedSignature,
            bindings: publication.constraints.selectionContexts.find(row => row.kind === "construct").bindings,
            referenceArgument: () => assert.fail("the implicit base uses no authored formal"),
            nativeArgumentStorage: () => assert.fail("the implicit base forms no authored argument storage") });
          assert.equal(pending.kind, "construction-target-pressure");
          return { pending, typeWork };
        };
        const capped = evaluate(2, { kind: "base-initialization",
          get completion() { assert.fail("a refused completion read cannot open the checked void operand"); } });
        const stop = capped.pending.complete(evidence.target);
        assert.equal(stop.kind, "refused");
        assert.equal(stop === fixture.types.typePublicationRefusalOf(capped.typeWork), true);
        assert.equal(capped.pending.complete({ get owner() { assert.fail("a stopped completion cannot open the target again"); } }) === stop, true);
        const exact = evaluate(4, evidence.action).pending.complete(evidence.target);
        assert.equal(exact.kind, "ok");
        assert.equal(exact.value.decision.construction.execution === evidence.action, true);
        assert.equal(exact.value.bounds[0].value.type, completion);
      }
    }
  }
});

test("a constructor retains only the actual authored default for the omitted formal", () => {
  const program = ready(`
    export function omitted(): Box { return new Box(); }
    export function supplied(flag:boolean): Box { return new Box(flag); }
    class Box { constructor(flag:boolean = true) {} }
  `);
  const [omitted, supplied, box] = program.checked.tree.statements.nodes;
  const [constructor] = box.members.nodes;
  for (const callable of [omitted, supplied]) {
    const body = callable.tsonic.body;
    const group = program.inputs.groups.find(row => row.bodies.includes(body));
    const completed = program.database.run(program.queries.solutionOf, group.id);
    assert.equal(completed.kind, "completed");
    assert.deepEqual(completed.diagnostics, []);
    const decision = completed.value.solution.constraints.find(row => row.decision.kind === "construct").decision;
    const target = decision.construction.target;
    assert.equal(target.endpoint === constructor.tsonic.signatures[0], true);
    const [formal] = fixture.types.readSignature(program.interner, target.signature).parameters;
    assert.equal(formal.kind, "default");
    assert.notEqual(formal.initializer, null);
    assert.deepEqual(target.parameters, callable === omitted ? [{ kind: "default", parameter: 0, initializer: formal.initializer }]
      : [{ kind: "argument", parameter: 0, argument: 0, component: null, passing: "by-value" }]);
  }
});

test("supplied values use the placed type and checked declaration of an unwritten default formal", () => {
  const program = ready(`
    function choose(flag = false, label = "default"): string { return flag ? label : "disabled"; }
    export function read(): string { return choose(true, "chosen"); }
  `);
  const [choose, read] = program.checked.tree.statements.nodes;
  const caller = read.tsonic.body;
  const group = program.inputs.groups.find(row => row.bodies.includes(caller));
  const answer = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(answer.kind, "completed", answer.diagnostics[0]?.message);
  assert.deepEqual(answer.diagnostics, []);
  const { constraints, solution } = answer.value;
  const system = constraints.constraints.find(row => row.body === caller);
  const call = system.constraints.find(row => row.kind === "call");
  const chosen = solution.constraints.find(row => row.decision.kind === "call").decision.application;
  const signature = fixture.types.readSignature(program.interner, chosen.completion.signature);
  assert.equal(signature.declaration, choose.tsonic.definition);
  assert.deepEqual(signature.parameters.map(formal => fixture.types.readType(program.interner, formal.type)),
    [{ kind: "primitive", primitive: "bool" }, { kind: "string" }]);
  for (const [index, parameter] of choose.parameters.nodes.entries()) {
    const formal = signature.parameters[index];
    assert.equal(parameter.type, null);
    assert.notEqual(formal.initializer, null);
    assert.equal(formal.initializer, parameter.tsonic.initializer);
    assert.equal(call.application.arguments[index].flowTarget, formal.type);
    const argument = call.application.arguments[index];
    const flow = system.constraints.find(row => row.kind === "flow" && row.role === "argument"
      && row.occurrence.node === argument.occurrence.node);
    assert.equal(flow.to, formal.type);
    assert.ok(system.evidence.some(({ value }) => value.type === formal.type && value.component.kind === "item"
      && value.component.value.owner === formal.declaration && value.component.value.node === parameter.id));
  }
});

test("constraint discovery refuses with each original cause of the actual group before requesting semantic work", () => {
  const program = ready("function read(): boolean { missingLeft; function inside(): boolean { return missingInner; } return missingRight; } "
    + "function separate(): boolean { return missingElsewhere; }");
  const outer = program.checked.tree.statements.nodes[0];
  const body = outer.tsonic.body;
  const group = program.inputs.groups.find(row => row.bodies.includes(body));
  const inner = outer.body.statements.nodes[1].tsonic.body;
  assert.equal(group.bodies.includes(inner), true);
  const step = wiring.infer.constraintsOf(program.inputs.inference, group);
  assert.equal(step.kind, "done");
  assert.equal(step.value.kind, "refused");
  const originals = program.checked.checkerDiagnostics;
  assert.deepEqual(originals.map(row => row.code.rendered), ["TS2304", "TS2304", "TS2304", "TS2304"]);
  const owned = group.bodies.flatMap(reference => reference === inner ? [originals[1]] : [originals[0], originals[2]]);
  assert.equal(step.value.diagnostics.length, 3);
  assert.equal(step.value.diagnostics.every((row, index) => row === owned[index]), true);
  const separate = program.checked.tree.statements.nodes[1].tsonic.body;
  const separateGroup = program.inputs.groups.find(row => row.bodies.includes(separate));
  assert.notEqual(group.id, separateGroup.id);
  const separateStep = wiring.infer.constraintsOf(program.inputs.inference, separateGroup);
  assert.equal(separateStep.kind, "done");
  assert.equal(separateStep.value.kind, "refused");
  assert.equal(separateStep.value.diagnostics.length === 1 && separateStep.value.diagnostics[0] === originals[3], true);
  const repaired = ready("function read(): boolean { return true === false; } "
    + "function separate(): boolean { return missingElsewhere; }");
  const repairedBody = repaired.checked.tree.statements.nodes[0].tsonic.body;
  const repairedGroup = repaired.inputs.groups.find(row => row.bodies.includes(repairedBody));
  const readyStep = wiring.infer.constraintsOf(repaired.inputs.inference, repairedGroup);
  assert.equal(readyStep.kind, "paused");
  assert.deepEqual(readyStep.requests, [{ kind: "declaredSignatureOf", request: repaired.signature }]);
});

test("a flow into closed storage reads the finalized call result and retains the authored conversion endpoints", () => {
  const program = ready("function next(): boolean { return false; } "
    + "export function choose(value: boolean | null = (next())): boolean | null { return value; }");
  const parameter = program.checked.tree.statements.nodes[1].parameters.nodes[0];
  const body = parameter.tsonic.initializer;
  const group = program.inputs.groups.find(row => row.bodies.includes(body));
  const answer = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(answer.kind, "completed");
  const { constraints, solution, contributions } = answer.value;
  const system = constraints.constraints.find(row => row.body === body);
  const call = system.constraints.find(row => row.kind === "call");
  const flowIndex = system.constraints.findIndex(row => row.kind === "flow" && row.role === "initialization");
  const flow = system.constraints[flowIndex];
  assert.equal(flow.from, call.application.result);
  const open = fixture.types.readType(program.interner, flow.from);
  assert.equal(open.kind, "open");
  const contribution = contributions.find(row => row.constraint.body === body && row.constraint.index === flowIndex);
  assert.deepEqual(contribution.reads, [open.variable]);
  assert.deepEqual(contribution.bounds, []);
  const actual = solution.variables[open.variable].value.type;
  assert.deepEqual(fixture.types.readType(program.interner, actual), { kind: "primitive", primitive: "bool" });
  assert.notEqual(actual, flow.to);
  const { decision } = solution.constraints.find(row => row.constraint.body === body && row.constraint.index === flowIndex);
  assert.deepEqual(decision, { kind: "flow", embedding: { kind: "conversion", conversion: "optional-injection", check: { kind: "none" } } });
});

test("a native callable value cannot substitute the checked endpoint signature for its placed signature", () => {
  const program = ready("function read() { return wide; } const wide = 9_007_199_254_740_993; export const observed = read();");
  const caller = program.checked.bodies.find(body => body.root.kind === "CallExpression");
  const group = program.inputs.groups.find(group => group.bodies.includes(caller.body));
  const answer = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(answer.kind, "completed");
  const system = answer.value.constraints.constraints.find(set => set.body === caller.body);
  const constraint = system.constraints.find(row => row.kind === "call");
  const { application } = constraint;
  const [candidate] = system.candidates.find(list => list.id === application.candidates).candidates;
  const [callee] = system.evidence.filter(row => row.value.component.kind === "body"
    && row.value.component.value.node === caller.root.expression.id);
  const actual = candidate.endpoints.value;
  assert.notEqual(actual.api.signature, actual.apiSignature);
  assert.deepEqual(fixture.types.readType(program.interner, callee.value.type).calls, [actual.apiSignature]);
  const input = { kind: "call", context: { occurrence: constraint.occurrence, origin: caller.root.origin, bindings: candidate.bindings.value },
    callee: callee.value, receiver: null, typeArguments: [], arguments: [], candidates: [{ ordinal: candidate.ordinal,
      declaration: candidate.declaration, ...actual, bindings: candidate.bindings.value, conditionalFailure: null }] };
  const rules = program.inputs.inference.rules;
  const work = { typeWork: program.inputs.inference.typeWork, unit: { query: "solutionOf", key: group.id } };
  const referenceArgument = () => assert.fail("A call without supplied operands never opens a reference argument.");
  const source = { referenceArgument, checkedBodyOf: program.inputs.inference.hirBody,
    staticQualifier: () => assert.fail("this candidate has no static family qualifier") };
  const chosen = rules.candidate(input, source, work);
  assert.equal(chosen.kind, "ok");
  assert.equal(chosen.value.decision.completion.signature, actual.apiSignature);
  const checkedOnly = insertFixtureType(fixture.types, program.interner, { kind: "callable", calls: [actual.api.signature], constructs: [] });
  assert.throws(() => rules.candidate({ ...input, callee: { ...input.callee, type: checkedOnly } }, source, work),
    error => error.cause?.owner === "rules" && error.message.includes("actual callable value signature"));
});

test("recursive generic inference defers the candidate with its distinct placed template and applied completion", () => {
  const program = ready("export function repeat<T>(value:T):T { return repeat(value); }");
  const declaration = program.checked.tree.statements.nodes[0];
  const body = program.domain.bodyOf.get(declaration.tsonic.body);
  const group = program.inputs.groups.find(row => row.bodies.includes(body.body));
  const result = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(result.kind, "completed");
  const publication = result.value;
  const original = publication.solution.bodies.find(row => row.body === body.body);
  const selected = publication.solution.constraints.find(row => row.decision.kind === "deferred"
    && row.decision.deferred.invocation.rule === "candidate");
  const deferred = selected.decision.deferred;
  const application = deferred.invocation.input.candidates[0];
  const candidate = publication.constraints.constraints.find(row => row.body === body.body).candidates[0].candidates[0];
  assert.equal(application.api.body, original.body);
  assert.equal(application.api.signature, original.signature);
  assert.notEqual(application.apiSignature, original.signature);
  assert.equal(application.apiSignature, candidate.endpoints.value.apiSignature);
  assert.equal(deferred.result, fixture.types.readSignature(program.interner, application.apiSignature).result);
});

test("real explicit and inferred calls retain their original endpoint, applied completion and authored type arguments", async () => {
  const program = ready(`export function caller(value: boolean): boolean {
    project<boolean>(value);
    return project(value);
  }
  declare function project<T>(value: T): T;`);
  const [caller, project] = program.checked.tree.statements.nodes;
  const [endpoint] = project.tsonic.signatures;
  const body = program.domain.bodyOf.get(caller.tsonic.body);
  assert.equal(body.candidateLists.length, 2);
  const request = { definition: endpoint.declaration, endpoint: endpoint.role, ordinal: 0, bindings: { kind: "parametric" } };
  const original = program.database.run(program.queries.declaredSignatureOf, request);
  assert.equal(original.kind, "completed");
  assert.equal(original.value.id, endpoint.signature);
  assert.equal(original.value.typeParameters.length, 1);
  const [binder] = original.value.typeParameters;
  for (const { candidates } of body.candidateLists) {
    assert.equal(candidates.length, 1);
    const [candidate] = candidates;
    assert.equal(candidate.declaration, endpoint.declaration);
    assert.equal(candidate.bindings.kind, "available");
    assert.equal(candidate.appliedSignature.kind, "available");
    const [argument] = candidate.bindings.value.methodBindings;
    assert.equal(argument.kind, "bound");
    assert.equal(argument.parameter, binder.declaration);
    assert.deepEqual(fixture.types.readType(program.interner, argument.type), { kind: "primitive", primitive: "bool" });
    const applied = program.database.run(program.queries.declaredSignatureOf,
      { ...request, bindings: { kind: "instantiated", bindings: candidate.bindings.value } });
    assert.equal(applied.kind, "completed");
    assert.equal(applied.value.id, candidate.appliedSignature.value);
    assert.notEqual(applied.value.id, endpoint.signature);
    assert.deepEqual(applied.value.typeParameters, []);
    assert.equal(applied.value.parameters[0].type, argument.type);
    assert.equal(applied.value.result, argument.type);
  }
  assert.equal(program.database.run(program.queries.declaredSignatureOf, request).value.id, endpoint.signature);
  const group = program.inputs.groups.find(group => group.bodies.includes(body.body));
  const pending = wiring.infer.constraintsOf(program.inputs.inference, group);
  assert.equal(pending.kind, "paused");
  const requests = pending.requests.filter(asked => asked.kind === "declaredSignatureOf" && asked.request.definition === endpoint.declaration);
  assert.deepEqual(requests, [{ kind: "declaredSignatureOf", request: { ...request,
    bindings: { kind: "instantiated", bindings: body.candidateLists[0].candidates[0].bindings.value } } }]);
  const answers = pending.requests.map(asked => {
    assert.equal(asked.kind, "declaredSignatureOf");
    const resolved = program.database.run(program.queries.declaredSignatureOf, asked.request);
    assert.equal(resolved.kind, "completed");
    return { kind: asked.kind, value: resolved.value };
  });
  const wrongAnswer = pending.requests.map((asked, index) => asked.request.definition === endpoint.declaration
    ? { kind: asked.kind, value: original.value } : answers[index]);
  const table = fixture.types.viewTypes(program.interner);
  const arenaSize = [table.terms.length, table.signatures.length];
  assert.throws(() => wiring.infer.resumeConstraintsOf(program.inputs.inference, pending.paused, wrongAnswer),
    /authoritative applied signature differs/u);
  assert.deepEqual([table.terms.length, table.signatures.length], arenaSize);
  const completed = wiring.infer.resumeConstraintsOf(program.inputs.inference, pending.paused, answers);
  assert.equal(completed.kind, "done");
  assert.equal(completed.value.kind, "ok");
  const [constraints] = completed.value.value.constraints;
  for (const [index, { candidates }] of constraints.candidates.entries()) {
    const [candidate] = candidates;
    const signature = body.candidateLists[index].candidates[0].appliedSignature.value;
    assert.deepEqual(candidate.endpoints, { kind: "available", value: { advertised: endpoint, advertisedSignature: signature,
      api: endpoint, apiSignature: signature } });
  }
  const [authored, inferred] = constraints.constraints.filter(constraint => constraint.kind === "call");
  const typeNode = body.root.statements.nodes[0].expression.typeArguments.nodes[0];
  const [explicit] = authored.application.typeArguments;
  assert.equal(explicit, typeNode.tsonic.type.value);
  assert.deepEqual(inferred.application.typeArguments, []);
  assert.deepEqual(fixture.types.readType(program.interner, authored.application.callee).calls, [endpoint.signature]);
  assert.deepEqual(fixture.types.readType(program.interner, inferred.application.callee).calls, [endpoint.signature]);
  assert.deepEqual(constraints.evidence.find(evidence => evidence.value.component.value.node === typeNode.id).value.component,
    { kind: "body", value: { body: body.body, node: typeNode.id } });

  const solved = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(solved.kind, "completed");
  const publication = solved.value;
  const decisions = publication.solution.constraints.filter(row => row.decision.kind === "call");
  assert.equal(decisions.length, 2);
  for (const [index, { decision }] of decisions.entries()) {
    const { application } = decision;
    const captured = body.candidateLists[index].candidates[0];
    assert.deepEqual(application.advertised, endpoint);
    assert.deepEqual(application.api, endpoint);
    assert.deepEqual(application.bindings, captured.bindings.value);
    assert.equal(application.completion.signature, captured.appliedSignature.value);
    assert.equal(application.result, explicit);
  }
  const deps = { cuts: program.domain.sources.cuts, objectLiteralOfMethod: program.domain.sources.objectLiteralOfMethod, bodyOf: identity => program.domain.sources.bodies.get(identity) ?? null, types: program.interner, typeWork: program.base.declarations.typeWork, rules: program.inputs.inference.rules, nodeOf: program.domain.nodeOf,
    nominalOf: program.scopes.nominalOf, classDescriptionOf: program.classDescriptionOf, nativeMethodHoldingOf: null, bindingScopeOf: program.inputs.inference.bindingScopeOf,
    bindingOf: program.inputs.inference.bindingOf, typeOf: type => fixture.types.readType(program.interner, type),
    staticStorageOf: () => null,
    memberSelectionOf: () => assert.fail("This fixture has no selected accessor."),
    enumValueTypeOf: () => assert.fail("This fixture has no enum value occurrence."),
    signatureOf: signature => fixture.types.readSignature(program.interner, signature), checkerDiagnosticsOf: () => program.checked.checkerDiagnostics };
  const typed = wiring.elaborate.elaborate(deps, { instance: { body: body.body, bindings: { kind: "parametric" } },
    scope: program.descriptions.get(body.owner).generics, body, layoutAlias: null, typing: readyTyping(publication.constraints.constraints[0], publication.solution),
    nestedBodies: [], initializers: [] });
  assert.equal(typed.kind, "ok");
  const [ordinary, returned] = typed.value.root.statements.nodes;
  assert.equal(ordinary.expression.typeArguments.nodes[0].id, typeNode.id);
  assert.equal(ordinary.expression.typeArguments.nodes[0].tsonic.type, explicit);
  assert.equal(returned.expression.typeArguments, null);
  const moduleSource = program.checked.bodies.find(candidate => candidate.root.kind === "SourceFile");
  const moduleGroup = program.inputs.groups.find(candidate => candidate.bodies.includes(moduleSource.body));
  const moduleSolved = program.database.run(program.queries.solutionOf, moduleGroup.id);
  assert.equal(moduleSolved.kind, "completed");
  const moduleTyped = wiring.elaborate.elaborate(deps, { instance: { body: moduleSource.body, bindings: { kind: "parametric" } },
    scope: program.descriptions.get(moduleSource.owner).generics, body: moduleSource, layoutAlias: null,
    typing: readyTyping(moduleSolved.value.constraints.constraints[0], moduleSolved.value.solution), nestedBodies: [typed.value], initializers: [] });
  assert.equal(moduleTyped.kind, "ok");
  const { kind: role, node: declaration } = moduleTyped.value.root.statements.nodes[1];
  assert.equal(role, "ready-statement");
  assert.equal(declaration.body, null);
  assert.equal(declaration.tsonic.template, null);
  assert.equal(declaration.parameters.nodes[0].tsonic.local, null);
  assert.deepEqual(declaration.tsonic.signatures, [endpoint]);
  const typedByBody = new Map([moduleTyped.value, typed.value].map(entry => [entry.body, entry]));
  const scope = program.descriptions.get(body.owner).generics;
  const bindings = { kind: "instantiated", bindings: fixture.types.rigidBindings(scope) };
  const selected = wiring.elaborate.elaborate(deps, { instance: { body: body.body, bindings }, scope, body, layoutAlias: null,
    typing: readyTyping(publication.constraints.constraints[0], publication.solution, typed.value), nestedBodies: [], initializers: [] });
  assert.equal(selected.kind, "ok");
  const bodyOf = instance => instance.bindings.kind === "parametric" ? typedByBody.get(instance.body) ?? null
    : instance.body === body.body && fixture.types.artifactBindingsKey(instance.bindings) === fixture.types.artifactBindingsKey(bindings) ? selected.value : null;
  const lower = await import("../../packages/host/dist/pipeline/lower-mir-step.js");
  const irMir = await import("../../packages/host/dist/ir-mir/index.js");
  const run = { interner: program.interner, table, bodyOf, declarationOf: program.declarationOf,
    bodyOwner: identity => program.domain.bodyOf.get(identity)?.owner ?? null, selectedNativeFacts: program.snapshot.nativeFacts,
    defs: { completionSelector: insertFixtureType(fixture.types, program.interner, { kind: "primitive", primitive: "int32" }),
      exceptionStorage: insertFixtureType(fixture.types, program.interner, { kind: "intrinsic", intrinsic: "unknown" }) },
    lowering: { maximumRecords: 100000 }, verification: { maximumWork: 1000000 } };
  const unit = { request: { query: "mirBody", key: [body.body, fixture.types.artifactBindingsData(bindings)] }, position: { kind: "result" } };
  const lowered = wiring.lowerMir.lowerToMir(lower.lowerMirDeps(run, unit), selected.value, [], [selected.value.params.length]);
  assert.equal(lowered.kind, "ok");

  const applications = lowered.value.blocks.map(block => block.terminator).filter(terminator => terminator.kind === "call");
  assert.deepEqual(applications.map(terminator => terminator.callee.resolution.decision.completion.signature),
    decisions.map(row => row.decision.application.completion.signature));
  for (const terminator of applications) {
    assert.equal(terminator.callee.kind, "direct");
    assert.deepEqual(terminator.callee.resolution.decision.api, endpoint);
  }
});

test("an actual failed assignment read returns its original published diagnostic without solving a poisoned type", () => {
  const program = ready("export function store():boolean{const a:boolean=true;a=false;return a;}");
  const body = program.checked.tree.statements.nodes[0].tsonic.body;
  const group = program.inputs.groups.find(group => group.bodies.includes(body));
  assert.notEqual(group, undefined);
  const result = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(result.kind, "refused");
  assert.equal(result.diagnostics.length, 1);
  assert.equal(result.diagnostics[0], program.checked.checkerDiagnostics.find(diagnostic => diagnostic.code.number === 2588));
});

for (const annotation of ["boolean", null]) test(`real ${annotation ?? "inferred"} module initializer completes its own registered solution and selected execution`, async () => {
  const program = ready(`export function value(): boolean { return true; } export const flag${annotation === null ? "" : `: ${annotation}`} = false;`);
  const { types } = fixture;
  const records = new Map();
  for (const group of program.inputs.groups) {
    const answer = program.database.run(program.queries.solutionOf, group.id);
    assert.equal(answer.kind, "completed");
    assert.deepEqual(answer.diagnostics, []);
    for (const set of answer.value.constraints.constraints) records.set(set.body, { ...answer.value, constraints: set });
  }
  const typed = new Map();
  const deps = { cuts: program.domain.sources.cuts, objectLiteralOfMethod: program.domain.sources.objectLiteralOfMethod, bodyOf: identity => program.domain.sources.bodies.get(identity) ?? null, types: program.interner, typeWork: program.base.declarations.typeWork, rules: program.inputs.inference.rules, nodeOf: program.domain.nodeOf, bindingOf: program.inputs.inference.bindingOf,
    nominalOf: program.scopes.nominalOf, classDescriptionOf: program.classDescriptionOf, nativeMethodHoldingOf: null, bindingScopeOf: program.inputs.inference.bindingScopeOf,
    typeOf: type => types.readType(program.interner, type), signatureOf: signature => types.readSignature(program.interner, signature),
    staticStorageOf: () => null,
    memberSelectionOf: () => assert.fail("This fixture has no selected accessor."),
    enumValueTypeOf: () => assert.fail("This fixture has no enum value occurrence."),
    checkerDiagnosticsOf: () => program.checked.checkerDiagnostics };
  const elaborate = source => {
    const record = records.get(source.body);
    const result = wiring.elaborate.elaborate(deps, { instance: { body: source.body, bindings: { kind: "parametric" } },
      scope: program.descriptions.get(source.owner).generics, body: source, layoutAlias: null, typing: readyTyping(record.constraints, record.solution),
      nestedBodies: source.nestedBodies.map(nested => typed.get(nested)), initializers: [] });
    assert.equal(result.kind, "ok");
    typed.set(source.body, result.value);
    return result.value;
  };
  for (const body of program.checked.bodies.filter(body => body.root.kind !== "SourceFile")) elaborate(body);
  const moduleSource = program.checked.bodies.find(body => body.root.kind === "SourceFile");
  const moduleBody = elaborate(moduleSource);
  const variable = program.checked.tree.statements.nodes[1].declarationList.declarations.nodes[0];
  const initializer = program.domain.bodyOf.get(variable.tsonic.initializer);
  const template = typed.get(initializer.body);
  const scope = program.descriptions.get(initializer.owner).generics;
  assert.deepEqual(scope, { classParameters: [], methodParameters: [], capturedParameters: [], selfOwners: [] });
  const bindings = { kind: "instantiated", bindings: { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] } };
  const selected = wiring.elaborate.elaborate(deps, { instance: { body: initializer.body, bindings }, scope, body: initializer, layoutAlias: null,
    typing: readyTyping(records.get(initializer.body).constraints, records.get(initializer.body).solution, template),
    nestedBodies: [], initializers: [] });
  assert.equal(selected.kind, "ok");
  assert.equal(selected.value.root.id, variable.initializer.id);
  assert.equal(selected.value.root.kind, "FalseKeyword");
  assert.equal(types.readSignature(program.interner, selected.value.signature).result, selected.value.completion);
  const assembled = moduleBody.root.statements.nodes[1].node.declarationList.declarations.nodes[0];
  assert.equal(assembled.initializer === template.root, true);
  assert.equal(assembled.tsonic.initializer, selected.value.body);
  assert.equal(assembled.tsonic.storage, selected.value.completion);
  const selectedBodies = new Map([[initializer.body, selected.value]]);
  for (const source of program.checked.bodies) {
    if (selectedBodies.has(source.body)) continue;
    const actualScope = program.descriptions.get(source.owner).generics;
    assert.deepEqual(actualScope, { classParameters: [], methodParameters: [], capturedParameters: [], selfOwners: [] });
    const record = records.get(source.body);
    const replay = wiring.elaborate.elaborate(deps, { instance: { body: source.body, bindings }, scope: actualScope, body: source, layoutAlias: null,
      typing: readyTyping(record.constraints, record.solution, typed.get(source.body)),
      nestedBodies: source.nestedBodies.map(nested => selectedBodies.get(nested)), initializers: [] });
    assert.equal(replay.kind, "ok");
    selectedBodies.set(source.body, replay.value);
  }
  const selectedModule = selectedBodies.get(moduleSource.body);
  const selectedVariable = selectedModule.root.statements.nodes[1].node.declarationList.declarations.nodes[0];
  assert.equal(selectedVariable.initializer === selected.value.root, true);
  assert.equal(selectedVariable.tsonic.initializer, selected.value.body);
  assert.equal(types.artifactBindingsKey(selectedModule.bindings), types.artifactBindingsKey(selected.value.bindings));
  const bodyOf = instance => instance.bindings.kind === "parametric" ? typed.get(instance.body) ?? null
    : types.artifactBindingsKey(instance.bindings) === types.artifactBindingsKey(bindings) ? selectedBodies.get(instance.body) ?? null : null;
  const lower = await import("../../packages/host/dist/pipeline/lower-mir-step.js");
  const mir = await import("../../packages/host/dist/ir-mir/index.js");
  const run = { interner: program.interner, table: types.viewTypes(program.interner), selectedNativeFacts: program.snapshot.nativeFacts,
    defs: { completionSelector: insertFixtureType(types, program.interner, { kind: "primitive", primitive: "int32" }),
      exceptionStorage: insertFixtureType(types, program.interner, { kind: "intrinsic", intrinsic: "unknown" }) },
    lowering: { maximumRecords: 100000 }, verification: { maximumWork: 1000000 }, declarationOf: program.declarationOf,
    bodyOwner: body => program.domain.bodyOf.get(body)?.owner ?? null, bodyOf };
  const loweredBodies = new Map();
  for (const body of selectedBodies.values()) {
    const actualChildren = body.nestedBodies.map(nested => {
      const child = selectedBodies.get(nested);
      assert.equal(child !== undefined, true, "the selected child was genuinely elaborated and verified");
      return { instance: { body: child.body, bindings: child.bindings }, captures: child.captures, signature: child.signature, asynchronous: child.asynchronous };
    });
    const unit = { request: { query: "mirBody", key: [body.body, types.artifactBindingsData(body.bindings)] }, position: { kind: "result" } };
    const result = wiring.lowerMir.lowerToMir(lower.lowerMirDeps(run, unit), body, actualChildren, [body.params.length]);
    assert.equal(result.kind, "ok");
    assert.deepEqual(result.diagnostics, []);

    loweredBodies.set(body.body, result.value);
  }
  const moduleMir = loweredBodies.get(moduleSource.body);
  const initializerCalls = moduleMir.blocks.filter(block => block.terminator.kind === "call");
  assert.equal(initializerCalls.length, 1, "the initializer remains one separate executed body");
  assert.deepEqual(initializerCalls[0].terminator.callee, { kind: "body", instance: { body: selected.value.body, bindings },
    captures: selected.value.captures, completion: "immediate" });
  assert.equal(moduleMir.places.some(place => place.base.kind === "static" && place.base.definition === initializer.owner), true,
    "module storage belongs to the actual variable definition, not a fabricated local");
});

test("actual plain local assignment retains the RHS embedding and writable target without a fabricated operator decision", () => {
  const program = ready("export function store(a:boolean,b:boolean):boolean{a=true;return a;}");
  const body = program.checked.bodies.find(candidate => candidate.root.kind === "Block");
  const group = program.inputs.groups.find(candidate => candidate.bodies.includes(body.body));
  const completed = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(completed.kind, "completed");
  assert.equal(completed.diagnostics.length, 0);
  const constraints = completed.value.constraints.constraints.find(candidate => candidate.body === body.body);
  const checked = body.root.statements.nodes[0].expression;
  const flow = constraints.constraints.find(candidate => candidate.kind === "flow" && candidate.role === "assignment");
  assert.equal(flow.occurrence.node, checked.right.id);
  assert.equal(constraints.constraints.some(candidate => candidate.kind === "op" && candidate.occurrence.node === checked.id), false);
  const deps = { cuts: program.domain.sources.cuts, objectLiteralOfMethod: program.domain.sources.objectLiteralOfMethod, bodyOf: identity => program.domain.sources.bodies.get(identity) ?? null, types: program.interner, typeWork: program.base.declarations.typeWork, rules: program.inputs.inference.rules, nodeOf: program.domain.nodeOf,
    nominalOf: program.scopes.nominalOf, classDescriptionOf: program.classDescriptionOf, nativeMethodHoldingOf: null, bindingScopeOf: program.inputs.inference.bindingScopeOf,
    bindingOf: program.inputs.inference.bindingOf, typeOf: type => fixture.types.readType(program.interner, type),
    staticStorageOf: () => null,
    memberSelectionOf: () => assert.fail("This fixture has no selected accessor."),
    enumValueTypeOf: () => assert.fail("This fixture has no enum value occurrence."),
    signatureOf: signature => fixture.types.readSignature(program.interner, signature), checkerDiagnosticsOf: () => program.checked.checkerDiagnostics };
  const input = { instance: { body: body.body, bindings: { kind: "parametric" } }, scope: program.descriptions.get(body.owner).generics,
    body, layoutAlias: null, typing: readyTyping(constraints, completed.value.solution), nestedBodies: [], initializers: [] };
  const result = wiring.elaborate.elaborate(deps, input);
  assert.equal(result.kind, "ok");
  const actual = result.value.root.statements.nodes[0].expression;
  assert.equal(actual.tsonic.role, "assignment");
  assert.equal(actual.tsonic.calculation, null);
  assert.equal(actual.tsonic.selection, null);
  assert.equal(actual.tsonic.storage, result.value.locals[0].storage);
  assert.equal(actual.left.tsonic.role, "assignment-target");
  assert.equal("type" in actual.left.tsonic, false);
  assert.deepEqual(actual.left.tsonic.access, { kind: "write", storage: actual.tsonic.storage });
  assert.equal(actual.right.tsonic.convertedType, actual.tsonic.storage);
  assert.equal(actual.right.tsonic.conversion.kind, "convert");
  assert.equal(actual.right.tsonic.conversion.role, "assignment");
  const original = checked.left.tsonic;
  const pending = wiring.infer.constraintsOf(program.inputs.inference, group);
  assert.equal(pending.kind, "paused");
  const answers = pending.requests.map(request => {
    assert.equal(request.kind, "declaredSignatureOf");
    const answer = program.database.run(program.queries.declaredSignatureOf, request.request);
    assert.equal(answer.kind, "completed");
    return { kind: request.kind, value: answer.value };
  });
  const place = original.place.value;
  const foreign = program.checked.bodies.find(candidate => candidate.body !== body.body).body;
  for (const [changed, expected] of [
    [{ ...original, access: "read-write" }, /plain assignment without its checked writable root target/u],
    [{ ...original, place: { kind: "unavailable", reason: "not-provided", causes: [] } }, /plain assignment without its checked writable root target/u],
    [{ ...original, place: { kind: "available", value: { ...place, write: { kind: "available", value: null } } } }, /plain assignment without its checked writable root target/u],
    ...[{ ...original.resolution.local, body: foreign }, { ...original.resolution.local, local: original.resolution.local.local + 1 }]
      .map(local => [{ ...original, place: { kind: "available", value: { ...place,
        base: { kind: "root", resolution: { kind: "local", local } } } } }, /plain assignment without its checked writable root target/u]),
  ]) {
    checked.left.tsonic = changed;
    assert.throws(() => wiring.infer.resumeConstraintsOf(program.inputs.inference, pending.paused, answers),
      /actual qualified writable root storage/u);
    assert.throws(() => wiring.elaborate.elaborate(deps, input), expected);
  }
  checked.left.tsonic = original;
  const binary = checked.tsonic;
  const other = { body: body.body, local: body.params[1].local };
  for (const changed of [
    { ...place, base: { kind: "root", resolution: { kind: "local", local: other } } },
    { ...place, base: { kind: "root", resolution: { kind: "local", local: { ...other, body: foreign } } } },
    { ...place, base: { kind: "place", node: checked.left.id } },
    { ...place, step: { kind: "deref" } },
    { ...place, write: { kind: "available", value: null } },
    { ...place, write: { kind: "available", value: flow.from } },
    { ...place, write: { kind: "unavailable", reason: "not-provided", causes: [] } },
  ]) {
    checked.tsonic = { ...binary, target: { kind: "available", value: changed } };
    assert.throws(() => wiring.infer.resumeConstraintsOf(program.inputs.inference, pending.paused, answers),
      /actual writable root assignment target/u);
    assert.throws(() => wiring.elaborate.elaborate(deps, input), /plain assignment without its checked writable root target/u);
  }
  checked.tsonic = { ...binary, target: structuredClone(binary.target) };
  assert.equal(wiring.infer.resumeConstraintsOf(program.inputs.inference, pending.paused, answers).value.kind, "ok");
  assert.equal(wiring.elaborate.elaborate(deps, input).kind, "ok");
  checked.tsonic = binary;
  const generated = wiring.infer.resumeConstraintsOf({ ...program.inputs.inference,
    limits: { ...program.inputs.inference.limits, maximumVariablesPerGroup: 0 } }, pending.paused, answers);
  assert.equal(generated.kind, "done");
  assert.equal(generated.value.kind, "ok");
  assert.equal(generated.value.value.constraints.every(set => set.variables.length === 0), true);
  const retained = generated.value.value.constraints.find(set => set.body === body.body).constraints
    .find(candidate => candidate.kind === "flow" && candidate.role === "assignment");
  assert.deepEqual(retained, flow);
  assert.equal(wiring.elaborate.elaborate(deps, input).kind, "ok");
});

test("throwing an actual string formal retains the value channel without a return flow to never", async () => {
  const program = ready("export function escape(value:string):never{throw value;}");
  const body = program.checked.bodies.find(candidate => candidate.root.kind === "Block");
  const group = program.inputs.groups.find(candidate => candidate.bodies.includes(body.body));
  const completed = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(completed.kind, "completed");
  assert.equal(completed.diagnostics.length, 0);
  const constraints = completed.value.constraints.constraints.find(candidate => candidate.body === body.body);
  assert.deepEqual(constraints.variables, []);
  assert.deepEqual(constraints.constraints, []);
  const deps = { cuts: program.domain.sources.cuts, objectLiteralOfMethod: program.domain.sources.objectLiteralOfMethod, bodyOf: identity => program.domain.sources.bodies.get(identity) ?? null, types: program.interner, typeWork: program.base.declarations.typeWork, rules: program.inputs.inference.rules, nodeOf: program.domain.nodeOf,
    nominalOf: program.scopes.nominalOf, classDescriptionOf: program.classDescriptionOf, nativeMethodHoldingOf: null, bindingScopeOf: program.inputs.inference.bindingScopeOf,
    bindingOf: program.inputs.inference.bindingOf, typeOf: type => fixture.types.readType(program.interner, type),
    staticStorageOf: () => null,
    memberSelectionOf: () => assert.fail("This fixture has no selected accessor."),
    enumValueTypeOf: () => assert.fail("This fixture has no enum value occurrence."),
    signatureOf: signature => fixture.types.readSignature(program.interner, signature), checkerDiagnosticsOf: () => program.checked.checkerDiagnostics };
  const input = { instance: { body: body.body, bindings: { kind: "parametric" } }, scope: program.descriptions.get(body.owner).generics,
    body, layoutAlias: null, typing: readyTyping(constraints, completed.value.solution), nestedBodies: [], initializers: [] };
  const result = wiring.elaborate.elaborate(deps, input);
  assert.equal(result.kind, "ok");
  const statement = result.value.root.statements.nodes[0];
  const checked = body.root.statements.nodes[0];
  assert.equal(statement.kind, "ThrowStatement");
  assert.equal(statement.id, checked.id);
  assert.deepEqual(statement.origin, checked.origin);
  assert.equal(statement.tsonic, null);
  assert.equal(statement.expression.id, checked.expression.id);
  assert.deepEqual(statement.expression.tsonic.resolution, { kind: "local", local: result.value.params[0].tsonic.local });
  assert.deepEqual(fixture.types.readType(program.interner, statement.expression.tsonic.type), { kind: "string" });
  assert.equal(statement.expression.tsonic.convertedType, statement.expression.tsonic.type);
  assert.deepEqual(statement.expression.tsonic.conversion, { kind: "identity" });
  assert.deepEqual(fixture.types.readType(program.interner, result.value.completion), { kind: "intrinsic", intrinsic: "never" });
});

test("a numeric assignment with an already matching base retains one literal-fit flow at its authored destination", () => {
  const program = ready("export function value(): number { let local: number; ((local)) = ((1.25)); return local; }");
  const body = program.checked.bodies.find(row => row.root.kind === "Block");
  const node = body.root.statements.nodes[1].expression;
  const target = node.left.expression.expression;
  const group = program.inputs.groups.find(candidate => candidate.bodies.includes(body.body));
  const answer = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(answer.kind, "completed");
  assert.deepEqual(answer.diagnostics, []);
  const set = answer.value.constraints.constraints.find(candidate => candidate.body === body.body);
  assert.equal(set.constraints.some(row => row.kind === "literal"), false);
  const assignments = set.constraints.filter(row => row.kind === "flow" && row.role === "assignment");
  assert.equal(assignments.length, 1);
  const [assignment] = assignments;
  const source = fixture.types.readType(program.interner, assignment.from);
  const destination = fixture.types.readType(program.interner, assignment.to);
  assert.deepEqual(destination, { kind: "primitive", primitive: "float64" });
  assert.deepEqual(source, { kind: "literal", base: assignment.to,
    value: { kind: "number", value: { numerator: 5n, denominator: 4n, negativeZero: false } } });
  assert.deepEqual(assignment.occurrence, { body: body.body, node: node.right.id });
  const solved = answer.value.solution.constraints.find(row => row.constraint.body === body.body
    && row.constraint.index === set.constraints.indexOf(assignment));
  assert.deepEqual(solved.decision,
    { kind: "flow", embedding: { kind: "conversion", conversion: "literal-fit", check: { kind: "none" } } });
});

for (const [authored, annotation, kind, expected] of [
  ["true", "boolean", "boolean", true], ["false", "boolean", "boolean", false],
  ['""', "string", "string", ""], ['"a\\nΩ"', "string", "string", "a\nΩ"],
]) test(`real ${authored} return retains its literal type and actual annotation component through semantic rows and TIR`, async () => {
  const program = ready(`export function value(): ${annotation} { return ${authored}; }\n`);
  const { types } = fixture;
  const records = new Map();
  for (const group of program.inputs.groups) {
    const answer = program.database.run(program.queries.solutionOf, group.id);
    assert.equal(answer.kind, "completed");
    assert.equal(answer.diagnostics.length, 0);
    for (const set of answer.value.constraints.constraints) records.set(set.body, { ...answer.value, constraints: set });
  }
  const body = program.checked.bodies.find(body => body.root.kind === "Block");
  const owner = program.checked.tree.statements.nodes[0];
  const expression = body.root.statements.nodes[0].expression;
  const record = records.get(body.body);
  const [from, to] = record.constraints.evidence;
  const literal = types.readType(program.interner, from.value.type);
  assert.equal(literal.kind, "literal");
  assert.deepEqual(literal.value, { kind, value: expected });
  assert.equal(literal.base, to.value.type);
  assert.deepEqual(from.value.component, { kind: "body", value: { body: body.body, node: expression.id } });
  assert.deepEqual(to.value.component, { kind: "item", value: { owner: body.owner, node: owner.type.id } });
  assert.equal(program.domain.nodeOf(to.value.component) === owner.type, true);
  const embedding = record.solution.constraints[0].decision.embedding;
  assert.equal(embedding.kind, "conversion");
  assert.equal(embedding.conversion, "literal-fit");
  assert.deepEqual(embedding.check, { kind: "none" });
  const typed = new Map();
  const deps = { cuts: program.domain.sources.cuts, objectLiteralOfMethod: program.domain.sources.objectLiteralOfMethod, bodyOf: identity => program.domain.sources.bodies.get(identity) ?? null, types: program.interner, typeWork: program.base.declarations.typeWork, rules: program.inputs.inference.rules, nodeOf: program.domain.nodeOf, bindingOf: program.inputs.inference.bindingOf,
    nominalOf: program.scopes.nominalOf, classDescriptionOf: program.classDescriptionOf, nativeMethodHoldingOf: null, bindingScopeOf: program.inputs.inference.bindingScopeOf,
    typeOf: type => types.readType(program.interner, type), signatureOf: signature => types.readSignature(program.interner, signature),
    staticStorageOf: () => null,
    memberSelectionOf: () => assert.fail("This fixture has no selected accessor."),
    enumValueTypeOf: () => assert.fail("This fixture has no enum value occurrence."),
    checkerDiagnosticsOf: () => program.checked.checkerDiagnostics };
  const elaborate = body => {
    const record = records.get(body.body);
    const result = wiring.elaborate.elaborate(deps, { instance: { body: body.body, bindings: { kind: "parametric" } },
      scope: program.descriptions.get(body.owner).generics, body, layoutAlias: null, typing: readyTyping(record.constraints, record.solution),
      nestedBodies: body.nestedBodies.map(nested => typed.get(nested)), initializers: [] });
    assert.equal(result.kind, "ok");
    typed.set(body.body, result.value);
    return result.value;
  };
  const callable = elaborate(body);
  const moduleBody = program.checked.bodies.find(body => body.root.kind === "SourceFile");
  const module = elaborate(moduleBody);
  const selected = callable.root.statements.nodes[0].expression;
  assert.equal(selected.tsonic.type, from.value.type);
  assert.equal(selected.tsonic.convertedType, to.value.type);
  assert.equal(selected.tsonic.conversion.kind, "convert");
  assert.equal(selected.tsonic.conversion.operation.decision.operation.embedding === embedding, true);
  if (kind === "string") assert.equal(selected.tsonic.value, expected);
});


for (const [authored, annotation, expected] of [["true", "boolean", true], ["false", "boolean", false],
  ['""', "string", ""], ['"a\\nΩ"', "string", "a\nΩ"], ["null", null, null]])
test(`real ${annotation === null ? "inferred" : "annotated"} ${authored} default completes independently and the selected header reuses its one initializer expression`, async () => {
  const annotationText = annotation === null ? "" : `: ${annotation}`;
  const program = ready(`export function value(input${annotationText} = ${authored})${annotationText} { return input; }\n`);
  const { types } = fixture;
  const declared = program.database.run(program.queries.declaredSignatureOf, program.signature);
  assert.equal(declared.kind, "completed");
  const parameterType = declared.value.parameters[0].type;
  const records = new Map();
  for (const group of program.inputs.groups) {
    const answer = program.database.run(program.queries.solutionOf, group.id);
    assert.equal(answer.kind, "completed");
    assert.equal(answer.diagnostics.length, 0);
    assert.equal(answer.value.positions.every(position => position.error === null), true);
    for (const set of answer.value.constraints.constraints) records.set(set.body, { ...answer.value, constraints: set });
  }
  const owner = program.checked.tree.statements.nodes[0];
  const parameter = owner.parameters.nodes[0];
  const callableSource = program.checked.bodies.find(body => body.root.kind === "Block");
  const initializerSource = program.domain.bodyOf.get(parameter.tsonic.initializer);
  const initializerRecord = records.get(initializerSource.body);
  if (annotation === null) {
    assert.equal(parameter.type, null);
    assert.equal(initializerRecord.group.signatures.length, 1);
    assert.deepEqual(initializerRecord.group.signatures[0], { definition: callableSource.owner, part: { kind: "parameter-initializer", index: 0 } });
    assert.equal(initializerRecord.solution.variables.length, 1);
    assert.equal(initializerRecord.solution.variables[0].value.type, parameterType);
    assert.equal(initializerRecord.solution.variables[0].error, null);
    assert.deepEqual(types.readType(program.interner, parameterType), { kind: "intrinsic", intrinsic: "absence" });
    assert.equal(initializerRecord.solution.constraints[0].decision.embedding.kind, "identity");
  } else {
    assert.equal(initializerRecord.group.signatures.length, 0, "the explicit annotation has no fabricated inferred part");
    assert.deepEqual(initializerRecord.constraints.evidence[1].value.component,
      { kind: "item", value: { owner: initializerSource.owner, node: parameter.type.id } });
    assert.equal(initializerRecord.solution.variables.length, 0);
    assert.equal(initializerRecord.solution.constraints[0].decision.embedding.conversion, "literal-fit");
  }
  const typed = new Map();
  const deps = { cuts: program.domain.sources.cuts, objectLiteralOfMethod: program.domain.sources.objectLiteralOfMethod, bodyOf: identity => program.domain.sources.bodies.get(identity) ?? null, types: program.interner, typeWork: program.base.declarations.typeWork, rules: program.inputs.inference.rules, nodeOf: program.domain.nodeOf, bindingOf: program.inputs.inference.bindingOf,
    nominalOf: program.scopes.nominalOf, classDescriptionOf: program.classDescriptionOf, nativeMethodHoldingOf: null, bindingScopeOf: program.inputs.inference.bindingScopeOf,
    typeOf: type => types.readType(program.interner, type), signatureOf: signature => types.readSignature(program.interner, signature),
    staticStorageOf: () => null,
    memberSelectionOf: () => assert.fail("This fixture has no selected accessor."),
    enumValueTypeOf: () => assert.fail("This fixture has no enum value occurrence."),
    checkerDiagnosticsOf: () => program.checked.checkerDiagnostics };
  const inputOf = body => ({ instance: { body: body.body, bindings: { kind: "parametric" } },
    scope: program.descriptions.get(body.owner).generics, body, layoutAlias: null,
    typing: readyTyping(records.get(body.body).constraints, records.get(body.body).solution),
    nestedBodies: body.nestedBodies.map(nested => typed.get(nested)),
    initializers: body.params.filter(parameter => parameter.initializer !== null).map(parameter => typed.get(parameter.initializer)) });
  const elaborate = body => {
    const result = wiring.elaborate.elaborate(deps, inputOf(body));
    assert.equal(result.kind, "ok");
    typed.set(body.body, result.value);
    return result.value;
  };
  if (annotation === null) {
    const input = inputOf(initializerSource);
    const variable = input.typing.constraints.variables[0];
    for (const signature of [
      { ...variable.signature, part: { kind: "parameter-initializer", index: 1 } },
      { definition: initializerSource.owner, part: { kind: "return" } },
    ]) assert.throws(() => wiring.elaborate.elaborate(deps, { ...input,
      typing: { ...input.typing, constraints: { ...input.typing.constraints, variables: [{ ...variable, signature }] } } }), /inferred/u);
  }
  const initializer = elaborate(initializerSource);
  assert.equal(initializer.root.id, parameter.initializer.id);
  assert.equal(initializer.root.tsonic.convertedType, parameterType);
  assert.equal(types.readSignature(program.interner, initializer.signature).declaration, null);
  assert.equal(initializer.completion, parameterType);
  assert.throws(() => wiring.elaborate.elaborate(deps, { ...inputOf(callableSource), initializers: [] }), /exactly the actual selected/u);
  for (const wrong of [{ ...initializer, owner: callableSource.owner },
    { ...initializer, completion: insertFixtureType(types, program.interner, { kind: "intrinsic", intrinsic: "never" }) },
    { ...initializer, root: { ...initializer.root, id: callableSource.root.id } }])
    assert.throws(() => wiring.elaborate.elaborate(deps, { ...inputOf(callableSource), initializers: [wrong] }), /checked owner, expression and selected result/u);
  assert.throws(() => wiring.elaborate.elaborate(deps, { ...inputOf(callableSource), initializers: [initializer, initializer] }), /unique completed body/u);
  const callable = elaborate(callableSource);
  assert.equal(callable.params[0].initializer.kind, "ready-default");
  assert.equal(callable.params[0].initializer.root === initializer.root, true, "one initializer syntax node, never callable replay");
  assert.equal(callable.params[0].tsonic.initializer, initializer.body);
  assert.equal(callable.params[0].tsonic.role, "default");
  assert.equal("acceptsOmission" in callable.params[0].tsonic, false);
  const signature = types.readSignature(program.interner, callable.signature);
  assert.equal(signature.parameters[0].acceptsOmission, true);
  assert.equal(signature.parameters[0].initializer, initializer.body);
  const outer = elaborate(program.checked.bodies.find(body => body.root.kind === "SourceFile"));
  assert.equal(outer.root.statements.nodes[0].node.parameters.nodes[0] === callable.params[0], true);
  if (annotation === "string") assert.equal(initializer.root.tsonic.value, expected);
  const bindings = { kind: "instantiated", bindings: { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] } };
  for (const body of [initializerSource, callableSource]) {
    const scope = program.descriptions.get(body.owner).generics;
    assert.deepEqual([scope.classParameters.length, scope.methodParameters.length, scope.capturedParameters.length, scope.selfOwners.length], [0, 0, 0, 0]);
  }
  const select = (body, initializers) => {
    const actual = inputOf(body);
    const selected = wiring.elaborate.elaborate(deps, { ...actual,
      instance: { body: body.body, bindings }, typing: { ...actual.typing, template: typed.get(body.body) }, initializers });
    assert.equal(selected.kind, "ok");
    return selected.value;
  };
  const selectedInitializer = select(initializerSource, []);
  assert.equal(selectedInitializer.root === initializer.root, false, "selected default replays its own checked input, not the callable syntax");
  assert.throws(() => select(callableSource, [initializer]), /same actual bindings/u);
  const selectedCallable = select(callableSource, [selectedInitializer]);
  assert.equal(selectedCallable.params[0].initializer.kind, "ready-default");
  assert.equal(selectedCallable.params[0].initializer.root === selectedInitializer.root, true);
});

test("an actual null return completes its inferred declaration and selected body with the one native absence type", async () => {
  const program = ready("export function absent() { return (null); }\n");
  const { types } = fixture;
  const declared = program.database.run(program.queries.declaredSignatureOf, program.signature);
  assert.equal(declared.kind, "completed");
  assert.deepEqual(types.readType(program.interner, declared.value.result), { kind: "intrinsic", intrinsic: "absence" });
  assert.equal(declared.diagnostics.length, 0);
  const records = new Map();
  for (const group of program.inputs.groups) {
    const answer = program.database.run(program.queries.solutionOf, group.id);
    assert.equal(answer.kind, "completed");
    assert.equal(answer.diagnostics.length, 0);
    assert.equal(answer.value.positions.every(position => position.error === null), true);
    for (const set of answer.value.constraints.constraints) records.set(set.body, { ...answer.value, constraints: set });
  }
  const typed = new Map();
  const deps = { cuts: program.domain.sources.cuts, objectLiteralOfMethod: program.domain.sources.objectLiteralOfMethod, bodyOf: identity => program.domain.sources.bodies.get(identity) ?? null, types: program.interner, typeWork: program.base.declarations.typeWork, rules: program.inputs.inference.rules, nodeOf: program.domain.nodeOf, bindingOf: program.inputs.inference.bindingOf,
    nominalOf: program.scopes.nominalOf, classDescriptionOf: program.classDescriptionOf, nativeMethodHoldingOf: null, bindingScopeOf: program.inputs.inference.bindingScopeOf,
    typeOf: type => types.readType(program.interner, type), signatureOf: signature => types.readSignature(program.interner, signature),
    staticStorageOf: () => null,
    memberSelectionOf: () => assert.fail("This fixture has no selected accessor."),
    enumValueTypeOf: () => assert.fail("This fixture has no enum value occurrence."),
    checkerDiagnosticsOf: () => program.checked.checkerDiagnostics };
  const inputOf = body => ({ instance: { body: body.body, bindings: { kind: "parametric" } },
    scope: program.descriptions.get(body.owner).generics, body, layoutAlias: null,
    typing: readyTyping(records.get(body.body).constraints, records.get(body.body).solution),
    nestedBodies: body.nestedBodies.map(nested => typed.get(nested)), initializers: [] });
  const callableSource = program.checked.bodies.find(body => body.root.kind === "Block");
  const moduleSource = program.checked.bodies.find(body => body.root.kind === "SourceFile");
  const original = inputOf(callableSource);
  const variable = original.typing.constraints.variables.find(variable => variable.kind === "signature");
  assert.equal(variable.signature.part.kind, "return");
  for (const changed of [
    { ...original, typing: { ...original.typing, constraints: { ...original.typing.constraints, variables: [{ ...variable,
      signature: { ...variable.signature, definition: moduleSource.owner } }] } } },
    { ...original, typing: { ...original.typing, constraints: { ...original.typing.constraints, variables: [{ ...variable,
      signature: { ...variable.signature, part: { kind: "yield" } } }] } } },
    { ...original, typing: { ...original.typing, constraints: { ...original.typing.constraints, variables: [{ ...variable,
      occurrence: { ...variable.occurrence, node: callableSource.root.statements.nodes[0].id } }] } } },
    { ...original, typing: { ...original.typing, solution: { ...original.typing.solution, variables: [] } } },
  ]) assert.throws(() => wiring.elaborate.elaborate(deps, changed), /inferred|unfinalized/u);
  const foreign = insertFixtureType(types, program.interner, { kind: "open", group: records.get(moduleSource.body).group.id, variable: variable.id });
  assert.throws(() => wiring.elaborate.elaborate(deps, { ...original, typing: { ...original.typing, constraints: { ...original.typing.constraints,
    constraints: original.typing.constraints.constraints.map(constraint => ({ ...constraint, to: foreign })) } } }), /another group/u);
  for (const body of [callableSource, moduleSource]) {
    const answer = wiring.elaborate.elaborate(deps, inputOf(body));
    assert.equal(answer.kind, "ok");
    typed.set(body.body, answer.value);
  }
  const callable = typed.get(callableSource.body);
  assert.equal(callable.completion, declared.value.result);
  const returned = callable.root.statements.nodes[0].expression;
  assert.equal(returned.expression.kind, "NullKeyword");
  assert.equal(returned.expression.tsonic.type, declared.value.result);
  assert.equal(returned.expression.tsonic.convertedType, declared.value.result);
  const scope = program.descriptions.get(callable.owner).generics;
  assert.deepEqual([scope.classParameters, scope.methodParameters, scope.capturedParameters, scope.selfOwners], [[], [], [], []]);
  const bindings = { kind: "instantiated", bindings: { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] } };
  const selected = wiring.elaborate.elaborate(deps, { ...inputOf(callableSource),
    instance: { body: callable.body, bindings }, typing: { ...original.typing, template: callable } });
  assert.equal(selected.kind, "ok");
});

test("the production checked namespace retains exact body/item membership and declaration sources without global-node fallback", () => {
  const program = ready("export function add(a: number, b: number): number { return a + b; }\n");
  const views = checkedInputs.checkedSourceViews(program.base.declarations.modules);
  const module = program.checked;
  const body = module.bodies.find(body => body.root.kind === "Block");
  const outer = module.bodies.find(body => body.root.kind === "SourceFile");
  const definition = views.declarationSourceOf(body.owner);
  assert.equal(definition.kind, "item");
  assert.equal(definition.value.owner, body.owner);
  assert.equal(views.nodeOf(definition) === module.tree.statements.nodes[0], true);
  assert.equal(views.bodies.get(body.body) === body, true);
  assert.equal(views.nodeOf({ kind: "body", value: { body: body.body, node: body.root.id } }) === body.root, true);
  assert.equal(views.nodeOf({ kind: "body", value: { body: body.body, node: outer.root.id } }), null);
  assert.equal(views.nodeOf({ kind: "body", value: { body: outer.body, node: body.root.id } }), null);
  assert.equal(views.nodeOf({ kind: "item", value: { owner: body.owner, node: body.root.id } }), null);
  assert.equal(views.nodeOf({ kind: "item", value: { owner: outer.owner, node: definition.value.node } }), null);
  assert.equal(views.nodeOf({ kind: "body", value: { body: "missing", node: body.root.id } }), null);
  assert.equal(views.nodeOf({ kind: "item", value: { owner: "missing", node: definition.value.node } }), null);
  assert.equal(views.declarationSourceOf("missing"), null);
  assert.equal(views.localExists({ body: body.body, local: body.params[0].local }), true);
  assert.equal(views.localExists({ body: outer.body, local: body.params[0].local }), false);
  for (const local of [-1, -0, NaN, Infinity, 0.5, Number.MAX_SAFE_INTEGER + 1])
    assert.equal(views.localExists({ body: body.body, local }), false);
  for (const node of [-1, -0, NaN, Infinity, 0.5, Number.MAX_SAFE_INTEGER + 1])
    assert.equal(views.nodeOf({ kind: "body", value: { body: body.body, node } }), null);
  for (const [index, actual] of body.locals.entries())
    assert.equal(views.localExists({ body: body.body, local: index }), actual.id === index);
  const parameter = module.tree.statements.nodes[0].parameters.nodes[0];
  const parameterSource = views.declarationSourceOf(module.items.find(item => item.node === parameter.id).definition);
  assert.equal(views.nodeOf(parameterSource) === parameter, true);
  assert.equal(views.nodeOf({ kind: "body", value: { body: body.body, node: parameter.id } }) === parameter, true);
  assert.equal(views.nodeOf({ kind: "body", value: { body: outer.body, node: parameter.id } }), null);
  assert.equal(views.nodeOf({ kind: "body", value: { body: body.body, node: parameter.name.id } }) === parameter.name, true);
  assert.equal(views.nodeOf({ kind: "item", value: { owner: body.owner, node: parameter.id } }), null);
});

test("checked execution headers retain their genuine body/item join without absorbing the separately placed default", () => {
  const program = ready("export function value(argument: boolean = true): boolean { return argument; }\n");
  const modules = program.base.declarations.modules;
  const module = program.checked;
  const callable = module.tree.statements.nodes[0];
  const header = callable.parameters.nodes[0];
  const body = module.bodies.find(body => body.body === callable.tsonic.body);
  const child = module.bodies.find(body => body.body === header.tsonic.initializer);
  const views = checkedInputs.checkedSourceViews(modules);
  assert.equal(views.nodeOf({ kind: "body", value: { body: body.body, node: header.id } }) === header, true);
  assert.equal(views.nodeOf({ kind: "body", value: { body: child.body, node: child.root.id } }) === child.root, true);
  assert.equal(views.nodeOf({ kind: "body", value: { body: body.body, node: child.root.id } }), null);
  assert.equal(views.nodeOf({ kind: "body", value: { body: child.body, node: header.id } }), null);
  const local = body.locals[body.params[0].local];
  assert.equal(local.declaration.kind, "item");
  assert.equal(views.nodeOf(local.declaration) === header, true);
  for (const changes of [{ role: "binding" }, { declaration: { kind: "item", value: { owner: body.owner, node: header.id } } },
    { declaration: { kind: "item", value: { owner: local.declaration.value.owner, node: child.root.id } } }]) {
    const changed = { ...body, locals: body.locals.map(row => row === local ? { ...row, ...changes } : row) };
    assert.throws(() => checkedInputs.checkedSourceViews(modules.map(entry => ({ ...entry, module: { ...entry.module,
      bodies: entry.module.bodies.map(row => row === body ? changed : row) } }))), /checked parameter domain/u);
  }
});

test("the checked namespace rejects duplicated identities and foreign/extra syntax rows rather than publishing a partial source view", () => {
  const program = ready("export function add(a: number, b: number) { return a + b; }\n");
  const module = program.base.declarations.modules[0];
  assert.throws(() => checkedInputs.checkedSourceViews([module, module]), /unique body identities/u);
  assert.throws(() => checkedInputs.checkedSourceViews([{ ...module,
    module: { ...module.module, bodies: [...module.module.bodies, module.module.bodies[0]] } }]), /unique body identities/u);
  assert.throws(() => checkedInputs.checkedSourceViews([{ ...module,
    module: { ...module.module, items: [...module.module.items, module.module.items[0]] } }]), /unique identities/u);
  assert.throws(() => checkedInputs.checkedSourceViews([{ ...module, nodes: [...module.nodes, module.nodes[0]] }]), /outside its actual tree/u);
  assert.throws(() => checkedInputs.checkedSourceViews([{ ...module, nodes: module.nodes.map((node, index) => index === 0 ? { ...node } : node) }]), /actual dense canonical/u);
});

test("the actual annotated declaration row retains its typed request and a verified whole-group solution uses unmemoised placement", () => {
  const program = ready("export function add(a: number, b: number): number { return a + b; }\n");
  const signature = program.database.run(program.queries.declaredSignatureOf, program.signature);
  assert.equal(signature.kind, "completed");
  assert.equal(signature.diagnostics.length, 0);
  const scope = program.descriptions.get(program.signature.definition).generics;
  assert.deepEqual([scope.classParameters.length, scope.methodParameters.length, scope.capturedParameters.length, scope.selfOwners.length], [0, 0, 0, 0]);
  for (const group of program.inputs.groups) {
    const outcome = program.database.run(program.queries.solutionOf, group.id);
    assert.equal(outcome.kind, "completed");
    assert.equal(outcome.value.group === group, true);
    assert.equal(outcome.value.constraints.constraints.length, group.bodies.length);
    assert.equal(outcome.value.positions.every(position => position.error === null), true);
    assert.equal(program.database.errorOf({ request: { query: program.queries.solutionOf.name, key: group.id },
      position: { kind: "result" } }).kind, "completed");
  }
  const cached = program.database.run(program.queries.declaredSignatureOf, { ...program.signature });
  assert.equal(cached.kind, "completed");
  assert.equal(cached.value === signature.value, true);
  assert.deepEqual([...new Set(program.database.started.map(fact => fact.query))].sort(), ["declaredSignatureOf", "solutionOf"]);
});

test("a real omitted return demands its one canonical group and projects its actual verified completed variable", () => {
  const program = ready("export function add(a: number, b: number) { return a + b; }\n");
  const outcome = program.database.run(program.queries.declaredSignatureOf, program.signature);
  assert.equal(outcome.kind, "completed");
  assert.deepEqual(fixture.types.readType(program.interner, outcome.value.result), { kind: "primitive", primitive: "float64" });
  const group = program.inputs.groups.find(group => group.signatures.some(part => part.part.kind === "return"));
  const solved = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(solved.kind, "completed");
  const part = group.signatures.find(part => part.part.kind === "return");
  const unit = { query: program.queries.solutionOf.name, key: group.id };
  const projected = inferenceStep.projectInferredPart(unit, solved.value, { kind: "inferred-part", part }, program.database.errorOf);
  assert.equal(projected.type, outcome.value.result);
  assert.equal(projected.error, null);
  assert.deepEqual(projected.origin, { request: unit, position: { kind: "inference-variable", group: group.id, variable: 0 } });
  assert.equal(program.database.requests.some(event => event.from.query === "solutionOf"
    && event.query === "declaredSignatureOf" && fixture.ids.encodeKey(fixture.types.signatureRequestData(event.key)) === fixture.ids.encodeKey(fixture.types.signatureRequestData(program.signature))), false,
    "the current group never requests its own completed declaration");
});

test("real select default G1 completes before G2 and both declaration slots use the same projected origins", tester => {
  const program = ready("export function select(a: number, b = a) { return b; }\n");
  const initializer = program.inputs.groups.find(group => group.signatures.some(part => part.part.kind === "parameter-initializer"));
  const returned = program.inputs.groups.find(group => group.signatures.some(part => part.part.kind === "return"));
  const done = [];
  for (const name of ["solveGroup", "resumeSolveGroup"]) {
    const solve = wiring.infer[name];
    tester.mock.method(wiring.infer, name, (...args) => {
      const step = solve(...args);
      if (step.kind === "done" && step.value.kind === "ok") {
        const group = step.value.value.solution.group;
        if (group === returned.id) {
          assert.deepEqual(program.database.errorOf({ request: { query: "solutionOf", key: initializer.id },
            position: { kind: "result" } }), { kind: "completed", error: null });
        }
        done.push(group);
      }
      return step;
    });
  }
  const outcome = program.database.run(program.queries.declaredSignatureOf, program.signature);
  assert.equal(outcome.kind, "completed");
  assert.deepEqual(fixture.types.readType(program.interner, outcome.value.parameters[1].type), { kind: "primitive", primitive: "float64" });
  assert.equal(outcome.value.parameters[1].type, outcome.value.result);
  assert.deepEqual(done, [initializer.id, returned.id]);
  for (const group of [initializer, returned]) {
    const solved = program.database.run(program.queries.solutionOf, group.id);
    assert.equal(solved.kind, "completed");
    for (const part of group.signatures) {
      const answer = inferenceStep.projectInferredPart({ query: "solutionOf", key: group.id }, solved.value,
        { kind: "inferred-part", part }, program.database.errorOf);
      assert.equal(answer.error, null);
      assert.equal(program.database.errorOf(answer.origin).kind, "completed");
    }
  }
  assert.equal(program.database.count("solutionOf"), 2);
});

test("ready annotated recursive endpoints do not turn declared recursion into an active complete-key cycle", () => {
  const program = ready("export function first(value: number): number { return second(value); }\nfunction second(value: number): number { return first(value); }\n");
  for (const node of program.checked.tree.statements.nodes) {
    const endpoint = node.tsonic.signatures.find(endpoint => endpoint.role === "api-body");
    const result = program.database.run(program.queries.declaredSignatureOf, { definition: endpoint.declaration,
      endpoint: endpoint.role, ordinal: 0, bindings: { kind: "parametric" } });
    assert.equal(result.kind, "completed");
    assert.equal(result.diagnostics.length, 0);
  }
  assert.equal(program.database.requests.length, 0);
});

test("unknown partition ownership and malformed projection inputs never become a known-null part", () => {
  const program = ready("export function add(a: number, b: number) { return a + b; }\n");
  const group = program.inputs.groups.find(group => group.signatures.length !== 0);
  const outcome = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(outcome.kind, "completed");
  const request = { kind: "inferred-part", part: group.signatures[0] };
  const unit = { query: "solutionOf", key: group.id };
  assert.throws(() => inferenceStep.projectInferredPart({ ...unit, key: "another-group" }, outcome.value, request, program.database.errorOf), /actual completed solution group/u);
  assert.throws(() => inferenceStep.projectInferredPart(unit, outcome.value,
    { ...request, part: { ...request.part, part: { kind: "yield" } } }, program.database.errorOf), /actual owned signature variable/u);
  assert.throws(() => inferenceStep.projectInferredPart(unit, outcome.value, request, () => ({ kind: "uncomputed" })), /verified completed variable/u);
  assert.throws(() => inferenceStep.projectInferredPart(unit, outcome.value, request, () => ({ kind: "completed", error: { kind: "error", causes: [] } })), /original finalized error/u);
  assert.throws(() => program.database.run(program.queries.solutionOf, "unknown-group"), /absent from the ready checked partition/u);
  assert.throws(() => registration.createSourceSemanticQueries(program.base, { ...program.inputs, groups: [...program.inputs.groups, group] }), /each nonempty group once/u);
  assert.throws(() => registration.createSourceSemanticQueries(program.base, { ...program.inputs,
    groups: program.inputs.groups.map(candidate => candidate === group ? { ...candidate, bodies: [] } : candidate) }), /each nonempty group once/u);
});

test("the actual solution resource refusal retains its original diagnostic without a completed partial answer", () => {
  const program = ready("export function add(a: number, b: number) { return a + b; }\n");
  const inputs = { ...program.inputs, inference: { ...program.inputs.inference,
    limits: { ...LIMITS, maximumVariablesPerGroup: 0 } } };
  const { queries } = registration.createSourceSemanticQueries(program.base, inputs);
  const database = query.createDatabase(program.base, { maximumRecords: 65536 }, () => assert.fail("no cycle in this refusal case"));
  const group = inputs.groups.find(group => group.signatures.length !== 0);
  const result = database.run(queries.solutionOf, group.id);
  assert.equal(result.kind, "refused");
  assert.equal(result.diagnostics.length, 1);
  assert.equal(result.diagnostics[0].code.name, "TSONIC_COMPILER_RESOURCE_LIMIT");
  assert.equal(database.errorOf({ request: { query: queries.solutionOf.name, key: group.id }, position: { kind: "result" } }).kind, "refused");
  assert.equal(database.diagnostics()[0] === result.diagnostics[0], true);
});

test("actual demand witnesses retain checked source and borrow the real pause prefix only while unresolved", () => {
  const program = ready("export function select(a: number, b = a) { return b; }\n");
  const observe = (program, registered, key, samples) => {
    const data = registered.keyData(key);
    const context = { inputs: program.base, fact: { query: registered.name, key: data, encodedKey: fixture.ids.encodeKey(data) },
      errorOf: program.database.errorOf,
      get: (dependency, request, pending, resume) => ({ kind: "dependency",
        schedule: scheduler => scheduler.request(dependency, request, pending, resume) }) };
    let step = registered.compute(context, key);
    while (step.kind === "dependency") {
      let next;
      step.schedule({ request: (dependency, key, pending, resume) => {
        const witness = pending.witness;
        samples.push({ kind: witness.kind, source: witness.source, count: witness.ready.length,
          original: witness.kind === "declared-signature" ? witness.state.request : null,
          target: witness.target.kind });
        const actual = program.database.run(dependency, key);
        assert.equal(actual.kind, "completed");
        next = resume(actual.value);
      } });
      assert.equal(next !== undefined, true);
      step = next;
    }
    return step;
  };
  const signatures = [];
  const result = observe(program, program.queries.declaredSignatureOf, program.signature, signatures);
  assert.equal(result.kind, "ok");
  assert.deepEqual(signatures.map(sample => sample.count), [0, 1]);
  const source = program.domain.declarationSourceOf(program.signature.definition);
  assert.equal(signatures.every(sample => sample.original === program.signature), true);
  for (const sample of signatures) {
    assert.deepEqual(sample.source, source);
    assert.equal(sample.target, "inference-solution");
    assert.equal(program.domain.nodeOf(sample.source) !== null, true);
  }
  const other = ready("export function select(a: number, b = a) { return b; }\n");
  const group = other.inputs.groups.find(group => group.signatures.some(part => part.part.kind === "return"));
  const inference = [];
  assert.equal(observe(other, other.queries.solutionOf, group.id, inference).kind, "ok");
  assert.equal(inference.length, 1);
  assert.equal(inference[0].kind, "inference");
  assert.equal(inference[0].source.kind, "body");
  assert.equal(inference[0].source.value.body, group.bodies[0]);
  assert.equal(inference[0].source.value.node, other.domain.bodyOf.get(group.bodies[0]).root.id);
  assert.equal(inference[0].count, 0);
});

for (const annotation of [": {a:boolean; z:boolean}", ""]) test(`an actual object literal retains authored part order ${annotation ? "with" : "without"} contextual destination`, () => {
  const program = ready(`export function build(first:boolean,second:boolean)${annotation} { return {z:first,a:second}; }`);
  const body = program.checked.bodies.find(row => row.root.kind === "Block");
  const group = program.inputs.groups.find(row => row.bodies.includes(body.body));
  const prepare = () => {
    const pending = wiring.infer.constraintsOf(program.inputs.inference, group);
    if (pending.kind === "done") return pending.value;
    const answers = pending.requests.map(asked => {
      assert.equal(asked.kind, "declaredSignatureOf");
      const answer = program.database.run(program.queries.declaredSignatureOf, asked.request);
      assert.equal(answer.kind, "completed");
      return { kind: asked.kind, value: answer.value };
    });
    const generated = wiring.infer.resumeConstraintsOf(program.inputs.inference, pending.paused, answers);
    assert.equal(generated.kind, "done");
    return generated.value;
  };
  const literal = body.root.statements.nodes[0].expression;
  const { read, contextual } = literal.tsonic.value.views;
  assert.equal(read.kind, "available");
  assert.equal(contextual.kind, "available");
  assert.equal(contextual.value === null, annotation === "");
  const generated = prepare();
  assert.equal(generated.kind, "ok");
  const set = generated.value.constraints.find(row => row.body === body.body);
  const [construction, resultFlow] = set.constraints;
  const authored = literal.properties.nodes;
  const nodeRef = node => ({ body: body.body, node: node.id });
  assert.deepEqual(authored.map(property => property.name.text), ["z", "a"]);
  const slots = contextual.value === null ? [] : fixture.types.readType(program.interner, contextual.value).members;
  assert.deepEqual(construction, { kind: "construct-literal", occurrence: nodeRef(literal), construction: annotation ? "structural" : "object",
    parts: authored.map(property => ({ kind: "property", occurrence: nodeRef(property),
      key: property.tsonic.key.value, type: property.initializer.tsonic.value.views.read.value, destination: annotation
        ? { kind: "property", name: property.name.text, storage: slots.find(slot => slot.key.value === property.name.text).read } : null })),
    destination: contextual.value, result: read.value, inferredResult: null });
  assert.equal(resultFlow.kind, "flow");
  assert.equal(resultFlow.from, contextual.value ?? read.value);
  assert.deepEqual(set.evidence.slice(0, authored.length).map(row => row.value.component),
    authored.map(property => ({ kind: "body", value: nodeRef(property.initializer) })));

  const origins = authored[0].tsonic.origins;
  authored[0].tsonic.origins = authored[1].tsonic.origins;
  assert.throws(prepare, /its actual checked source property/u);
  authored[0].tsonic.origins = origins;
  assert.equal(prepare().kind, "ok");
});

test("an empty source object has a checked zero-part construction, not an empty callable", () => {
  const program = ready("export function build() { return {}; } export type Empty = {}; export interface Nominal {} export type Reference = Nominal;");
  const source = program.checked.bodies.find(body => body.root.kind === "Block");
  const literal = source.root.statements.nodes[0].expression;
  const checked = literal.tsonic.value.views;
  assert.equal(checked.read.kind, "available");
  const shape = { kind: "shape", calls: [], constructs: [], members: [], indexes: [] };
  assert.deepEqual(fixture.types.readType(program.interner, checked.read.value), shape);
  assert.deepEqual(checked.contextual, { kind: "available", value: null });
  const [, alias, declared, reference] = program.checked.tree.statements.nodes;
  assert.deepEqual(fixture.types.readType(program.interner, alias.type.tsonic.type.value), shape);
  const nominal = fixture.types.readType(program.interner, reference.type.tsonic.type.value);
  assert.equal(nominal.kind, "declared");
  assert.equal(nominal.definition, declared.tsonic.definition);
  const group = program.inputs.groups.find(row => row.bodies.includes(source.body));
  const generated = wiring.infer.constraintsOf(program.inputs.inference, group);
  assert.equal(generated.kind, "done");
  assert.equal(generated.value.kind, "ok");
  const set = generated.value.value.constraints.find(row => row.body === source.body);
  const occurrence = { body: source.body, node: literal.id };
  assert.deepEqual(set.constraints[0], { kind: "construct-literal", occurrence, construction: "object", parts: [], destination: null,
    result: checked.read.value, inferredResult: null });
  assert.equal(set.evidence[0].value.type, checked.read.value);
  assert.deepEqual(set.evidence[0].value.component, { kind: "body", value: occurrence });

});

const nativeInt32Input = (sourceText, selected, entries) => buildNativeInt32Input(fixture, sourceText, selected, entries);

test("checked primitive annotations retain their selected provider carrier, not the shared checker number", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const sourceText = `
type int32 = number;
export type Qualified = Native;
export type Shadowed = int32;
export type Ordinary = number;
export type Bracketed = Native[];
export type Named = Array<Native>;
export type Optional = Native | undefined;
export function identity(value: Native): Native { return value; }`;
  for (const selected of [true, false]) {
    const inputs = await nativeInt32Input(sourceText, selected);
    const captured = captureSourceBarrier(inputs);
    assert.equal(captured.kind, "ok");
    const checked = captured.value.modules.find(row => row.module.module === inputs.snapshot.entryPoint).module;
    assert.deepEqual(checked.checkerDiagnostics, []);
    const [, qualified, shadowed, ordinary, bracketed, named, optional] = checked.tree.statements.nodes.filter(node => node.kind === "TypeAliasDeclaration");
    const carrier = declaration => {
      const answer = declaration.type.tsonic.type;
      assert.equal(answer.kind, "available");
      return fixture.types.readType(captured.value.types, answer.value);
    };
    assert.deepEqual([carrier(qualified), carrier(shadowed), carrier(ordinary)],
      [selected ? "int32" : "float64", "float64", "float64"].map(primitive => ({ kind: "primitive", primitive })));
    for (const declaration of [bracketed, named, optional]) {
      const term = carrier(declaration);
      assert.equal(term.kind, declaration === optional ? "optional" : "array");
      const element = fixture.types.readType(captured.value.types, term.kind === "optional" ? term.value : term.element);
      assert.deepEqual(element, carrier(qualified));
    }
    const identity = checked.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration");
    const endpoint = identity.tsonic.signatures.find(row => row.role === "api-body");
    const signature = fixture.types.readSignature(captured.value.types, endpoint.signature);
    assert.equal(signature.result, identity.type.tsonic.type.value);
    assert.equal(signature.parameters[0].type, identity.parameters.nodes[0].type.tsonic.type.value);
    assert.deepEqual(fixture.types.readType(captured.value.types, signature.result), carrier(qualified));
  }
});

test("native tuple construction materializes exact integer constants without a floating conversion", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const pair = value => `export function pair(): [Native, Native] { return [${value}, 2]; }`;
  const input = await nativeInt32Input(pair("2147483647"), true, ["pair"]);
  const program = analyzeHostProgram(input);
  assert.equal(program.kind, "ok");
  const chapter = program.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.root.kind === "Block"
    && row.tir.root.statements.nodes[0]?.expression?.kind === "ArrayLiteralExpression");
  assert.ok(body);
  const statements = body.mir.blocks.flatMap(block => block.statements);
  assert.equal(statements.some(row => row.kind === "assign" && row.value.kind === "convert"), false);
  const aggregate = statements.find(row => row.kind === "assign" && row.value.kind === "aggregate");
  assert.equal(aggregate.value.aggregate.kind, "tuple");
  const integers = aggregate.value.aggregate.elements.map(operand => {
    assert.equal(operand.kind, "constant");
    const { type, value } = body.mir.constants[operand.constant];
    assert.deepEqual(program.value.index.types.terms[type], { kind: "primitive", primitive: "int32" });
    assert.equal(value.kind, "literal");
    assert.equal(value.value.kind, "number");
    assert.equal(value.value.value.denominator, 1n);
    return value.value.value.numerator;
  });
  assert.deepEqual(integers, [2147483647n, 2n]);
  for (const value of ["2147483648", "1.5"]) {
    const refused = analyzeHostProgram(await nativeInt32Input(pair(value), true, ["pair"]));
    assert.equal(refused.kind, "refused", value);
    assert.deepEqual(refused.diagnostics.map(row => row.code.rendered), ["TSONIC_CONSTRUCTION_PART_FIT"]);
  }
});

test("a primitive-only registration preserves the ordinary object binding and its default", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = await nativeInt32Input(`
export function select(o: { flag?: boolean }): boolean {
  const { flag = false } = o;
  return flag;
}`, true, ["select"]);
  const program = analyzeHostProgram(input);
  assert.equal(program.kind, "ok");
  const chapter = program.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.root.kind === "Block"
    && row.tir.root.statements.nodes[0]?.kind === "VariableStatement");
  assert.ok(selected);
  const { mir } = selected;
  assert.equal(mir.places.filter(row => row.base.kind === "place" && row.base.projection.kind === "field").length, 1);
  assert.equal(mir.blocks.filter(row => row.terminator.kind === "absence-test").length, 1);
  assert.equal(mir.blocks.filter(row => row.terminator.kind === "call" && row.terminator.callee.kind === "body").length, 1);
});

test("a native object binding preserves the field carrier on both the present and default edges", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = await nativeInt32Input(`
export function select(o: { a: Native; plain: number; b?: Native }): Native {
  const { a, plain, b: chosen = 3 } = o;
  return chosen;
}`, true, ["select"]);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok");
  const { index, modules } = result.value;
  const chapter = modules.find(row => row.module === input.snapshot.entryPoint);
  const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.root.kind === "Block"
    && row.tir.root.statements.nodes[0]?.kind === "VariableStatement");
  assert.ok(selected);
  const { tir, mir } = selected;
  const [required, plain, optional] = tir.root.statements.nodes[0].declarationList.declarations.nodes[0].name.elements.nodes;
  assert.equal(required.tsonic.field.decision.read, required.tsonic.storage);
  assert.equal(optional.tsonic.field.decision.key.value, "b");
  assert.equal(optional.name.text, "chosen");
  const integer = optional.tsonic.storage;
  assert.deepEqual(index.types.terms[integer], { kind: "primitive", primitive: "int32" });
  assert.equal(required.tsonic.storage, integer);
  assert.deepEqual(index.types.terms[plain.tsonic.storage], { kind: "primitive", primitive: "float64" });
  assert.equal(optional.tsonic.present, integer);
  assert.deepEqual(index.types.terms[optional.tsonic.field.decision.read], { kind: "optional", value: integer });
  const block = mir.blocks.find(row => row.terminator.kind === "absence-test" && row.terminator.tir.node === optional.id);
  assert.ok(block);
  const dispatch = block.terminator;
  assert.equal(dispatch.operand.kind, "place");
  assert.equal(mir.places[dispatch.operand.place].storage, optional.tsonic.field.decision.read);
  const snapshot = block.statements.find(row => row.kind === "assign" && row.place === dispatch.operand.place);
  assert.ok(snapshot);
  assert.equal(snapshot.value.kind, "use");
  assert.equal(snapshot.value.operand.kind, "place");
  const field = mir.places[snapshot.value.operand.place].base;
  assert.equal(field.kind, "place");
  assert.equal(field.projection.kind, "field");
  assert.deepEqual(field.projection.member.decision.key, optional.tsonic.field.decision.key);
  const call = mir.blocks[dispatch.absent].terminator;
  assert.equal(call.kind, "call");
  assert.equal(call.callee.instance.body, optional.tsonic.initializer);
  const present = mir.blocks[dispatch.present].statements[0];
  assert.equal(present.kind, "assign");
  assert.equal(present.place, call.destination);
  const initializer = chapter.bodies.find(row => row.kind === "selected" && row.tir.body === call.callee.instance.body);
  assert.ok(initializer);
  assert.equal(initializer.tir.completion, integer);
  assert.equal(initializer.mir.constants.some(row => row.type === integer && row.value.kind === "literal"
    && row.value.value.kind === "number" && row.value.value.value.numerator === 3n), true);
  assert.equal([...mir.blocks, ...initializer.mir.blocks].some(block => block.statements
    .some(row => row.kind === "assign" && row.value.kind === "convert")), false);
});

test("tuple binding carries only the selected native slots into their own leaf storage", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = await nativeInt32Input(`
function pair(): [Native, number] { return [1, 2]; }
export function direct(): Native {
  const [native, ordinary] = pair();
  return native;
}
export function nested(value: [number, [Native, number]]): Native {
  const [, [native, ordinary]]: [number, [Native, number]] = value;
  return native;
}`, true, ["direct", "nested"]);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok");
  const { index, modules } = result.value;
  const chapter = modules.find(row => row.module === input.snapshot.entryPoint);
  const bodies = chapter.bodies.filter(row => row.kind === "selected" && row.tir.root.kind === "Block"
    && row.tir.root.statements.nodes[0]?.kind === "VariableStatement");
  assert.equal(bodies.length, 2);
  for (const { tir, mir } of bodies) {
    const declaration = tir.root.statements.nodes[0].declarationList.declarations.nodes[0];
    const [first, second] = declaration.name.elements.nodes;
    const [native, ordinary] = first.name === null ? second.name.elements.nodes : [first, second];
    assert.deepEqual([native, ordinary].map(row => [row.name.text, index.types.terms[row.tsonic.storage]]), [
      ["native", { kind: "primitive", primitive: "int32" }],
      ["ordinary", { kind: "primitive", primitive: "float64" }],
    ]);
    assert.equal(mir.blocks.some(block => block.statements.some(row => row.kind === "assign" && row.value.kind === "convert")), false);
  }
});

test("written array context retains its own native element without rewriting the checker read", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = await nativeInt32Input(`
export function ranged(source: Native[], value: Native): void {
  const inferred = [0, ...source, value];
  const selected: Native[] = [0, ...source, value];
  const ordinary: number[] = [0, ...source, value];
}`, true);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const { types, modules } = captured.value;
  const chapter = modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const callable = chapter.tree.statements.nodes.find(row => row.kind === "FunctionDeclaration");
  const element = answer => {
    assert.equal(answer.kind, "available");
    if (answer.value === null) return null;
    const term = fixture.types.readType(types, answer.value);
    assert.equal(term.kind, "array");
    return fixture.types.readType(types, term.element).primitive;
  };
  const results = callable.body.statements.nodes.map(statement => {
    const declaration = statement.declarationList.declarations.nodes[0];
    const { read, contextual } = declaration.initializer.tsonic.value.views;
    return [declaration.name.text, element(read), element(contextual), element(declaration.tsonic.declaredType)];
  });
  assert.deepEqual(results, [
    ["inferred", "float64", null, null],
    ["selected", "float64", "int32", "int32"],
    ["ordinary", "float64", "float64", "float64"],
  ]);
});

test("inferred array construction retains its exact spread operand and authored scalar order", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `export function build(xs: boolean[], value: boolean): boolean {
    const all = [false, ...xs, value];
    return value;
  }`);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const { types, modules } = captured.value;
  const checked = modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const callable = checked.tree.statements.nodes[0];
  const declaration = callable.body.statements.nodes[0].declarationList.declarations.nodes[0];
  const literal = declaration.initializer;
  assert.equal(literal.kind, "ArrayLiteralExpression");
  assert.deepEqual(literal.tsonic.value.views.contextual, { kind: "available", value: null });
  const bodies = new Set(checked.bodies.filter(row => row.root === literal || row.root === callable.body).map(row => row.body));
  const start = wiring.infer.constraintsOf;
  const resume = wiring.infer.resumeConstraintsOf;
  const observed = new Error("observed the authored array constraint before selection");
  let construction = null;
  function observe(generated) {
    if (generated.kind !== "done" || generated.value.kind !== "ok") return generated;
    for (const set of generated.value.value.constraints) {
      if (!bodies.has(set.body)) continue;
      const match = set.constraints.find(row => row.kind === "construct-literal" && row.occurrence.node === literal.id);
      if (match !== undefined) {
        construction = match;
        throw observed;
      }
    }
    return generated;
  }
  try {
    wiring.infer.constraintsOf = (...args) => observe(start(...args));
    wiring.infer.resumeConstraintsOf = (...args) => observe(resume(...args));
    assert.throws(() => typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow)), error => error === observed);
  } finally {
    wiring.infer.constraintsOf = start;
    wiring.infer.resumeConstraintsOf = resume;
  }
  const [first, spread, last] = literal.elements.nodes;
  assert.equal(spread.kind, "SpreadElement");
  assert.ok(construction);
  assert.equal(construction.construction, "array");
  assert.equal(construction.result, literal.tsonic.value.views.read.value);
  assert.equal(construction.destination, null);
  const inferred = fixture.types.readType(types, construction.inferredResult);
  assert.equal(inferred.kind, "open");
  assert.notEqual(construction.inferredResult, construction.result);
  assert.deepEqual(construction.parts.map(row => [row.kind, row.occurrence]),
    [["element", first], ["spread", spread.expression], ["element", last]]
      .map(([role, operand]) => [role, { body: construction.occurrence.body, node: operand.id }]));
  assert.equal(fixture.types.readType(types, construction.parts[1].type).kind, "array");
});

test("native range construction has one inferred or contextual carrier and an ordered verified Typed plan", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const run = async (annotation, expression, grant = true) => {
    const source = `export function ranged(xs: Native[], value: Native): Native {
  const all${annotation} = ${expression};
  return all.length;
}`;
    const input = await nativeInt32Input(source, true, ["ranged"]);
    const original = input.snapshot.nativeFacts;
    const native = { ...original,
      arrayConstruction: grant ? { kind: "exact-length", extentFailure: "abort", rangeCopy: "contiguous" } : null,
      arrayExtents: original.arrayExtents.map(row => row.carrier === "array" ? { ...row, result: "int32" } : row),
    };
    const selected = { ...input, snapshot: { ...input.snapshot, nativeFacts: native } };
    const checked = captureSourceBarrier(selected);
    assert.equal(checked.kind, "ok");
    const typed = typeSourceBarrier(selected, checked.value, createAccount(selected.limits.dataflow));
    return { typed, checked: checked.value, module: input.snapshot.entryPoint, native };
  };
  for (const annotation of ["", ": Native[]"]) {
    const { typed, checked, module, native } = await run(annotation, "[0, ...xs, value]");
    assert.deepEqual(typed.diagnostics, []);
    assert.equal(typed.kind, "ok");
    const owner = typed.value.modules.get(module);
    const body = owner.bodies.find(row => row.root.kind === "ArrayLiteralExpression" && row.bindings.kind === "instantiated");
    assert.ok(body);
    const plan = body.root.tsonic.construction.decision.decision;
    const table = fixture.types.viewTypes(checked.types);
    const result = table.terms[plan.result];
    assert.equal(result.kind, "array");
    assert.deepEqual(table.terms[result.element], { kind: "primitive", primitive: "int32" });
    assert.deepEqual([plan.operation.kind, plan.execution.kind, plan.operation.extent, plan.operation.holding,
      plan.operation.extentFailure, plan.operation.allocationFailure],
    ["exact-array-construction", "array-initialization", "int32", "by-reference", "abort", "unwind"]);
    const [first, range, last] = body.root.elements.nodes;
    assert.deepEqual(plan.operation.parts.map(row => [row.kind, row.source.body, row.source.node]),
      [["element", body.body, first.id], ["spread", body.body, range.expression.id], ["element", body.body, last.id]]);
    assert.equal(range.tsonic.role, "native-array-range");
    assert.equal(plan.operands[1], range.expression.tsonic.convertedType);
    assert.deepEqual([plan.operands[0], plan.operands[2]], [result.element, result.element]);
    assert.deepEqual(plan.operation.parts.map(row => row.embedding?.kind ?? null), ["conversion", null, "identity"]);
    const source = typed.value.sourceNodeOf({ kind: "body", value: { body: body.body, node: body.root.id } });
    assert.equal(source.kind, "ArrayLiteralExpression");
    assert.deepEqual(source.elements.nodes.map(node => node.kind === "SpreadElement" ? node.expression.id : node.id),
      plan.operation.parts.map(part => part.source.node));
  }
  for (const [annotation, expression, grant, expected] of [
    ["", "[0, ...xs, value]", false, "does not supply exact-length"],
    [": number[]", "[0, ...xs, value]", true, "must have identical element storage"],
    ["", "[...xs, ...xs]", true, "at most one reached native array range"],
  ]) {
    const { typed } = await run(annotation, expression, grant);
    assert.equal(typed.kind, "refused");
    assert.equal(Object.hasOwn(typed, "value"), false);
    assert.equal(typed.diagnostics[0].code.rendered, "TSONIC_ARRAY_CONSTRUCTION");
    assert.ok(typed.diagnostics[0].message.includes(expected));
  }
});

test("a checked binding default completes against its actual named storage without an enclosing signature request", () => {
  const program = ready(`export function start(first: boolean, source: { field?: boolean }): boolean {
    const { field = !first } = source;
    return field;
  }`);
  const callable = program.checked.tree.statements.nodes[0];
  const [binding] = callable.body.statements.nodes[0].declarationList.declarations.nodes[0].name.elements.nodes;
  const body = program.checked.bodies.find(row => row.root === binding.initializer);
  const group = program.inputs.groups.find(row => row.bodies.includes(body.body));
  assert.deepEqual(group.bodies, [body.body]);
  const deps = program.inputs.inference;
  const generated = wiring.infer.constraintsOf(deps, group);
  assert.equal(generated.kind, "done");
  assert.equal(generated.value.kind, "ok");
  const occurrence = { body: body.body, node: binding.initializer.id };
  const [set] = generated.value.value.constraints;
  const fit = set.constraints.find(row => row.kind === "flow");
  assert.equal(fit.role, "initialization");
  assert.deepEqual(fit.occurrence, occurrence);
  assert.equal(fit.to, binding.tsonic.declaredType.value);
  assert.deepEqual(set.evidence.at(-1).value.component, { kind: "item", value: { owner: body.owner, node: binding.id } });
  const answer = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(answer.kind, "completed", JSON.stringify(answer.diagnostics));
  assert.deepEqual(answer.diagnostics, []);
  assert.equal(answer.value.solution.bodies[0].completion, fit.to);
});

test("object binding reads the actual ordered members and keeps optional absence distinct from the present fit", async () => {
  const { checkedSourceBindingFieldOf } = await import("../../packages/host/dist/ir-hir/index.js");
  const program = ready(`export function start(source: { first: boolean; second?: boolean }): boolean {
    const { first: left, second = !left } = source;
    return second;
  }`);
  const callable = program.checked.tree.statements.nodes[0];
  const decl = callable.body.statements.nodes[0].declarationList.declarations.nodes[0];
  const body = program.checked.bodies.find(row => row.root === callable.body);
  const group = program.inputs.groups.find(row => row.bodies.includes(body.body));
  const result = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(result.kind, "completed", JSON.stringify(result.diagnostics));
  assert.deepEqual(result.diagnostics, []);
  const set = result.value.constraints.constraints.find(row => row.body === body.body);
  const slots = set.constraints.flatMap((constraint, index) => constraint.kind === "member" ? [{ constraint, index }] : []);
  assert.deepEqual(slots.map(row => row.constraint.key.value), ["first", "second"]);
  const [first, second] = slots;
  for (const [position, { constraint, index }] of slots.entries()) {
    const element = decl.name.elements.nodes[position];
    assert.deepEqual(constraint.occurrence, { body: body.body, node: element.id });
    assert.equal(constraint.receiver, decl.initializer.tsonic.value.views.read.value);
    const solved = result.value.solution.constraints.find(row => row.constraint.body === body.body && row.constraint.index === index).decision;
    assert.equal(solved.kind, "member");
    assert.equal(solved.member.read, constraint.result);
    assert.equal(solved.member.primary, constraint.origins[0].declaration);
    assert.equal(solved.refinement, null);
    const read = fixture.types.readType(program.interner, solved.member.read);
    assert.equal(read.kind, position === 0 ? "primitive" : "optional");
    const fit = set.constraints[index + 1];
    assert.equal(fit.kind, "flow");
    const input = read.kind === "optional" ? fixture.types.optionalValueDomainOf(read, type => fixture.types.readType(program.interner, type), () => true).present
      : solved.member.read;
    assert.equal(fit.from, input);
    assert.equal(fit.to, element.tsonic.declaredType.value);
  }
  const check = (element, key, field, admit = () => true) => checkedSourceBindingFieldOf(body, element, key, field, {
    bodyOf: program.inputs.inference.hirBody, nodeOf: program.domain.nodeOf, itemOf: program.inputs.inference.itemOf,
    bindingOf: program.inputs.inference.bindingOf,
    typeOf: type => fixture.types.readType(program.interner, type), admit,
  });
  const right = decl.name.elements.nodes[1];
  assert.equal(check(right, second.constraint.key, second.constraint.origins[0].declaration)?.field, second.constraint.origins[0].declaration);
  assert.equal(check(right, second.constraint.key, first.constraint.origins[0].declaration), null);
  assert.equal(check(right, first.constraint.key, first.constraint.origins[0].declaration), null);
  assert.equal(check(right, second.constraint.key, second.constraint.origins[0].declaration, () => false), null);
});

test("an absence write uses its actual checked ordinary reference field", () => {
  const program = ready("export function clear(record: { field: { value: boolean } | null }): void { record.field = null; }");
  const body = program.checked.bodies.find(candidate => candidate.root.kind === "Block");
  const assignment = body.root.statements.nodes[0].expression;
  const target = assignment.left;
  const group = program.inputs.groups.find(candidate => candidate.bodies.includes(body.body));
  const input = program.inputs.inference;
  const readType = type => fixture.types.readType(program.interner, type);
  const prove = (access, typeOf = readType, admit = () => true, nodeOf = program.domain.nodeOf) =>
    fixture.hir.checkedSourceObjectFieldsOf(body, { bodyOf: input.hirBody, nodeOf, itemOf: input.itemOf, bindingOf: input.bindingOf, typeOf, admit }).field(access);
  const proof = prove(target);
  assert.ok(proof);
  const occurrence = node => ({ kind: "body", value: { body: body.body, node: node.id } });
  assert.deepEqual(proof.occurrence, occurrence(target).value);
  assert.equal(proof.field, target.tsonic.origins.value[0].declaration);
  const { presence } = proof;
  assert.ok(presence);
  assert.equal(presence.storage, target.tsonic.place.value.write.value);
  assert.equal(readType(presence.storage).value, presence.present);
  assert.equal(readType(presence.present).kind, "shape");
  assert.equal(prove({ ...target }), null, "a lookalike occurrence cannot supply the source witness");
  assert.equal(prove(target, type => type === presence.present ? readType(presence.storage) : readType(type))?.presence, null);
  assert.equal(prove(target, () => assert.fail("an unadmitted field cannot read Types"), () => false,
    () => assert.fail("an unadmitted field cannot read source")), null);
  const solved = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(solved.kind, "completed");
  assert.deepEqual(solved.diagnostics, []);
  const set = solved.value.constraints.constraints.find(row => row.body === body.body);
  const index = set.constraints.findIndex(row => row.kind === "flow" && row.occurrence.node === assignment.right.id);
  assert.ok(index >= 0);
  assert.equal(set.constraints[index].to, presence.storage);
  const decision = solved.value.solution.constraints.find(row => row.constraint.body === body.body && row.constraint.index === index);
  assert.deepEqual(decision.decision,
    { kind: "flow", embedding: { kind: "conversion", conversion: "absence", transport: "value", check: { kind: "none" } } });
});

test("nested field selection borrows its actual checked predecessor and never crosses a same-named member", () => {
  const program = ready(`
    export function read(first: { child: { value: boolean } }, other: { child: { value: boolean } }): boolean {
      return (first.child).value;
    }
  `);
  const body = program.checked.bodies.find(candidate => candidate.root.kind === "Block");
  const statement = body.root.statements.nodes[0];
  const access = statement.expression;
  const receiver = access.expression.expression;
  const root = receiver.expression.tsonic.resolution.local;
  const expectedParent = receiver.tsonic.origins.value[0].declaration;
  const expectedField = access.tsonic.origins.value[0].declaration;
  const typeOf = type => fixture.types.readType(program.interner, type);
  const { itemOf } = program.inputs.inference;
  const requests = [];
  const paid = [];
  let beforeLeaf = -1;
  const readers = { bodyOf: program.inputs.inference.hirBody, nodeOf: program.domain.nodeOf, bindingOf: program.inputs.inference.bindingOf, typeOf };
  const fields = fixture.hir.checkedSourceObjectFieldsOf(body, {
    ...readers, itemOf: definition => {
      if (definition === expectedField) beforeLeaf = paid.length - 1;
      requests.push(definition);
      return itemOf(definition);
    }, admit: (work, records) => {
      paid.push([work, records]);
      return true;
    },
  });
  assert.equal(fields.ready(receiver.id), null);
  const parent = fields.field(receiver);
  assert.ok(parent);
  assert.deepEqual(requests.splice(0), [expectedParent]);
  const nested = fields.field(access);
  assert.ok(nested);
  assert.equal(nested.parent === parent, true);
  assert.deepEqual(nested.local, root);
  assert.equal(nested.receiver, receiver.tsonic.value.views.read.value);
  assert.equal(nested.declaration, expectedParent);
  assert.equal(nested.field, expectedField);
  assert.deepEqual(requests, [expectedField]);
  assert.equal(fields.field(access) === nested, true);
  assert.equal(fields.ready(access.id) === nested, true);
  assert.deepEqual(requests, [expectedField]);
  assert.ok(beforeLeaf > 0);
  let remaining = beforeLeaf;
  const cut = fixture.hir.checkedSourceObjectFieldsOf(body, {
    ...readers, itemOf: definition => {
      assert.notEqual(definition, expectedField, "the unadmitted child declaration is unread");
      return itemOf(definition);
    }, admit: () => remaining-- > 0,
  });
  assert.ok(cut.field(receiver));
  assert.equal(cut.field(access), null);
  assert.equal(cut.ready(access.id), null);
  const other = program.checked.tree.statements.nodes[0].parameters.nodes[1].type.members.nodes[0].type.members.nodes[0];
  const crossed = fixture.hir.checkedSourceObjectFieldsOf(body, {
    ...readers, itemOf: definition => definition === expectedField ? other : itemOf(definition), admit: () => true,
  });
  assert.equal(crossed.field(access), null);

  const group = program.inputs.groups.find(candidate => candidate.bodies.includes(body.body));
  const solved = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(solved.kind, "completed", JSON.stringify(solved.diagnostics));
  assert.deepEqual(solved.diagnostics, []);
  const decisions = solved.value.solution.constraints.flatMap(row => row.constraint.body === body.body && row.decision.kind === "member"
    ? [row.decision.member] : []);
  assert.deepEqual(decisions.map(row => row.primary), [expectedParent, expectedField]);
  assert.deepEqual(decisions.map(row => row.location.receiver), ["by-reference", "by-reference"]);
  assert.equal(paid.every(([work, records]) => work > 0 || records > 0), true);
});

test("reference argument mapping verifies the actual finalized source slot, not the raw open type", () => {
  const program = ready(`
    function choose(input: Formal): boolean { return input.flag; }
    export function read(input: { part: Actual }): boolean { return choose(input.part); }
    type Actual = { flag: boolean; other: boolean };
    type Formal = { other: boolean; flag: boolean };
  `);
  const caller = program.checked.tree.statements.nodes[1];
  const group = program.inputs.groups.find(row => row.bodies.includes(caller.tsonic.body));
  const answer = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(answer.kind, "completed", JSON.stringify(answer.diagnostics));
  const publication = answer.value;
  const set = publication.constraints.constraints.find(row => row.body === caller.tsonic.body);
  const callIndex = set.constraints.findIndex(row => row.kind === "call");
  const source = set.constraints[callIndex].application.arguments[0];
  const raw = fixture.types.readType(program.interner, source.type);
  assert.deepEqual([raw.kind, raw.group], ["open", group.id]);
  const selected = publication.solution.constraints.find(row => row.constraint.body === set.body && row.constraint.index === callIndex);
  const application = selected.decision.application;
  const [mapping] = application.parameters;
  assert.equal(mapping.kind, "reference-argument");
  assert.equal(mapping.view.caller, publication.solution.variables.find(row => row.variable === raw.variable).value.type);
  assert.notEqual(mapping.view.caller, mapping.view.formal);
});

test("actual selected member constraints retain their checked origins and distinct receiver and open result evidence", async () => {
  const program = ready("export function read(box:Box):boolean{return box.flag;}export type Box={flag:boolean};\n");
  const source = program.checked.bodies.find(body => body.root.kind === "Block");
  const access = source.root.statements.nodes[0].expression;
  const group = program.inputs.groups.find(group => group.bodies.includes(source.body));
  const pending = wiring.infer.constraintsOf(program.inputs.inference, group);
  assert.equal(pending.kind, "paused");
  const answers = pending.requests.map(request => {
    assert.equal(request.kind, "declaredSignatureOf");
    const answer = program.database.run(program.queries.declaredSignatureOf, request.request);
    assert.equal(answer.kind, "completed");
    assert.deepEqual(answer.diagnostics, []);
    return { kind: request.kind, value: answer.value };
  });
  const generated = wiring.infer.resumeConstraintsOf(program.inputs.inference, pending.paused, answers);
  assert.equal(generated.kind, "done");
  assert.equal(generated.value.kind, "ok");
  const set = generated.value.value.constraints.find(set => set.body === source.body);
  const member = set.constraints.find(constraint => constraint.kind === "member");
  assert.equal(member !== undefined, true);
  assert.deepEqual(member.occurrence, { body: source.body, node: access.id });
  assert.equal(member.key, access.name.tsonic.key.value);
  assert.equal(member.origins, access.tsonic.origins.value);
  assert.equal(member.access, "read");
  assert.equal(fixture.types.readType(program.interner, member.receiver).kind, "shape");
  const result = fixture.types.readType(program.interner, member.result);
  assert.equal(result.kind, "open");
  assert.equal(result.group, group.id);
  assert.deepEqual(set.variables.find(variable => variable.id === result.variable), {
    kind: "local", local: null, id: result.variable, occurrence: member.occurrence,
  });
  assert.deepEqual(set.evidence.slice(0, 2).map(evidence => ({ type: evidence.value.type, component: evidence.value.component,
    category: evidence.value.category, error: evidence.error })), [
    { type: member.receiver, component: { kind: "body", value: { body: source.body, node: access.expression.id } },
      category: { kind: "dynamic" }, error: null },
    { type: member.result, component: { kind: "body", value: member.occurrence }, category: { kind: "dynamic" }, error: null },
  ]);
  assert.equal(set.constraints.find(constraint => constraint.kind === "flow").from, member.result);
  const scheme = program.inputs.inference.rules.constraints.member;
  const reference = { body: set.body, index: set.constraints.indexOf(member) };
  const evidence = set.evidence.slice(0, 2);
  const listing = { group: group.id, remainingContributions: 1, reference, variables: set.variables, candidates: set.candidates,
    constraint: member, evidence };
  const contribution = { key: { node: member.occurrence, candidate: null, role: { kind: "member" } },
    reads: [], bounds: [result.variable], constraint: reference };
  assert.deepEqual(scheme.enumerate(listing), { kind: "ok", diagnostics: [], value: [contribution] });
  assert.deepEqual(scheme.enumerate({ ...listing, constraint: { ...member, receiver: member.result } }).value,
    [{ ...contribution, reads: [result.variable] }]);
  const unit = { query: "solutionOf", key: group.id };
  const solveRefusal = wiring.infer.solveGroup({ ...program.inputs.inference,
    limits: { ...LIMITS, maximumAtomicContributionsPerGroup: 0 } }, group, generated.value.value, unit);
  assert.equal(solveRefusal.kind, "done");
  assert.equal(solveRefusal.value.kind, "refused");
  assert.equal(solveRefusal.value.diagnostics.length, 1);
  assert.deepEqual(solveRefusal.value.diagnostics[0].arguments,
    [{ kind: "text", value: "atomic contributions per group" }, { kind: "number", value: 0 }]);
  const { checkedSourceObjectFieldsOf } = await import("../../packages/host/dist/ir-hir/index.js");
  const storage = checkedSourceObjectFieldsOf(source, {
    bodyOf: program.inputs.inference.hirBody, nodeOf: program.domain.nodeOf, itemOf: program.inputs.inference.itemOf,
    bindingOf: program.inputs.inference.bindingOf,
    typeOf: () => assert.fail("a scalar field has no object domain to open"), admit: () => true,
  }).field(access);
  assert.equal(storage?.receiver, member.receiver);
  const scoped = fixture.types.projectBindingScope(member.bindings, program.descriptions.get(storage.field).generics, () => null);
  assert.equal(scoped.kind === "complete" && scoped.value !== null, true);
  const evaluation = { constraint: member, contribution, candidates: set.candidates, evidence, reads: [], origin: access.origin,
    storage: { field: storage, bindings: scoped.value }, checkedRead: null, method: null };
  const awaitingInventory = scheme.evaluate(evaluation);
  assert.equal(awaitingInventory.kind, "paused");
  assert.deepEqual(awaitingInventory.requests, [{ kind: "membersOf", request: member.receiver }]);
  assert.deepEqual(awaitingInventory.earned, []);
  assert.throws(() => scheme.evaluate({ ...evaluation, evidence: [...evidence].reverse() }),
    /evidence of type position 0/);
  const errorType = insertFixtureType(fixture.types, program.interner, { kind: "error" });
  const error = { kind: "error", causes: [{ kind: "unit", unit: { request: { query: "fixture-receiver", key: source.body },
    position: { kind: "result" } } }] };
  const receiverError = { error, value: { ...evidence[0].value, type: errorType } };
  const propagated = scheme.evaluate({ ...evaluation, storage: null, constraint: { ...member, receiver: errorType }, evidence: [receiverError, evidence[1]] });
  assert.equal(propagated.kind, "done");
  assert.equal(propagated.value.kind, "ok");
  const completed = propagated.value.value;
  assert.equal(completed.kind, "contribution");
  assert.equal(completed.value.decision.error, error, "the isolated Rules owner borrows the supplied cause unchanged");
  assert.equal(completed.value.bounds[0].error, error);
  assert.equal(completed.value.bounds[0].variable, result.variable);
  assert.deepEqual(propagated.value.diagnostics, []);
  const checkedOrigins = access.tsonic.origins;
  const checkedKey = access.name.tsonic.key;
  for (const change of ["origins", "key"]) {
    if (change === "origins") access.tsonic.origins = { kind: "unavailable", reason: "not-provided", causes: [] };
    else access.name.tsonic.key = { kind: "unavailable", reason: "incomplete-association", causes: [] };
    assert.throws(() => wiring.infer.resumeConstraintsOf(program.inputs.inference, pending.paused, answers),
      /the actual checked member key and declaration origins/u);
    access.tsonic.origins = checkedOrigins;
    access.name.tsonic.key = checkedKey;
  }
  const expression = Object.getOwnPropertyDescriptor(access, "expression");
  Object.defineProperty(access, "expression", { configurable: true, get: () => assert.fail("a refused member allocation cannot enter its receiver") });
  const refused = wiring.infer.resumeConstraintsOf({ ...program.inputs.inference,
    limits: { ...program.inputs.inference.limits, maximumVariablesPerGroup: 0 } }, pending.paused, answers);
  assert.equal(refused.kind, "done");
  assert.equal(refused.value.kind, "refused");
  assert.equal(refused.value.diagnostics.length, 1);
  assert.equal(refused.value.diagnostics[0].code.name, "TSONIC_COMPILER_RESOURCE_LIMIT");
  Object.defineProperty(access, "expression", expression);
  const exact = wiring.infer.resumeConstraintsOf({ ...program.inputs.inference,
    limits: { ...program.inputs.inference.limits, maximumVariablesPerGroup: 1 } }, pending.paused, answers);
  assert.equal(exact.kind, "done");
  assert.equal(exact.value.kind, "ok");
  assert.deepEqual(exact.value.value.constraints, generated.value.value.constraints);
});

test("qualified static method applications retain the actual method binding without passing an instance receiver", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const box = `class Box<Item> {
    static choose<Value>(value:Value):Value { return value; }
  }`;
  const input = analysisInput(fixture, "sdk-minimal", `${box}
  export function named(flag:boolean):boolean { return Box.choose<boolean>(flag); }
  function relay<Value>(value:Value):Value { return (Box).choose<Value>(value); }
  export function selected(value:string):string { return relay<string>(value); }`, ["named", "selected"]);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const { index, modules } = result.value;
  const module = modules.find(chapter => chapter.module === input.snapshot.entryPoint);
  const chosen = [];
  for (const name of ["named", "relay"]) {
    const body = module.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(`;${name}]`));
    assert.ok(body);
    const call = body.tir.root.statements.nodes[0].expression;
    const application = call.tsonic.application.decision;
    assert.deepEqual(application.receiver, { node: call.expression.expression.id, sequenceTerminal: null });
    assert.equal(call.expression.expression.tsonic.role, "declaration-name-expression");
    assert.match(application.callee.decision.api.declaration, /;Box\/choose\]$/u);
    assert.deepEqual(application.callee.decision.bindings.classBindings, []);
    assert.deepEqual(application.callee.decision.bindings.selfBindings, []);
    const bindings = application.callee.activation.bindings.bindings;
    assert.equal(bindings.methodBindings.length, 1);
    const bound = bindings.methodBindings[0];
    assert.equal(bound.kind, "bound");
    assert.equal(application.callee.decision.result, bound.type);
    chosen.push(bound.type);
    const calls = body.mir.blocks.filter(block => block.terminator.kind === "call").map(block => block.terminator);
    assert.equal(calls.length, 1);
    const [terminal] = calls;
    assert.equal(terminal.callee.resolution.decision.api.declaration, application.callee.decision.api.declaration);
    assert.deepEqual([terminal.callee.kind, terminal.receiver], ["direct", null]);
    assert.equal(terminal.tir.node, call.id);
  }
  assert.notEqual(chosen[0], chosen[1]);
  const held = analysisInput(fixture, "sdk-minimal", `${box}
    function effect(value:string):string { return value; }
    export function held(box:typeof Box, value:string):string {
      return (effect(value), box).choose<string>(effect(value));
    }`, ["held"]);
  assert.throws(() => analyzeHostProgram(held), error => error.cause?.owner === "elaborate"
    && error.cause?.message === "not elaborated yet: the exact dispatch and evaluation of a computed class-value qualifier");
});

test("a sequenced static class qualifier evaluates its prefix once before the argument", async tester => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box<T> { static choose<U>(value:U):U { return value; } }
    function first(fail:boolean, value:string):string { if (fail) throw value; return value; }
    function second(value:string):string { return value; }
    function argument(value:string):string { return value; }
    export function run(fail:boolean, value:string):string {
      return (first(fail, value), (second(value), Box)).choose<string>(argument(value));
    }
  `, ["run"]);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const chapter = result.value.modules.find(candidate => candidate.module === input.snapshot.entryPoint);
  const row = chapter.bodies.find(candidate => candidate.kind === "selected" && candidate.tir.owner.endsWith(";run]"));
  const call = row.tir.root.statements.nodes[0].expression;
  const qualifier = call.expression.expression;
  const prefix = qualifier.expression;
  const tail = prefix.right.expression;
  const receiver = call.tsonic.application.decision.receiver;
  assert.deepEqual(receiver, { node: qualifier.id, sequenceTerminal: tail.right.id });
  assert.equal(tail.right.tsonic.role, "declaration-name-expression");
  const reachedTerminal = tail.right;
  const edges = [[qualifier, "expression"], [prefix, "operatorToken"], [prefix, "right"],
    [prefix.right, "expression"], [tail, "operatorToken"], [tail, "right"]];
  const reads = [];
  const slots = edges.map(([node, key], index) => {
    const descriptor = Object.getOwnPropertyDescriptor(node, key);
    Object.defineProperty(node, key, { configurable: true, get: () => { reads.push(index); return descriptor.value; } });
    return [node, key, descriptor];
  });
  try {
    for (let cap = 0; cap <= edges.length; cap += 1) {
      reads.length = 0;
      let admitted = 0;
      const effects = [];
      const actual = fixture.hir.classQualifierTerminalOf(qualifier, () => admitted++ < cap, node => effects.push(node.left.id));
      assert.equal(actual === (cap === edges.length ? reachedTerminal : null), true);
      assert.deepEqual(reads, edges.slice(0, cap).map((_, index) => index));
      assert.deepEqual(effects, [prefix.left.id, tail.left.id].slice(0, cap < 3 ? 0 : cap < 6 ? 1 : 2));
    }
  } finally {
    for (const [node, key, descriptor] of slots) Object.defineProperty(node, key, descriptor);
  }
  const calls = row.mir.blocks.filter(block => block.terminator.kind === "call");
  assert.deepEqual(calls.map(block => block.terminator.tir.node), [prefix.left.id, tail.left.id, call.arguments.nodes[0].id, call.id]);
  for (const [position, block] of calls.entries()) {
    const { terminator } = block;
    if (position < calls.length - 1) assert.equal(terminator.next, calls[position + 1].id);
    assert.equal(terminator.unwind.kind, "escape");
    assert.equal(terminator.callee.kind, "direct");
    assert.equal(terminator.receiver, null);
  }
  assert.equal(row.mir.locals.some(local => result.value.index.types.terms[local.storage].facet === "value"), false);
  const elaborate = wiring.elaborate.elaborate;
  const crossed = tester.mock.method(wiring.elaborate, "elaborate", (deps, request) => {
    const selected = elaborate(deps, request);
    if (selected.kind !== "ok" || !selected.value.owner.endsWith(";run]")) return selected;
    const expression = selected.value.root.statements.nodes[0].expression;
    const application = expression.tsonic.application.decision;
    const argumentName = expression.arguments.nodes[0].expression;
    application.receiver = { ...application.receiver, sequenceTerminal: argumentName.id };
    return selected;
  });
  assert.throws(() => analyzeHostProgram(input), error => error.cause?.owner === "lower-mir"
    && error.cause?.message === "caller defect: a static qualifier must retain its selected class name and evaluated prefix");
  assert.ok(crossed.mock.callCount() > 0);
});

test("Rules joins actual class methods and accessor arms to their reached implementation slots", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { usedPublicationWork, usedPublicationRecords } = await import("../../packages/host/dist/ir-types/work.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Base {
      constructor() { this.read(true); this.value; this.value = true; this.value ||= false; }
      read(value:boolean):boolean { return value; }
      get value(): boolean { return true; }
      set value(next: boolean) { if (next) return; }
      get other(): boolean { return true; }
    }
    class Derived extends Base {
      read(value:boolean):boolean { return !value; }
      get value(): boolean { return false; }
      set value(next: boolean) { if (!next) return; }
    }
    class Inherits extends Base {}
    class Peer { read(value:boolean):boolean { return !value; } }
    export type View = Base;
    export type Reached = Derived;
    export type Inherited = Inherits;
    export type Foreign = Peer;
    export function make():Derived { return new Derived(); }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const source = captured.value;
  const chapter = source.modules.find(candidate => candidate.module.module === input.snapshot.entryPoint);
  const [base, derived, inherits, peer, ...aliases] = chapter.module.tree.statements.nodes;
  const definitions = new Map([base, derived, inherits, peer].map((node, position) =>
    [node.tsonic.definition, aliases[position].type.tsonic.type.value]));
  const scope = definition => source.descriptions.get(definition).generics;
  const deps = { ...source, typeExpansion: input.limits.instantiation.typeExpansion, scopeOf: scope, bindingScopeOf: scope,
    itemOf: definition => {
      const reference = source.checked.declarationSourceOf(definition);
      return reference === null ? null : source.checked.nodeOf(reference);
    }, cuts: source.checked.cuts,
  };
  const bindings = (owner, type) => ({ classBindings: [], methodBindings: [], capturedBindings: [],
    selfBindings: [{ kind: "bound", owner, type }] });
  const prepare = (owner, role, key) => {
    const declaration = owner.tsonic.definition;
    const instance = definitions.get(declaration);
    const memberInventory = wiring.decls.membersOf(deps, instance);
    assert.equal(memberInventory.value.kind, "ok");
    const inventory = memberInventory.value.value;
    const member = inventory.members.findIndex(row => row.key.kind === "text" && row.key.value === key);
    const side = role === "setter" ? "writeOrigins" : "readOrigins";
    const origin = inventory.members[member][side][0];
    const item = deps.itemOf(origin.declaration);
    assert.equal(item.kind, role === "method" ? "MethodDeclaration" : role === "getter" ? "GetAccessor" : "SetAccessor");
    const endpoint = item.tsonic.signatures.find(row => row.role === "api-body");
    const declaringInstance = definitions.get(item.tsonic.parent);
    const request = { definition: endpoint.declaration, endpoint: endpoint.role, ordinal: 0,
      bindings: { kind: "instantiated", bindings: bindings(item.tsonic.parent, declaringInstance) } };
    const completed = wiring.decls.declaredSignatureOf(deps, request, source.checked.cuts);
    assert.equal(completed.kind, "done");
    assert.equal(completed.value.kind, "ok");
    const heritageRequest = { declaration, instance, bindings: bindings(declaration, instance) };
    const heritage = wiring.decls.heritageOf(deps, heritageRequest, { query: "heritageOf",
      key: [declaration, instance, fixture.types.bindingVectorKey(heritageRequest.bindings)] }, owner.origin);
    assert.equal(heritage.value.kind, "ok");
    return { instance, heritage: heritage.value.value.kind === "base" ? [heritage.value.value] : [],
      slot: { inventory, member, declaringInstance, endpoint, scope: scope(endpoint.declaration),
        placement: { request, signature: completed.value.value } } };
  };
  const [view, reached, inherited, foreign] = [base, derived, inherits, peer].map(owner => prepare(owner, "method", "read"));
  const constructor = base.members.nodes[0];
  const call = constructor.body.statements.nodes[0].expression;
  const authoredCandidates = source.checked.bodies.get(constructor.tsonic.body).candidateLists[call.tsonic.application.value.candidates.value];
  assert.equal(authoredCandidates.candidates[0].declaration, view.slot.endpoint.declaration);
  const allocation = aliases[4].body.statements.nodes[0].expression.tsonic.application.value;
  assert.equal(allocation.selection.instance, reached.instance);
  const context = { origin: call.origin, occurrence: { body: constructor.tsonic.body, node: call.id },
    bindings: bindings(base.tsonic.definition, view.instance) };
  const rules = wiring.rules.createRuleTable({ ...deps, selectedNativeFacts: input.snapshot.nativeFacts });
  const decideRole = (role, occurrence, row, typeWork, advertised) => rules.correspondImplementation({
    context: { ...context, origin: occurrence.origin, occurrence: { body: constructor.tsonic.body, node: occurrence.id } },
    role, reached: row.instance, relation: { kind: "class", heritage: row.heritage }, advertised, implementation: row.slot,
  }, { typeWork, unit: { query: "correspondImplementation", key: [context.occurrence.body, occurrence.id, role, row.instance] } });
  const decide = (row, typeWork, advertised = view.slot) => decideRole("method", call, row, typeWork, advertised);
  const ample = () => fixture.types.createTypePublicationWork({ maximumWork: 65536, maximumCreatedRecords: 65536 });
  const account = ample();
  const chosen = decide(reached, account);
  assert.equal(chosen.kind, "ok", JSON.stringify(chosen.diagnostics));
  assert.equal(chosen.value.advertised === view.slot.placement, true);
  assert.equal(chosen.value.implementation === reached.slot.placement, true);
  assert.equal(chosen.value.body.body, reached.slot.endpoint.body);
  assert.notEqual(chosen.value.body.body, view.slot.endpoint.body);
  const inheritedMethod = decide(inherited, ample());
  assert.equal(inheritedMethod.kind, "ok");
  assert.equal(inheritedMethod.value.body.body, view.slot.endpoint.body);
  assert.equal(inheritedMethod.value.reached, inherited.instance);
  for (const opposite of [foreign, { ...reached, heritage: inherited.heritage },
    { ...reached, slot: { ...reached.slot, placement: foreign.slot.placement } }]) {
    const denied = decide(opposite, ample());
    assert.equal(denied.kind, "refused");
    assert.equal(denied.diagnostics[0].message, "The reached class method does not implement the selected native slot.");
  }
  const highWork = usedPublicationWork(account), highRecords = usedPublicationRecords(account);
  const exact = fixture.types.createTypePublicationWork({ maximumWork: highWork, maximumCreatedRecords: highRecords });
  assert.equal(decide(reached, exact).kind, "ok");
  const empty = fixture.types.createTypePublicationWork({ maximumWork: 0, maximumCreatedRecords: highRecords });
  const first = rules.correspondImplementation({ context, get reached() { assert.fail("a refused rule must leave the receiver unread"); },
    get role() { assert.fail("a refused rule must leave the role unread"); },
    get relation() { assert.fail("a refused rule must leave ancestry unread"); },
    get advertised() { assert.fail("a refused rule must leave the advertised slot unread"); },
    get implementation() { assert.fail("a refused rule must leave the reached slot unread"); },
  }, { typeWork: empty, unit: { query: "correspondImplementation", key: context.occurrence.body } });
  assert.equal(first === fixture.types.typePublicationRefusalOf(empty), true);
  for (const [maximumWork, maximumCreatedRecords] of [
    ...Array.from({ length: highWork }, (_, cap) => [cap, highRecords]),
    ...Array.from({ length: highRecords }, (_, cap) => [highWork, cap]),
  ]) {
    const limited = fixture.types.createTypePublicationWork({ maximumWork, maximumCreatedRecords });
    const stop = decide(reached, limited);
    assert.equal(stop.kind, "refused");
    assert.equal(stop === fixture.types.typePublicationRefusalOf(limited), true);
    assert.equal(decide(reached, limited) === stop, true);
  }
  const [getterUse, setterUse] = constructor.body.statements.nodes.slice(1).map(row => row.expression);
  const originalGetter = prepare(base, "getter", "value");
  const originalSetter = prepare(base, "setter", "value");
  const reachedArms = new Map();
  for (const [role, occurrence, original, crossed] of [
    ["getter", getterUse, originalGetter, originalSetter.slot],
    ["setter", setterUse.left, originalSetter, originalGetter.slot],
  ]) {
    const override = prepare(derived, role, "value");
    const inherited = prepare(inherits, role, "value");
    const account = ample();
    const selected = decideRole(role, occurrence, override, account, original.slot);
    assert.equal(selected.kind, "ok", selected.diagnostics[0]?.message);
    assert.equal(selected.value.implementation === override.slot.placement, true);
    assert.equal(selected.value.body.body, override.slot.endpoint.body);
    reachedArms.set(role, { instance: selected.value.body, signature: selected.value.implementation.signature });
    const unchanged = decideRole(role, occurrence, inherited, ample(), original.slot);
    assert.equal(unchanged.kind, "ok", unchanged.diagnostics[0]?.message);
    assert.equal(unchanged.value.body.body, original.slot.endpoint.body);
    assert.equal(decideRole(role, occurrence, override, ample(), crossed).kind, "refused");
    const unrelated = role === "getter" ? "setter" : "getter";
    let reads = 0;
    const ownInventory = { ...original.slot.inventory,
      get accessors() {
        reads += 1;
        return original.slot.inventory.accessors.map(row => ({ origin: row.origin, [role]: row[role],
          get [unrelated]() { return assert.fail("only the selected accessor correspondence may be read"); } }));
      },
    };
    assert.equal(decideRole(role, occurrence, override, ample(), { ...original.slot, inventory: ownInventory }).kind, "ok");
    assert.equal(reads, 1);
    const absent = { ...original.slot.inventory,
      accessors: original.slot.inventory.accessors.filter(row => row[role] !== original.slot.endpoint.declaration),
    };
    assert.equal(decideRole(role, occurrence, override, ample(), { ...original.slot, inventory: absent }).kind, "refused");
    if (role === "getter") {
      const peer = prepare(base, role, "other");
      assert.equal(decideRole(role, occurrence, override, ample(), peer.slot).kind, "refused");
    }
    const maximumWork = usedPublicationWork(account), maximumCreatedRecords = usedPublicationRecords(account);
    for (const [work, records] of [[maximumWork - 1, maximumCreatedRecords], [maximumWork, maximumCreatedRecords - 1]]) {
      const limited = fixture.types.createTypePublicationWork({ maximumWork: work, maximumCreatedRecords: records });
      const stopped = decideRole(role, occurrence, override, limited, original.slot);
      assert.equal(stopped.kind, "refused");
      assert.equal(stopped === fixture.types.typePublicationRefusalOf(limited), true);
      assert.equal(decideRole(role, occurrence, override, limited, original.slot) === stopped, true);
    }
  }
  const update = constructor.body.statements.nodes[3].expression.left;
  assert.equal(update.tsonic.access, "read-write");
  const at = { body: constructor.tsonic.body, node: update.id };
  assert.equal(source.checked.nodeOf({ kind: "body", value: at }) === update, true);
  const caller = { instance: { body: at.body, bindings: { kind: "instantiated",
    bindings: bindings(base.tsonic.definition, view.instance) } }, provided: 0 };
  const { dispatchReader, retainDispatch } = await import("../../packages/host/dist/pipeline/receiver-dispatch.js");
  const { createAccount, chargeWork } = await import("../../packages/host/dist/dataflow/index.js");
  const dispatchAccount = createAccount(input.limits.dataflow);
  const getter = reachedArms.get("getter");
  const setter = reachedArms.get("setter");
  const getterTarget = { kind: "body", execution: { instance: getter.instance, provided: getter.signature.parameters.length } };
  const setterTarget = { kind: "body", execution: { instance: setter.instance, provided: setter.signature.parameters.length } };
  assert.notEqual(getterTarget.execution.instance.body, setterTarget.execution.instance.body);
  const read = (index, role, account = dispatchAccount) => dispatchReader(index)(account, caller, at, role);
  const firstArm = retainDispatch(dispatchAccount, null, caller, at, "getter", getterTarget, getter.signature.id);
  assert.equal(firstArm.kind, "complete");
  assert.equal(read(firstArm.value, "setter").value, null);
  const deniedAccount = createAccount({ maximumWork: 0, maximumResultEntries: 1 });
  const originalStop = chargeWork(deniedAccount, 1);
  const denied = retainDispatch(deniedAccount, firstArm.value, caller, at, "setter", setterTarget, setter.signature.id);
  assert.equal(denied === originalStop, true);
  assert.equal(read(firstArm.value, "setter").value, null);
  const secondArm = retainDispatch(dispatchAccount, firstArm.value, caller, at, "setter", setterTarget, setter.signature.id);
  assert.equal(secondArm.kind, "complete");
  assert.equal(read(secondArm.value, "getter").value.target === getterTarget, true);
  assert.equal(read(secondArm.value, "setter").value.target === setterTarget, true);
  assert.equal(read(secondArm.value, "method").value, null);
  assert.equal(read(secondArm.value, "getter", deniedAccount) === originalStop, true);
  assert.throws(() => retainDispatch(dispatchAccount, secondArm.value, caller, at, "getter", getterTarget, getter.signature.id),
    error => error.cause?.message === "A dispatch role has one actual reached execution at its occurrence.");
});

test("a bundled well-known class key retains one value decision without a runtime receiver lookup", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = analysisInput(fixture, "es2024", `
    class Sample { [Symbol.iterator]():boolean { return true; } }
    export function run():boolean { return true; }
  `, ["run"]);
  const analyzed = analyzeHostProgram(input);
  assert.equal(analyzed.kind, "ok", JSON.stringify(analyzed.diagnostics));
  const { index, modules } = analyzed.value;
  const entry = index.initialization.modules.at(-1);
  const chapter = modules.find(module => module.bodies.some(row => row.kind === "selected" && row.instance.body === entry.instance.body));
  const selected = chapter.bodies.find(row => row.kind === "selected" && row.instance.body === entry.instance.body);
  const keyOf = body => body.root.statements.nodes.find(row => row.kind === "ready-statement"
    && row.node.kind === "ClassDeclaration").node.members.nodes[0].name;
  const name = keyOf(selected.tir);
  assert.equal(name.tsonic.kind, "constant");
  assert.equal(name.expression.kind, "PropertyAccessExpression");
  assert.equal(name.expression.tsonic.role, "intrinsic-symbol");
  assert.equal(name.expression.expression.tsonic.role, "declaration-name-expression");
  const term = index.types.terms[name.expression.tsonic.type];
  assert.equal(term.kind, "literal");
  assert.deepEqual(term.value, { kind: "unique-symbol", declaration: name.tsonic.key.declaration });
  assert.equal(selected.mir.blocks.some(block => block.terminator.tir.node === name.expression.id), false);
});

test("bundled Iterable close retains its actual optional formal after applying an absence-admitting type", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  for (const [application, intrinsic] of [["Iterable<boolean>", "any"], ["Iterable<boolean,unknown,boolean>", "unknown"]]) {
    const input = analysisInput(fixture, "es2024",
      `export function consume(input:${application}):boolean{for(const value of input) return value; return false;}`, ["consume"]);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
    const { modules, types } = captured.value;
    const module = modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const owner = module.tree.statements.nodes.find(row => row.kind === "FunctionDeclaration");
    const original = owner.body.statements.nodes[0].tsonic.iteration.value.mechanism.execution;
    assert.equal(original.close.kind, "optional");
    const observed = fixture.types.readSignature(types, original.close.call.signature);
    assert.equal(observed.parameters.length, 1);
    const [formal] = observed.parameters;
    assert.deepEqual([formal.kind, formal.acceptsOmission, fixture.types.readType(types, formal.type)],
      ["optional", true, { kind: "intrinsic", intrinsic }]);
    const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
    const selected = [...typed.value.bodies.values()].find(body => body.owner === owner.tsonic.definition && body.bindings.kind === "instantiated");
    const plan = selected.root.statements.nodes[0].tsonic;
    assert.equal(plan.role, "iterator");
    assert.equal(plan.calls.close.optional, true);
    assert.equal(plan.calls.close.call.signature, observed.id);
    assert.equal(plan.calls.close.call.endpoint.declaration, original.close.call.declaration.owner);
  }
});

test("selected iterator verifies the exact calls and each reached result arm in Typed", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { accountFailure, createAccount, remainingWork } = await import("../../packages/host/dist/dataflow/index.js");
  const { fixtureTypePermutation } = await import("./fixtures/types-construction.mjs");
  const { prepareSelectedIteration } = await import("../../packages/host/dist/ir-program/instantiate-iterator.js");
  const { createProjectionInventory, finishProjection } = await import("../../packages/host/dist/ir-program/program-values.js");
  const { createInstantiationMeter } = await import("../../packages/host/dist/ir-program/work.js");
  const { hostDiagnosticCode } = await import("../../packages/host/dist/diag/index.js");
  const structural = `
    interface Item { done?: false; value: boolean; }
    interface Finished { done: true; value: undefined; }
    interface Cursor { next(): Item | Finished; return?(): Finished; }
    interface Stream { [Symbol.iterator](): Cursor; }
  `;
  const withoutRest = (types, limits, signature) => {
    assert.equal(signature.parameters.some(formal => formal.kind === "rest"), true);
    const table = fixture.types.viewTypes(types);
    const alternate = fixture.types.internTypeGraph({
      types, work: fixture.types.createTypePublicationWork(limits),
    }, {
      typeBase: table.terms.length, signatureBase: table.signatures.length, terms: [],
      signatures: [{ ...signature, parameters: [] }],
    });
    assert.equal(alternate.kind, "complete");
    const [peer] = alternate.value.signatures;
    assert.notEqual(peer, signature.id);
    return fixture.types.readSignature(types, peer);
  };
  const solve = (native, crossed) => {
    const input = analysisInput(fixture, "es2024", `
    ${native ? "" : structural}
    export function run(input: ${native ? "readonly boolean[]" : "Stream"}): boolean {
      for (const value of input) { if (value) return value; }
      return false;
    }
    `, ["run"]);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
    const { modules, types } = captured.value;
    const chapter = modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const owner = chapter.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration");
    const loop = owner.body.statements.nodes[0];
    const iteration = loop.tsonic.iteration.value;
    const actual = iteration.mechanism.execution;
    assert.equal(actual.kind, "selected");
    assert.equal(actual.close.kind, "optional");
    const original = { acquire: actual.acquire, next: actual.next, close: actual.close.call };
    const resume = wiring.infer.resumeSolveGroup;
    const elaborate = wiring.elaborate.elaborate;
    const reached = [];
    const projected = [];
    try {
      wiring.infer.resumeSolveGroup = (deps, paused, answers) => {
        if (paused.kind === "placement" && paused.group.bodies.includes(owner.tsonic.body)) {
          const step = resume(deps, paused, answers);
          if (step.kind !== "done" || step.value.kind !== "ok") return step;
          const publication = step.value.value;
          const at = { body: owner.tsonic.body, node: loop.id };
          const evidence = publication.iteratorCallsOf(at);
          for (const selected of reached) {
            const proof = evidence[selected.role];
            assert.equal(proof === (selected.projection ?? selected.answer), true, selected.role);
            if (proof.kind === "iterator-result") assert.equal(proof.request === selected.answer, true);
          }
          assert.equal(publication.iteratorCallsOf({ ...at, node: loop.expression.id }), null);
          const members = actual.resultArms.flatMap((arm, position) => [
            ...(arm.done.kind === "read" ? [[position, "done", arm.done.member]] : []),
            ...(arm.value === null ? [] : [[position, "value", arm.value]]),
          ]);
          assert.equal(evidence.reads.length, members.length);
          members.forEach(([arm, role, original], index) => {
            const read = evidence.reads[index];
            assert.equal(read.kind, "property");
            assert.equal(read.input.subject.next === evidence.next, true);
            assert.deepEqual([read.input.subject.arm, read.input.subject.member], [arm, role]);
            assert.equal(read.input.original === original, true);
            assert.equal(read.answer.value.read, original.type);
            assert.equal(read.answer.request.member, read.ordinal);
          });
          return step;
        }
        if (paused.kind !== "iteration") return resume(deps, paused, answers);
        const [{ kind, request }] = paused.requests;
        const [answer] = answers;
        assert.equal(answers.length, 1);
        if (kind === "membersOf" || kind === "memberTypeOf") {
          assert.equal(answer.kind, kind);
          assert.equal(answer.request === request, true);
          const receiver = kind === "membersOf" ? answer.value.receiver : request.receiver;
          assert.equal(actual.resultArms.some(arm => arm.type === receiver), true);
          return resume(deps, paused, answers);
        }
        if (kind === "iterator-result") {
          assert.equal(answer.kind, "iterator-result");
          assert.equal(answer.request === request, true);
          const role = request.call.selection.role;
          const selected = reached.at(-1);
          assert.equal(selected.role, role);
          assert.equal(request.signature.id, selected.signature);
          assert.equal(request === selected.answer, true);
          selected.projection = answer;
          assert.equal(fixture.types.readType(types, request.signature.result).kind, "alias-application");
          assert.equal(answer.signature.result, fixture.types.readSignature(types, original[role].signature).result);
          assert.deepEqual(answer.signature.parameters, request.signature.parameters);
          projected.push(role);
          selected.signature = answer.signature.id;
          if (crossed === "signature")
            return resume(deps, paused, [{ ...answer, signature: withoutRest(types, input.limits.instantiation, answer.signature) }]);
          return resume(deps, paused, [crossed === "result" ? { ...answer, request: { ...request } } : answer]);
        }
        assert.equal(answer.kind, "iterator-call");
        assert.equal(answer.value, "applied");
        assert.equal(answer.call.selection === request, true);
        assert.equal(answer.call.original === original[request.role], true);
        assert.equal(answer.origin.request === answer.call.unit, true);
        assert.equal(answer.origin.position.kind, "result");
        assert.equal(answer.call.optional, request.role === "close");
        assert.equal(answer.error, null);
        reached.push({ role: request.role, receiver: answer.call.receiver, endpoint: answer.call.endpoint, signature: answer.signature.id, answer });
        if (crossed === "call") return resume(deps, paused, [{ ...answer, call: { ...answer.call, selection: { ...request } } }]);
        return resume(deps, paused, answers);
      };
      wiring.elaborate.elaborate = (deps, current) => {
        if (current.body.body !== owner.tsonic.body) return elaborate(deps, current);
        assert.equal(current.typing.kind, "ready");
        const { solution, constraints } = current.typing;
        const selected = solution.constraints.find(row => row.decision.kind === "iteration");
        assert.equal(constraints.constraints[selected.constraint.index].occurrence.node, loop.id);
        const decision = selected.decision.iteration;
        assert.equal(decision.receiver, iteration.iterable);
        assert.equal(decision.close.optional, true);
        for (const [position, call] of [decision.acquire, decision.next, decision.close.call].entries()) {
          assert.equal(call.endpoint === reached[position].endpoint, true);
          assert.equal(call.signature, reached[position].signature);
        }
        return elaborate(deps, current);
      };
      const run = () => typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
      if (crossed === "call") {
        assert.throws(run, /iteration requires the actual pending role answer/u);
        assert.deepEqual(reached.map(row => row.role), ["acquire"]);
        assert.deepEqual(projected, []);
      } else if (crossed === "result" || crossed === "signature") {
        assert.throws(run, /iteration requires the actual pending alias result projection/u);
        assert.deepEqual(reached.map(row => row.role), ["acquire", "next"]);
        assert.deepEqual(projected, ["next"]);
      } else {
        const ready = run();
        assert.equal(ready.kind, "ok", JSON.stringify(ready.diagnostics));
        assert.deepEqual(reached.map(row => row.role), ["acquire", "next", "close"]);
        assert.deepEqual(projected, native ? ["next", "close"] : []);
        const iterator = fixture.types.readSignature(types, actual.acquire.signature).result;
        assert.deepEqual(reached.map(row => row.receiver), [iteration.iterable, iterator, iterator]);
        const body = [...ready.value.bodies.values()].find(value => value.body === owner.tsonic.body);
        const plan = body.root.statements.nodes[0].tsonic;
        assert.equal(plan.role, "iterator");
        assert.equal(plan.calls.next.signature, reached[1].signature);
        assert.deepEqual(plan.results, actual.resultArms);
        const priorPlan = structuredClone(plan);
        if (native) {
          const rewrite = fixtureTypePermutation(fixture.types.viewTypes(types));
          const project = (maximumWork, maximumCreatedRecords) => {
            const meter = createInstantiationMeter({ ...input.limits.instantiation, maximumWork, maximumCreatedRecords });
            const scan = createProjectionInventory(meter, rewrite, path => assert.fail(path), null);
            const reads = [];
            const calls = {
              get receiver() { reads.push("receiver"); return plan.calls.receiver; },
              get acquire() { reads.push("acquire"); return plan.calls.acquire; },
              get next() { reads.push("next"); return plan.calls.next; },
              get reads() { reads.push("reads"); return plan.calls.reads; },
              get close() { reads.push("close"); return plan.calls.close; },
            };
            const source = {
              role: plan.role,
              get calls() { reads.push("calls"); return calls; },
              get results() { reads.push("results"); return plan.results; },
              get storage() { reads.push("storage"); return plan.storage; },
              get conversion() { reads.push("conversion"); return plan.conversion; },
            };
            const run = () => finishProjection(scan, prepareSelectedIteration(scan, source, "iterator"), rewrite);
            const outcome = run();
            if (outcome.kind === "refused") {
              const first = [...reads];
              const retry = run();
              assert.equal(retry.kind, "refused");
              assert.equal(retry.stop === outcome.stop, true);
              assert.equal(outcome.stop === (meter.failure ?? accountFailure(meter.account)), true);
              assert.deepEqual(reads, first);
            }
            return { outcome, reads, work: maximumWork - remainingWork(meter.account), records: meter.created };
          };
          const limits = input.limits.instantiation;
          const full = project(limits.maximumWork, limits.maximumCreatedRecords);
          assert.equal(full.outcome.kind, "copied");
          assert.deepEqual(full.reads, ["calls", "receiver", "acquire", "next", "reads", "close", "results", "storage", "conversion"]);
          const image = full.outcome.value;
          assert.deepEqual(image.calls.reads, plan.calls.reads);
          assert.notEqual(image.calls.next.signature, plan.calls.next.signature);
          assert.equal(image.calls.receiver, rewrite.type(plan.calls.receiver));
          assert.equal(image.storage, rewrite.type(plan.storage));
          assert.equal(image.calls.close.optional, plan.calls.close.optional);
          for (const [before, after] of [[plan.calls.acquire, image.calls.acquire],
            [plan.calls.next, image.calls.next], [plan.calls.close.call, image.calls.close.call]]) {
            assert.equal(after.signature, rewrite.signature(before.signature));
            assert.deepEqual(after.endpoint, { ...before.endpoint, signature: rewrite.signature(before.endpoint.signature) });
            for (const family of ["classBindings", "methodBindings", "capturedBindings", "selfBindings"]) {
              assert.deepEqual(after.bindings[family], before.bindings[family].map(row =>
                row.kind === "bound" ? { ...row, type: rewrite.type(row.type) } : row));
            }
          }
          const rewriteRead = read => ({ declaration: read.declaration, type: rewrite.type(read.type) });
          assert.deepEqual(image.results, plan.results.map(arm => ({
            type: rewrite.type(arm.type), mayComplete: arm.mayComplete,
            done: arm.done.kind === "read" ? { ...arm.done, member: rewriteRead(arm.done.member) } : arm.done,
            value: arm.value === null ? null : rewriteRead(arm.value),
          })));
          assert.deepEqual(plan, priorPlan);
          assert.deepEqual(project(full.work, full.records).outcome, full.outcome);
          for (const [work, records] of [
            ...Array.from({ length: full.work }, (_, cap) => [cap, full.records]),
            ...Array.from({ length: full.records }, (_, cap) => [full.work, cap]),
          ]) {
            const stopped = project(work, records);
            assert.equal(stopped.outcome.kind, "refused");
            assert.deepEqual(stopped.reads, full.reads.slice(0, stopped.reads.length));
            if (work === 0 || records === 0) assert.deepEqual(stopped.reads, []);
          }
        }
        const yielding = plan.results.find(arm => arm.value !== null && arm.done.kind === "read");
        const completed = plan.results.find(arm => arm.value === null && arm.done.kind === "read");
        assert.ok(yielding && completed);
        assert.notDeepEqual(yielding.done.member.declaration, completed.done.member.declaration);
      }
    } finally {
      wiring.infer.resumeSolveGroup = resume;
      wiring.elaborate.elaborate = elaborate;
    }
  };
  solve(false, null);
  solve(false, "call");
  solve(true, null);
  solve(true, "result");
  solve(true, "signature");
});

test("an iterator result's actual getter bodies are demanded at the loop; data fields do not create calls", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { pipelineWiring } = await import("../../packages/host/dist/pipeline/wiring.js");
  for (const getters of [false, true]) {
    const members = getters ? "get done():false{return false;} get value():boolean{return true;}"
      : "done:false=false; value:boolean=true;";
    const input = analysisInput(fixture, "es2024", `class Step { ${members} }
      class Cursor { next():Step { return new Step(); } } class Stream { [Symbol.iterator]():Cursor { return new Cursor(); } }
      export function run():boolean { const stream=new Stream(); for (const value of stream) return value; return false; }`, ["run"]);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
    const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
    const { bodies, required, sourceNodeOf } = typed.value;
    const caller = [...bodies.values()].find(body => body.bindings.kind === "instantiated" && body.owner.endsWith(";run]"));
    const loop = caller.root.statements.nodes.find(node => node.kind === "ForOfStatement");
    const [result] = loop.tsonic.results;
    const declarations = [result.done.member, result.value].map(read => sourceNodeOf({ kind: "item", value: read.declaration }));
    assert.deepEqual(declarations.map(node => node.kind), Array(2).fill(getters ? "GetAccessor" : "PropertyDeclaration"));
    const edges = required.dependencies.filter(edge => edge.at.body === caller.body && edge.at.node === loop.id);
    assert.deepEqual(edges.filter(edge => edge.reason === "acquire" || edge.reason === "next").map(edge => edge.reason), ["acquire", "next"]);
    const reads = edges.filter(edge => edge.reason !== "acquire" && edge.reason !== "next");
    assert.deepEqual(reads.map(edge => edge.reason), getters ? [{ arm: 0, member: "done" }, { arm: 0, member: "value" }] : []);
    assert.deepEqual(reads.map(edge => [edge.target.kind, edge.target.execution.instance.body, edge.target.execution.provided]),
      getters ? declarations.map(node => ["body", node.tsonic.body, 0]) : []);
    assert.equal(reads.every(edge => required.operations.includes(edge.target)), true);
    const calls = loop.tsonic.calls;
    assert.deepEqual(calls.reads.map(row => [row.arm, row.member, row.kind,
      row.kind === "getter" ? row.getter.endpoint.body : row.field.decision.primary]),
    ["done", "value"].map((member, index) => [0, member, getters ? "getter" : "field",
      getters ? declarations[index].tsonic.body : declarations[index].tsonic.declaration.definition]));
    if (getters) {
      const { fixtureTypePermutation } = await import("./fixtures/types-construction.mjs");
      const { createInstantiationMeter } = await import("../../packages/host/dist/ir-program/work.js");
      const { createProjectionInventory, finishProjection } = await import("../../packages/host/dist/ir-program/program-values.js");
      const { prepareSelectedIteration } = await import("../../packages/host/dist/ir-program/instantiate-iterator.js");
      const rewrite = fixtureTypePermutation(fixture.types.viewTypes(captured.value.types));
      const meter = createInstantiationMeter(input.limits.instantiation);
      const scan = createProjectionInventory(meter, rewrite, path => assert.fail(path), null);
      const image = finishProjection(scan, prepareSelectedIteration(scan, loop.tsonic, "iterator"), rewrite);
      assert.equal(image.kind, "copied");
      assert.equal(calls.reads.some(row => rewrite.signature(row.getter.signature) !== row.getter.signature), true);
      for (const [index, row] of image.value.calls.reads.entries()) {
        const source = calls.reads[index];
        assert.deepEqual([row.arm, row.member, row.getter.endpoint.body], [source.arm, source.member, source.getter.endpoint.body]);
        assert.equal(row.getter.signature, rewrite.signature(source.getter.signature));
        assert.equal(row.getter.endpoint.signature, rewrite.signature(source.getter.endpoint.signature));
        for (const family of ["classBindings", "methodBindings", "capturedBindings", "selfBindings"])
          assert.deepEqual(row.getter.bindings[family], source.getter.bindings[family].map(binding =>
            binding.kind === "bound" ? { ...binding, type: rewrite.type(binding.type) } : binding));
      }
      const account = createAccount(input.limits.dataflow);
      const scheduled = pipelineWiring.summaries.componentsOf({ account, maximumComponentSize: input.limits.summaries.maximumComponentSize,
        get componentRefusal() { assert.fail("The actual iterator getter component fits."); } }, required);
      assert.equal(scheduled.kind, "complete");
      const decoded = structuredClone(scheduled.value);
      const roles = decoded.dependencies.filter(edge => edge.at.body === caller.body && edge.at.node === loop.id && typeof edge.reason !== "string");
      assert.deepEqual(roles, reads);
      for (const [index, edge] of roles.entries()) {
        const placed = required.dispatchAt(account, edge.dependent, edge.at, edge.reason);
        assert.equal(placed.kind, "complete");
        assert.equal(placed.value.target === reads[index].target, true);
        assert.equal(placed.value.signature, loop.tsonic.calls.reads[index].getter.signature);
        const peer = required.dispatchAt(account, edge.dependent, edge.at, { ...edge.reason, arm: 1 });
        assert.deepEqual(peer, { kind: "complete", value: null });
      }
    }
  }
});

test("declared iterator result getters retain separate zero-provided entries at their actual loop", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { summaryKey } = await import("../../packages/host/dist/ir-facts/index.js");
  const input = analysisInput(fixture, "es2024", `
    interface Step { get done():false; get value():boolean; }
    interface Cursor { next():Step; } interface Stream { [Symbol.iterator]():Cursor; }
    export function run(stream:Stream):boolean { for(const value of stream) return value; return false; }
  `, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, account);
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const { required, bodies } = typed.value;
  const caller = [...bodies.values()].find(row => row.bindings.kind === "instantiated" && row.owner.endsWith(";run]"));
  const loop = caller.root.statements.nodes.find(node => node.kind === "ForOfStatement");
  const selectedRoles = required.dependencies.filter(edge => edge.at.body === caller.body && edge.at.node === loop.id && edge.target.kind === "declared");
  assert.equal(selectedRoles.length, 4);
  for (const edge of selectedRoles) {
    const entry = required.declared.get(summaryKey(edge.target));
    assert.ok(entry.kind === "iterator" || entry.kind === "getter");
    assert.equal(entry.placement.request, entry.execution.request);
  }
  const edges = selectedRoles.filter(edge => typeof edge.reason !== "string");
  assert.deepEqual(edges.map(edge => edge.reason), [{ arm: 0, member: "done" }, { arm: 0, member: "value" }]);
  for (const [position, edge] of edges.entries()) {
    assert.equal(edge.target.kind, "declared");
    assert.equal(edge.target.execution.provided, 0);
    const row = required.declared.get(summaryKey(edge.target));
    const { getter } = loop.tsonic.calls.reads[position];
    assert.equal(row.kind, "getter");
    assert.equal(row.placement.request.definition, getter.endpoint.declaration);
    assert.equal(row.placement.signature.parameters.length, 0);
    assert.equal(getter.endpoint.body, null);
    const resolved = required.dispatchAt(account, edge.dependent, edge.at, edge.reason);
    assert.equal(resolved.kind, "complete");
    assert.equal(resolved.value.target === edge.target, true);
    assert.equal(resolved.value.signature, getter.signature);
  }
});

test("a selected synchronous loop calls its getters on the successful next result in the published MIR", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = analysisInput(fixture, "es2024", `class Step {
      get done():false {return false;} get value():boolean {return true;}
    }
    class Cursor { next():Step {return new Step();} }
    class Stream { [Symbol.iterator]():Cursor {return new Cursor();} }
    export function run():boolean { const stream=new Stream(); for (const item of stream) return item; return false; }`, ["run"]);
  const { result, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const index = result.value.index;
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const selected = chapter.bodies.find(body => body.kind === "selected" && body.tir.owner.endsWith(";run]"));
  const loop = selected.tir.root.statements.nodes.find(node => node.kind === "ForOfStatement");
  const calls = selected.mir.blocks.map(block => block.terminator).filter(term => term.kind === "call" && term.callee.kind === "iterator");
  assert.deepEqual(calls.map(call => call.callee.role), ["acquire", "next", { arm: 0, member: "done" }, { arm: 0, member: "value" }]);
  assert.equal(calls.every(call => call.tir.node === loop.id && call.arguments.length === 0 && call.unwind.kind === "escape"), true);
  assert.deepEqual(calls.slice(1).map(call => call.receiver.place), [calls[0].destination, calls[1].destination, calls[1].destination]);
  const origins = bodySummaries(resultSummaries, selected.instance).flatMap(facts => facts.arena.producers.filter(row => row.kind === "created-call-result" && row.at.node === loop.id));
  assert.deepEqual(origins.map(row => [row.callee.kind, row.callee.role, row.callee.block, row.callee.definition, row.exit]),
    calls.slice(0, 2).map(call => ["iterator", call.callee.role, selected.mir.blocks.find(block => block.terminator === call).id,
      call.callee.selection.endpoint.declaration, "return"]));

});

test("a synchronous iterator's dynamic done bypasses value and a continue repeats next, not acquisition", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = analysisInput(fixture, "es2024", `
    class Step { get done():boolean {return false;} get value():boolean {return true;} }
    class Cursor { next():Step {return new Step();} }
    class Stream { [Symbol.iterator]():Cursor {return new Cursor();} }
    export function run():boolean { const stream = new Stream();
      for (const item of stream) { if (item) continue; break; } return false; }`, ["run"]);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const { blocks, constants } = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]")).mir;
  const [acquire, next, done, value] = blocks.map(block => block.terminator).filter(term => term.kind === "call" && term.callee.kind === "iterator");
  assert.deepEqual([acquire, next, done, value].map(term => term.callee.role), ["acquire", "next", { arm: 0, member: "done" }, { arm: 0, member: "value" }]);
  const successor = id => blocks[id].terminator;
  const testDone = successor(done.next), testItem = successor(value.next);
  assert.equal(successor(acquire.next) === next && successor(next.next) === done, true);
  assert.equal(testDone.kind, "switch");
  assert.deepEqual(testDone.operand, { kind: "place", place: done.destination });
  assert.deepEqual(constants[testDone.targets[0].constant].value, { kind: "literal", value: { kind: "boolean", value: true } });
  assert.equal(successor(testDone.otherwise) === value, true);
  const completed = successor(testDone.targets[0].target);
  assert.equal(completed.kind, "goto");
  assert.equal(successor(completed.target).kind, "return");
  assert.equal(testItem.kind, "switch");
  assert.equal(successor(testItem.targets[0].target).target, acquire.next);
  assert.equal(successor(testItem.otherwise).target, completed.target);
});

test("physical iterator fields read the actual next result, not an equal-carrier acquisition", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { walk } = await import("./fixtures/lower-mir/observe.mjs");
  const sourceOf = done => `
    class Cursor {
      readonly done:${done}=false;
      readonly value:boolean=true;
      [Symbol.iterator]():Cursor { return new Cursor(); }
      next():Cursor { return new Cursor(); }
    }
    export function run():boolean {
      const cursor=new Cursor();
      for (const value of cursor) return value;
      return false;
    }`;
  const inputOf = done => {
    const source = sourceOf(done);
    const base = analysisInput(fixture, "es2024", source, ["run"]);
    return { ...base, snapshot: fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
      externalEntries: base.snapshot.contributions.externalEntries,
      libraries: fixture.sdk.getBundledLibraryClosure(["lib.es5.d.ts", "lib.es2015.iterable.d.ts"]) }) };
  };
  for (const done of ["boolean", "false"]) {
    const input = inputOf(done);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const { mir, tir } = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const loop = tir.root.statements.nodes.find(row => row.kind === "ForOfStatement");
    const calls = mir.blocks.map(block => block.terminator).filter(row => row.kind === "call" && row.callee.kind === "iterator");
    assert.deepEqual(calls.map(row => row.callee.role), ["acquire", "next"]);
    const [acquire, next] = calls;
    assert.equal(mir.places[acquire.destination].storage, mir.places[next.destination].storage);
    assert.notEqual(acquire.destination, next.destination);
    const reads = mir.places.filter(row => row.base.kind === "place" && row.base.projection.kind === "field");
    assert.deepEqual(reads.map(row => [row.base.projection.member.decision.key.value, row.base.place, row.base.tir.node]),
      [["done", next.destination, loop.id], ["value", next.destination, loop.id]]);
    assert.deepEqual(reads.map(row => row.base.projection.member.decision.primary),
      loop.tsonic.calls.reads.map(row => row.field.decision.primary));
    const [doneRead, valueRead] = reads;
    const continuation = mir.blocks[next.next];
    if (done === "boolean") {
      const control = continuation.terminator;
      assert.equal(control.kind, "switch");
      assert.deepEqual(control.operand, { kind: "place", place: doneRead.id });
      assert.equal(walk(mir, { decide: row => row.kind === "switch" ? true : "normal" }).end, "return");
      assert.equal(mir.blocks[control.targets[0].target].statements.some(row => row.value?.operand?.place === valueRead.id), false);
      assert.equal(mir.blocks[control.otherwise].statements.some(row => row.value?.operand?.place === valueRead.id), true);
    } else {
      const reached = continuation.statements.filter(row => row.value?.operand?.kind === "place"
        && reads.some(field => field.id === row.value.operand.place));
      assert.deepEqual(reached.map(row => row.value.operand.place), [doneRead.id, valueRead.id]);
    }
  }
  const lower = wiring.lowerMir.lowerToMir;
  try {
    wiring.lowerMir.lowerToMir = (deps, body, ...rest) => {
      const actual = lower(deps, body, ...rest);
      if (actual.kind !== "ok" || !body.owner.endsWith(";run]")) return actual;
      const acquire = actual.value.blocks.map(row => row.terminator).find(row => row.kind === "call" && row.callee.role === "acquire");
      const places = actual.value.places.map(row => row.base.kind === "place" && row.base.projection.kind === "field"
        ? { ...row, base: { ...row.base, place: acquire.destination } } : row);
      return { ...actual, value: { ...actual.value, places } };
    };
    assert.throws(() => analyzeHostProgram(inputOf("boolean")), error =>
      error.cause?.owner === "analyses/body" &&
      error.cause.message === "A selected held reference retains only its actual evaluated call destination.");
  } finally {
    wiring.lowerMir.lowerToMir = lower;
  }
});

test("required iterator close preserves the existing throw but replaces a pending return on close failure", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const fixture = await loadFrontFixture();
  for (const [departure, pendingThrow] of [["return item;", false], ["throw original;", true]]) {
    const input = analysisInput(fixture, "es2024", `
      class Step { get done():boolean { return false; } get value():boolean { return true; } }
      class Cursor { next():Step { return new Step(); } return():Step { throw "close failed"; } }
      class Stream { [Symbol.iterator]():Cursor { return new Cursor(); } }
      export function run(original:string):boolean {
        const stream = new Stream();
        for (const item of stream) { ${departure} }
        return false;
      }`, ["run"]);
    const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const loop = selected.tir.root.statements.nodes.find(row => row.kind === "ForOfStatement");
    const { blocks } = selected.mir;
    const calls = blocks.map(block => block.terminator).filter(row => row.kind === "call" && row.callee.kind === "iterator");
    const acquire = calls.find(row => row.callee.role === "acquire");
    const [close] = calls.filter(row => row.callee.role === "close");
    assert.deepEqual(close.receiver, { kind: "place", place: acquire.destination });
    assert.equal(close.destination, null);
    assert.equal(close.tir.node, loop.id);
    assert.equal(close.callee.selection.endpoint.declaration, loop.tsonic.calls.close.call.endpoint.declaration);
    const completion = blocks[close.next].terminator;
    assert.equal(completion.kind, "cleanup-resume");
    const entered = blocks.map(block => block.terminator).find(row => row.kind === "cleanup-enter" && row.entry === completion.entry);
    assert.equal(entered.transfer, pendingThrow ? "unwind" : "control");
    assert.equal(blocks[completion.entry].terminator === close, true);
    assert.equal(close.unwind.kind, pendingThrow ? "handler" : "carry");
    assert.equal(close.unwind.target === close.next, pendingThrow);
    const [summary] = bodySummaries(summaries, selected.instance);
    assert.equal(summary.unwinds, true);
    const origins = summary.arena.origins[summary.thrown].producers.map(id => summary.arena.producers[summary.arena.boundProducers[id].producer]);
    assert.equal(origins.length, 1);
    const [thrown] = origins;
    if (pendingThrow) assert.deepEqual([thrown.kind, thrown.index], ["parameter", 0]);
    else assert.deepEqual([thrown.kind, thrown.exit, thrown.callee.role, thrown.callee.definition],
      ["immutable-call-result", "unwind", "close", close.callee.selection.endpoint.declaration]);
  }
});

test("required iterator close crosses precisely the loop boundaries named by break and continue", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const fixture = await loadFrontFixture();
  const source = `
    class Step { get done():boolean { return false; } get value():boolean { return true; } }
    class Cursor { next():Step { return new Step(); } return():Step { return new Step(); } }
    class Stream { [Symbol.iterator]():Cursor { return new Cursor(); } }
    export function run(leave:boolean):boolean {
      const stream = new Stream();
      outer: for (const first of stream) {
        for (const second of stream) { if (leave) break outer; continue outer; }
      }
      return leave;
    }`;
  const base = analysisInput(fixture, "sdk-minimal", source, ["run"]);
  const input = { ...base, snapshot: fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
    externalEntries: base.snapshot.contributions.externalEntries,
    libraries: fixture.sdk.getBundledLibraryClosure(["lib.es5.d.ts", "lib.es2015.iterable.d.ts"]),
  }) };
  const compiled = analyzeHostProgram(input);
  assert.equal(compiled.kind, "ok", compiled.diagnostics[0]?.message);
  const chapter = compiled.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
  const outer = selected.tir.root.statements.nodes.find(row => row.kind === "LabeledStatement").statement;
  const [inner] = outer.statement.statements.nodes;
  const [branch, continued] = inner.statement.statements.nodes;
  const { blocks } = selected.mir;
  const calls = blocks.map(block => block.terminator).filter(row => row.kind === "call" && row.callee.kind === "iterator");
  for (const [departure, known] of [[branch.thenStatement, [inner.id, outer.id]], [continued, [inner.id]]]) {
    const enters = blocks.map(block => block.terminator).filter(row => row.kind === "cleanup-enter" && row.tir.node === departure.id);
    assert.equal(enters.length, known.length);
    assert.equal(enters.every(row => row.transfer === "control"), true);
    let next = enters.find(row => !enters.some(parent => blocks[parent.continuation].terminator === row));
    const closed = [];
    while (next.kind === "cleanup-enter") {
      assert.ok(closed.length < known.length);
      const call = blocks[next.entry].terminator;
      assert.equal(call.callee.role, "close");
      const own = calls.find(row => row.tir.node === call.tir.node && row.callee.role === "acquire");
      assert.deepEqual(call.receiver, { kind: "place", place: own.destination });
      closed.push(call.tir.node);
      next = blocks[next.continuation].terminator;
    }
    assert.deepEqual(closed, known);
    assert.equal(next.kind, "goto");
    if (departure === continued) assert.equal(blocks[next.target].terminator.callee.role, "next");
  }
});

test("iterator dependencies belong to the loop, its acquired receiver and the actual per-role execution", async tester => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { pipelineWiring } = await import("../../packages/host/dist/pipeline/wiring.js");
  const { accountFailure, chargeResultEntries, chargeWork, createAccount, remainingWork } = await import("../../packages/host/dist/dataflow/index.js");
  const { InvocationAccount } = await import("../../packages/host/dist/dataflow/account.js");
  const { summaryKey } = await import("../../packages/host/dist/ir-facts/index.js");
  const { bindDeclaredSummary } = await import("../../packages/host/dist/summaries/index.js");
  const discovered = pipelineWiring.summaries.dependenciesOf;
  let cut = null;
  let dimension;
  let roles = [];
  const exhaust = account => {
    const { limits, entries } = InvocationAccount.stateOf(account);
    assert.equal(dimension === "work" ? chargeWork(account, remainingWork(account))
      : chargeResultEntries(account, limits.maximumResultEntries - entries), null);
  };
  const unread = value => new Proxy(value, { get: () => assert.fail("No iterator operand is readable after its original stop.") });
  tester.mock.method(pipelineWiring.summaries, "dependenciesOf", (deps, input) => discovered({ ...deps,
    iteratorAt: (at, loop, acquire) => {
      roles.push("acquire");
      if (cut === "acquire") {
        exhaust(deps.account);
        const stop = deps.iteratorAt(unread(at), unread(loop), unread(acquire));
        assert.equal(stop === accountFailure(deps.account) && stop.kind === "resource-limit" && stop.dimension === dimension, true);
        return stop;
      }
      const selected = deps.iteratorAt(at, loop, acquire);
      assert.equal(selected.kind, "complete");
      return { kind: "complete", value: { ...selected.value, onIterator: (role, application) => {
        roles.push(role);
        if (cut !== role) return selected.value.onIterator(role, application);
        exhaust(deps.account);
        const stop = selected.value.onIterator(role, dimension === "work" ? unread(application) : application);
        assert.equal(stop.kind === "resource-limit" && stop.dimension === dimension && selected.value.onIterator(role, unread(application)) === stop, true);
        return stop;
      } } };
    } }, input));
  const sources = [
    ["declared", "interface Step{done?:false;value:boolean;} interface End{done:true;value:undefined;} "
      + "interface Cursor{next(...values:boolean[]):Step|End;return?(reason?:boolean):End;} interface Stream{[Symbol.iterator](option?:boolean):Cursor;} "
      + "export function run(input:Stream):boolean{for(const x of input){if(x)return x;}return false;}"],
    ["body", "class Step{done:false=false;value:boolean=true;} class Cursor{next():Step{return new Step();}} "
      + "class Stream{[Symbol.iterator]():Cursor{return new Cursor();}} "
      + "export function run():boolean{const input=new Stream();for(const x of input){if(x)return x;}return false;}"],
  ];
  for (const [kind, source] of sources) {
    const input = analysisInput(fixture, "es2024", source, ["run"]);
    const type = () => {
      const capture = captureSourceBarrier(input);
      assert.equal(capture.kind, "ok");
      return typeSourceBarrier(input, capture.value, createAccount(input.limits.dataflow));
    };
    cut = null; roles = [];
    const typed = type();
    assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
    const { required } = typed.value;
    const body = [...typed.value.bodies.values()].find(row => row.owner.endsWith(";run]") && row.bindings.kind === "instantiated");
    const loop = body.root.statements.nodes.find(row => row.kind === "ForOfStatement");
    const edges = required.dependencies.filter(edge => edge.at.body === body.body && edge.at.node === loop.id);
    const expected = kind === "declared" ? ["acquire", "next", "close"] : ["acquire", "next"];
    assert.deepEqual(roles, expected);
    assert.deepEqual(edges.map(edge => edge.reason), expected);
    const schedule = pipelineWiring.summaries.componentsOf({ account: createAccount(input.limits.dataflow),
      maximumComponentSize: input.limits.summaries.maximumComponentSize, get componentRefusal() { assert.fail("The component fits."); } }, required);
    assert.equal(schedule.kind, "complete");
    const decoded = structuredClone(schedule.value);
    assert.deepEqual(decoded.dependencies.filter(edge => edge.at.body === body.body && edge.at.node === loop.id)
      .map(edge => [edge.reason, summaryKey(edge.target)]), edges.map(edge => [edge.reason, summaryKey(edge.target)]));
    const calls = loop.tsonic.calls;
    for (const edge of edges) {
      const call = edge.reason === "close" ? calls.close.call : calls[edge.reason];
      const target = edge.target;
      assert.equal(target.kind, kind);
      assert.equal(target.execution.provided, 0);
      assert.equal(required.operations.some(operation => operation === target), true);
      const dispatch = required.dispatchAt(createAccount(input.limits.dataflow), edge.dependent, edge.at, edge.reason);
      assert.equal(dispatch.kind, "complete");
      assert.equal(dispatch.value.target === target, true);
      if (kind === "body") {
        assert.equal(dispatch.value.signature, call.signature);
        assert.equal(target.execution.instance.body, call.endpoint.body);
      } else {
        const entry = required.declared.get(summaryKey(target));
        assert.equal(dispatch.value.signature, entry.placement.signature.id);
        assert.equal(entry.kind, "iterator");
        assert.equal(entry.placement.request.definition, call.endpoint.declaration);
        assert.equal(entry.placement.signature.id, call.signature);
        const formal = entry.placement.signature.parameters[0];
        assert.equal(formal.kind, edge.reason === "next" ? "rest" : "optional");
        const bind = transport => bindDeclaredSummary({ account: createAccount(input.limits.dataflow), source: entry.source, transport,
          signature: entry.placement.signature, callables: [] }, { kind: "unknown", execution: entry.execution,
          scope: entry.scope, bindingDependent: entry.scope.selfOwners.length !== 0, suspends: false });
        const bound = bind(entry);
        assert.equal(bound.kind, "complete");
        assert.equal(bound.value.kind, "ok");
        const context = bound.value.value.arena.contexts[0];
        assert.notEqual(context.receiver, null);
        assert.deepEqual(context.arguments.map(argument => argument.kind), [formal.kind === "rest" ? "provided" : "omitted"]);
        const other = required.declared.get(summaryKey(edges.find(other => other.reason !== edge.reason).target));
        assert.throws(() => bind(other), /its applied zero-operand entry/u);
        assert.throws(() => bind({ ...entry, application: { ...entry.application, origin: other.application.origin } }), /its applied zero-operand entry/u);
      }
    }
    for (dimension of ["work", "result-entries"]) for (const [index, role] of expected.entries()) {
      cut = role; roles = [];
      assert.equal(type().kind, "refused");
      assert.deepEqual(roles, expected.slice(0, index + 1));
    }
  }
});

test("an iterator cannot borrow a merged receiver binding from an equal-signature peer", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { accountFailure, createAccount, remainingWork } = await import("../../packages/host/dist/dataflow/index.js");
  const { tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js");
  const input = analysisInput(fixture, "es2024", `
    interface Item { done: false; value: boolean; }
    interface Cursor<T> { next(): Item; }
    interface Cursor<T> { contents: T; }
    interface Stream<T> { [Symbol.iterator](): Cursor<T>; }
    export function run(first: Stream<boolean>, second: Stream<string>): boolean {
      for (const value of first) { if (value) return value; }
      for (const value of second) { if (value) return value; }
      return false;
    }
  `, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const ready = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(ready.kind, "ok");
  const body = [...ready.value.bodies.values()].find(row => row.owner.endsWith(";run]"));
  const [first, second] = body.root.statements.nodes;
  const firstPlan = first.tsonic;
  const [selected, peer] = [firstPlan.calls.next, second.tsonic.calls.next];
  assert.equal(selected.signature, peer.signature);
  assert.deepEqual(selected.endpoint, peer.endpoint);
  assert.equal(selected.bindings.classBindings.length, 1);
  assert.equal(peer.bindings.classBindings.length, 1);
  assert.equal(selected.bindings.classBindings[0].parameter, peer.bindings.classBindings[0].parameter);
  assert.notEqual(selected.bindings.classBindings[0].type, peer.bindings.classBindings[0].type);
  const types = captured.value.types;
  const receiver = fixture.types.readSignature(types, firstPlan.calls.acquire.signature).result;
  assert.equal(fixture.types.readType(types, receiver).kind, "merged-interface");
  const acquireSelf = firstPlan.calls.acquire.bindings.selfBindings;
  assert.equal(acquireSelf.length, 1);
  assert.notEqual(acquireSelf[0].owner, selected.bindings.selfBindings[0].owner);
});

test("native string addition and compound assignment retain their operands, result and allocation failure", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount, accountFailure } = await import("../../packages/host/dist/dataflow/index.js");
  const { InvocationAccount } = await import("../../packages/host/dist/dataflow/account.js");
  const source = 'export function combine(left:string,right:string):string { return left+right; }' +
    'export function accumulate(id:string):string { let out=""; try { out+=id; } finally { out+="."; } return out; }' +
    'export function recover(left:string,right:string):string { try { left+=right; } catch { return left; } return left; }' +
    'export function forward(left:string,right:string):string { return combine(left,right); }';
  for (const allocationFailure of ["abort", "observable"]) {
    const input = analysisInput(fixture, "sdk-minimal", source, ["combine", "accumulate", "recover", "forward"]);
    input.snapshot = { ...input.snapshot, nativeFacts: { ...input.snapshot.nativeFacts, allocationFailure } };
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
    const account = createAccount(input.limits.dataflow);
    const ready = typeSourceBarrier(input, captured.value, account);
    assert.equal(ready.kind, "ok", JSON.stringify(ready.diagnostics));
    const bodies = [...ready.value.bodies.values()];
    const combine = bodies.find(row => row.owner.endsWith(";combine]"));
    const accumulate = bodies.find(row => row.owner.endsWith(";accumulate]"));
    const expression = combine.root.statements.nodes[0].expression;
    const [, protectedStatement] = accumulate.root.statements.nodes;
    const selections = [expression.tsonic.operation.decision.decision,
      ...[protectedStatement.tryBlock, protectedStatement.finallyBlock].map(block =>
        block.statements.nodes[0].expression.tsonic.calculation.decision.decision)];
    const result = selections[0].result;
    assert.deepEqual(fixture.types.readType(captured.value.types, result), { kind: "string" });
    for (const selection of selections) {
      assert.deepEqual(selection.operation, { kind: "string-operator", operator: "+" });
      assert.equal(selection.result, result);
      assert.deepEqual(selection.execution, { kind: "invocation", writesStorage: false,
        failure: allocationFailure === "abort" ? "abort" : "unwind" });
    }
    assert.deepEqual(selections[0].operands, [expression.left.tsonic.convertedType, expression.right.tsonic.convertedType]);
    const { result: analysis, summaries } = observeAnalysis(() => analyzeTypedSource(input, ready.value, account));
    assert.equal(analysis.kind, "ok", JSON.stringify(analysis.diagnostics));
    const { mir } = analysis.value;
    const summary = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === accumulate.body);
    const graph = mir.get(fixture.types.instanceKey(summary.key.execution.instance));
    const computed = graph.blocks.map(block => block.terminator).filter(row => row.kind === "invoke");
    assert.equal(computed.length, 2);
    assert.notEqual(computed[0].tir.node, computed[1].tir.node);
    for (const term of computed) {
      assert.equal(term.operation.decision.operation.operator, "+");
      assert.equal(graph.places[term.destination].storage, term.operation.decision.result);
      assert.equal(term.unwind.kind === "abort", allocationFailure === "abort");
    }
    const returned = summary.arena.origins[summary.result].producers.map(bound => summary.arena.producers[summary.arena.boundProducers[bound].producer]);
    assert.deepEqual(returned.map(row => [row.kind, row.at?.node]), [["immutable-operation-result", protectedStatement.finallyBlock.statements.nodes[0].expression.id]]);
    const resultKinds = name => {
      const body = bodies.find(row => row.owner.endsWith(`;${name}]`));
      const answer = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === body.body);
      return answer.arena.origins[answer.result].producers.map(bound => answer.arena.producers[answer.arena.boundProducers[bound].producer].kind).sort();
    };
    assert.deepEqual(resultKinds("forward"), ["immutable-call-result"]);
    assert.deepEqual(resultKinds("recover"), allocationFailure === "abort" ? ["immutable-operation-result"] : ["immutable-operation-result", "parameter"]);
    const program = analyzeHostProgram(input);
    assert.equal(program.kind, "ok", JSON.stringify(program.diagnostics));
  }
});

test("forming a source handle returns its bound value independently of its computation's finite exit", async () => {
  const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(value:T)=>void):void;}" }];
  for (const finite of [true, false]) for (const policy of ["when-first-driven", "at-creation"]) {
    const source = 'async function build(x:string):Promise<string>{' + (finite ? "return x;" : "for(;;){}") +
      '} export function observe(x:string):Promise<string>{return build(x);}';
    const base = await buildNativeInt32Input(fixture, source, true, ["observe"], {}, libraries);
    const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: sameHandleActivation(policy),
      allocationFailure: finite ? "observable" : "abort" } } };
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
    const account = createAccount(input.limits.dataflow);
    const typed = typeSourceBarrier(input, captured.value, account);
    assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
    const { result: analysis, summaries } = observeAnalysis(() => analyzeTypedSource(input, typed.value, account));
    assert.equal(analysis.kind, "ok", JSON.stringify(analysis.diagnostics));
    const { mir } = analysis.value;
    const selected = name => summaries.find(value => value.key.kind === "body"
      && typed.value.bodies.get(fixture.types.instanceKey(value.key.execution.instance)).owner.endsWith(`;${name}]`));
    const computation = selected("build");
    assert.equal(computation.returns, finite);
    const caller = selected("observe");
    assert.equal(caller.returns, true);
    const graph = mir.get(fixture.types.instanceKey(caller.key.execution.instance));
    const call = graph.blocks.find(row => row.terminator.kind === "call");
    assert.equal(call.terminator.unwind.kind, "escape");
    assert.equal(caller.unwinds, true);
    assert.equal(call.terminator.callee.resolution.decision.activation, policy);
    const parsed = structuredClone(caller);
    const copied = parsed;
    const [identity] = copied.arena.origins[copied.result].producers;
    const bound = copied.arena.boundProducers[identity];
    assert.deepEqual(copied.initialization.points.filter(point => point.kind === "completed").map(point =>
      [point.handle.owner, point.handle.producer, point.computation, point.exit]), ["return", "unwind"].map(exit =>
      [{ kind: "summary", key: copied.key }, identity, computation.key.execution, exit]));
    const producer = copied.arena.producers[bound.producer];
    assert.deepEqual([producer.kind, producer.at.node, producer.block], ["handle-formation", call.terminator.tir.node, call.id]);
    const [argument] = copied.arena.contexts[bound.context].arguments;
    assert.equal(argument.kind, "provided");
    assert.deepEqual(copied.arena.origins[argument.origins].producers.map(id =>
      copied.arena.producers[copied.arena.boundProducers[id].producer].kind), ["parameter"]);
    const published = analyzeHostProgram(input);
    assert.equal(published.kind, "ok", JSON.stringify(published.diagnostics));
  }
});

test("escaping handles of one suspended body retain their separate supplied and omitted computation entries", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "async function read(x:string,y:string=x):Promise<string>{return y;} "
    + "export function make(x:string,flag:boolean):Promise<string>{if(flag){return read(x);}return read(x,x);}";
  const base = await buildNativeInt32Input(fixture, source, true, ["make"], {}, libraries);
  for (const handleActivation of ["at-creation", "when-first-driven"]) {
    const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: sameHandleActivation(handleActivation) } } };
    const account = createAccount(input.limits.dataflow);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const typed = typeSourceBarrier(input, captured.value, account);
    assert.equal(typed.kind, "ok");
    const { result: analyzed, summaries } = observeAnalysis(() => analyzeTypedSource(input, typed.value, account));
    assert.equal(analyzed.kind, "ok");
    const actual = summaries.filter(summary => summary.key.kind === "body");
    const selected = name => actual.filter(summary => typed.value.bodies.get(fixture.types.instanceKey(summary.key.execution.instance)).owner.endsWith(";" + name + "]"));
    const maker = structuredClone(selected("make")[0]);
    const read = selected("read").map(summary => summary.key.execution).sort((left, right) => left.provided - right.provided);
    assert.deepEqual(read.map(entry => entry.provided), [1, 2]);
    assert.deepEqual(read[0].instance, read[1].instance);
    const summary = maker;
    const completions = summary.initialization.points.filter(point => point.kind === "completed");
    assert.deepEqual(completions.map(point => [point.exit, point.computation]), read.flatMap(entry => [["return", entry], ["unwind", entry]]));
    assert.notEqual(completions[0].handle.producer, completions[2].handle.producer);
  }
});

test("a suspended static write belongs only to the escaping handle's corresponding completion", async () => {
  const { accountFailure } = await import("../../packages/host/dist/dataflow/index.js");
  const { InvocationAccount } = await import("../../packages/host/dist/dataflow/account.js");
  const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  for (const [body, exit, keep] of [
    ["written=true;return value;", "return", true],
    ["written=true;return value;", "return", false],
    ["if(value){written=true;throw value;}return value;", "unwind", true],
  ]) for (const handleActivation of ["at-creation", "when-first-driven"]) {
    const source = `let written:boolean; async function fill(value:boolean):Promise<boolean>{${body}}` +
      (keep ? "export function observe(v:boolean):Promise<boolean>{return fill(v);}"
      : "export function observe(v:boolean):boolean{fill(v);return v;}");
    const base = await buildNativeInt32Input(fixture, source, true, ["observe"], {}, libraries);
    const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: sameHandleActivation(handleActivation) } } };
    const account = createAccount(input.limits.dataflow);
    const capture = captureSourceBarrier(input);
    assert.equal(capture.kind, "ok", JSON.stringify(capture.diagnostics));
    const typed = typeSourceBarrier(input, capture.value, account);
    assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
    const { result: analyzed, summaries } = observeAnalysis(() => analyzeTypedSource(input, typed.value, account));
    assert.equal(analyzed.kind, "ok", JSON.stringify(analyzed.diagnostics));
    const caller = summaries.find(value => value.key.kind === "body"
      && typed.value.bodies.get(fixture.types.instanceKey(value.key.execution.instance)).owner.endsWith(";observe]"));
    const { cells, points, rows } = caller.initialization;
    assert.deepEqual(cells.map(id => caller.arena.cells[id].role.declaration.definition.endsWith(";written]")), [true]);
    const written = points.flatMap((point, index) => rows.filter(row => row.point === index && row.cell !== null && row.condition === 1)
      .map(row => [point.kind, point.exit, row.cell]));
    assert.deepEqual(written, keep ? [["completed", exit, 0]] : []);
    assert.deepEqual(points.filter(point => point.kind === "completed").map(point => point.exit), keep ? ["return", "unwind"] : []);
    assert.equal(caller.arena.producers.some(producer => producer.kind === "handle-formation"), keep);
    if (keep) {
      const completed = points.filter(point => point.kind === "completed");
      assert.equal(completed[0].computation, completed[1].computation);
      const original = typed.value.bodies.get(fixture.types.instanceKey(completed[0].computation.instance));
      assert.equal(original.owner.endsWith(";fill]"), true);
    }
    const published = analyzeHostProgram(input);
    assert.equal(published.kind, "ok", JSON.stringify(published.diagnostics));
  }
});

test("await credits only its actual bound completion on paths that reach the corresponding exit", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { checkActualBodyRoundCuts } = await import("./fixtures/body-round-cuts.mjs");
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const creator = "let written:boolean; async function fill(value:boolean):Promise<boolean>{written=true;return value;}"
    + "async function reset(value:boolean):Promise<boolean>{written=false;return value;}"
    + "async function leave(value:boolean):Promise<boolean>{return value;}";
  for (const [statements, succeeds] of [
    ["await fill(v);", true],
    ["await (v?fill(v):reset(v));", true],
    ["await (v?leave(v):fill(v));", false],
    ["await (v?fill(v):leave(v));", false],
    ["if(v){await fill(v);}else{written=false;}", true],
    ["if(v){await fill(v);}", false],
    ["fill(v);", false],
    ["try{await fill(v);}catch{return written;}", false],
  ]) {
    const source = creator + "export async function observe(v:boolean):Promise<boolean>{" + statements + "return written;}";
    const base = await buildNativeInt32Input(fixture, source, true, ["observe"], {}, libraries);
    for (const handleActivation of ["at-creation", "when-first-driven"]) {
      const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: sameHandleActivation(handleActivation) } } };
      const answer = analyzeHostProgram(input);
      if (succeeds) assert.equal(answer.kind, "ok", JSON.stringify(answer.diagnostics));
      else {
        assert.notEqual(answer.kind, "ok", statements);
        assert.deepEqual(answer.diagnostics.map(row => row.message), ["Static storage can be read before it is initialized."], statements);
      }
      if (statements === "await (v?fill(v):reset(v));" && handleActivation === "when-first-driven")
        await checkActualBodyRoundCuts(() => analyzeHostProgram(input), row => row.tir.owner.endsWith(";observe]"));
    }
  }
});

test("a discarded handle's source initialization need is only checked at creation under the eager policy", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "let unopened:boolean; async function idle():Promise<boolean>{return unopened;}"
    + "async function z(value:boolean):Promise<boolean>{return value;}"
    + "async function a(value:boolean):Promise<boolean>{return value;}"
    + "export async function observe(value:boolean):Promise<boolean>{idle();return await (value?z(value):a(value));}";
  const base = await buildNativeInt32Input(fixture, source, true, ["observe"], {}, libraries);
  for (const handleActivation of ["when-first-driven", "at-creation"]) {
    const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: sameHandleActivation(handleActivation) } } };
    const published = analyzeHostProgram(input);
    if (handleActivation === "at-creation") {
      assert.equal(published.kind, "refused");
      assert.deepEqual(published.diagnostics.map(row => row.code.rendered), ["TSONIC_STATIC_READ_BEFORE_INITIALIZATION"]);
      const file = input.snapshot.source.input.packages.files.find(file => file.text.endsWith(source));
      assert.equal(published.diagnostics[0].site.origin.start, file.text.indexOf("return unopened") + "return ".length);
      continue;
    }
    assert.equal(published.kind, "ok", JSON.stringify(published.diagnostics));
    const chapter = published.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";observe]"));
    const terms = caller.mir.blocks.map(row => row.terminator);
    assert.equal(terms.filter(row => row.kind === "await").length, 1);
    assert.equal(terms.filter(row => row.kind === "call" && row.callee.kind === "direct").length, 3);
  }
});

test("a task and both iterator families retain independent activation in one execution", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const [library] = suspensionLibrary();
  const libraries = [{ ...library, text: library.text + `
    interface AsyncGenerator<T,TReturn=any,TNext=unknown> {
      next(value:TNext):Promise<Step<T|TReturn>>; return(value:TReturn):Promise<Step<T|TReturn>>;
    }
  ` }];
  const source = `
    let taskState:boolean;
    let iteratorState:boolean;
    let asyncIteratorState:boolean;
    async function task():Promise<boolean>{ return taskState; }
    function* iterator():Generator<boolean,boolean,boolean>{ return iteratorState; }
    async function* asyncIterator():AsyncGenerator<boolean,boolean,boolean>{ return asyncIteratorState; }
    export async function observe(value:boolean):Promise<boolean>{
      taskState=value;
      let held:Generator<boolean,boolean,boolean>;
      held=iterator();
      asyncIterator();
      return await task();
    }`;
  const base = await buildNativeInt32Input(fixture, source, true, ["observe"], {}, libraries);
  const run = handleActivation => analyzeHostProgram({ ...base, snapshot: { ...base.snapshot,
    nativeFacts: { ...base.snapshot.nativeFacts, handleActivation } } });
  const activation = { async: "at-creation", generator: "when-first-driven", "async-generator": "when-first-driven" };
  const outcome = run(activation);
  assert.equal(outcome.kind, "ok", JSON.stringify(outcome.diagnostics));
  const chapter = outcome.value.modules.find(row => row.module === base.snapshot.entryPoint);
  const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";observe]"));
  const operations = caller.mir.blocks.map(block => block.terminator).filter(term => term.kind === "call");
  assert.deepEqual(operations.map(term => term.callee.resolution.decision.activation), ["when-first-driven", "when-first-driven", "at-creation"]);
  assert.equal(caller.mir.blocks.filter(block => block.terminator.kind === "await").length, 1);

  const file = base.snapshot.source.input.packages.files.find(file => file.text.endsWith(source));
  for (const [family, storage] of [["generator", "iteratorState"], ["async-generator", "asyncIteratorState"]]) {
    const crossed = run({ ...activation, [family]: "at-creation" });
    assert.equal(crossed.kind, "refused");
    assert.deepEqual(crossed.diagnostics.map(row => row.code.rendered), ["TSONIC_STATIC_READ_BEFORE_INITIALIZATION"]);
    assert.equal(crossed.diagnostics[0].site.origin.start, file.text.indexOf("return " + storage) + "return ".length);
  }

  const placed = await buildNativeInt32Input(fixture, source.replace(
    "let held:Generator<boolean,boolean,boolean>;\n      held=iterator();", "const held=iterator();"
  ), true, ["observe"], {}, libraries);
  const placedInput = { ...placed, snapshot: { ...placed.snapshot,
    nativeFacts: { ...placed.snapshot.nativeFacts, handleActivation: activation } } };
  const { result: initialized, summaries } = observeAnalysis(() => analyzeHostProgram(placedInput));
  assert.equal(initialized.kind, "ok", JSON.stringify(initialized.diagnostics));
  const initializedChapter = initialized.value.modules.find(row => row.module === placedInput.snapshot.entryPoint);
  const initializedCaller = initializedChapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";observe]"));
  const initializer = initializedCaller.mir.blocks.map(block => block.terminator).find(term => term.kind === "call" && term.callee.kind === "body");
  assert.ok(initializer);
  assert.notEqual(initializer.destination, null);
  const selectedInitializer = initializedChapter.bodies.find(row => row.kind === "selected"
    && fixture.types.sameInstance(row.tir, initializer.callee.instance));
  const selectedCall = selectedInitializer.mir.blocks.map(block => block.terminator).find(term => term.kind === "call");
  assert.equal(selectedCall.callee.resolution.decision.activation, "when-first-driven");
  const returned = summaries.find(summary => summary.key.kind === "body" && summary.key.execution.provided === 0
    && fixture.types.sameInstance(summary.key.execution.instance, initializer.callee.instance));
  const origins = returned.arena.origins[returned.result];
  assert.deepEqual([origins.kind, origins.includesAbsence, origins.producers.length], ["complete", false, 1]);
  const producer = returned.arena.producers[returned.arena.boundProducers[origins.producers[0]].producer];
  assert.equal(producer.kind, "handle-formation");
  assert.deepEqual(producer.at, selectedCall.tir);

  const eager = analyzeHostProgram({ ...placedInput, snapshot: { ...placedInput.snapshot,
    nativeFacts: { ...placedInput.snapshot.nativeFacts, handleActivation: { ...activation, generator: "at-creation" } } } });
  assert.equal(eager.kind, "refused");
  assert.deepEqual(eager.diagnostics.map(row => row.code.rendered), ["TSONIC_STATIC_READ_BEFORE_INITIALIZATION"]);
});

test("lazy handles start only on a possible first drive of that actual held value", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  for (const [statements, suspensions] of [
    ["await held;await held;", 2],
    ["other=held;await other;await held;", 2],
    ["await held;other=held;await other;", 2],
    ["await held;held=read(v);await held;", 2],
    ["if(v){await held;}await held;", 2],
    ["if(v){await held;}else{await held;}await held;", 3],
    ["while(v){await held;held=read(v);}await held;", 2],
    ["other=read(!v);await other;await held;", 2],
    ["if(v){await held;}else{held=read(!v);}await held;", 2],
    ["other=held;if(v){other=read(!v);}await other;await held;", 2],
    ["if(v){await held;}else{held=incoming;}await held;", 2],
    ["while(v){other=held;held=read(!v);await other;}await held;", 2],
  ]) {
    const source = "async function read(v:boolean):Promise<boolean>{return v;}"
      + "export async function observe(v:boolean,incoming:Promise<boolean>):Promise<boolean>{let held:Promise<boolean>;let other:Promise<boolean>;held=read(v);"
      + statements + "return v;}";
    const base = await buildNativeInt32Input(fixture, source, true, ["observe"], {}, libraries);
    const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: sameHandleActivation("when-first-driven") } } };
    const account = createAccount(input.limits.dataflow);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const typed = typeSourceBarrier(input, captured.value, account);
    assert.equal(typed.kind, "ok");
    const analyzed = analyzeTypedSource(input, typed.value, account);
    assert.equal(analyzed.kind, "ok", statements);
    const { mir } = analyzed.value;
    const selected = [...typed.value.bodies.values()].find(row => row.bindings.kind === "instantiated" && row.owner.endsWith(";observe]"));
    const graph = mir.get(fixture.types.instanceKey(selected));
    const events = graph.blocks.filter(row => row.terminator.kind === "await");
    assert.equal(events.length, suspensions, statements);
    if (statements === "other=held;await other;await held;") {
      const { formHeld, assignHeld, driveHeld, heldAt } = await import("../../packages/host/dist/analyses/body/drive-holdings.js");
      const { exposedLocals } = await import("../../packages/host/dist/analyses/body/held-aliases.js");
      const { verificationStops } = await import("./fixtures/facts-verification.mjs");
      const formation = graph.blocks.find(row => row.terminator.kind === "call" && row.terminator.destination !== null);
      const formed = formation.terminator;
      const bound = formation.id;
      const [first, second] = events;
      const assignments = first.statements.filter(statement => statement.kind === "assign");
      assert.equal(assignments.length, 2);
      const unread = new Proxy(graph, { get() { assert.fail("A refused formation cannot reopen the source body."); } });
      verificationStops(meter => {
        const checkStop = stop => {
          assert.equal(formHeld(meter, unread, null, null, formed.destination, bound), stop);
          return stop;
        };
        const exposed = exposedLocals(graph, meter);
        if (exposed.kind !== "complete") return checkStop(exposed);
        let state = formHeld(meter, graph, exposed.value, null, formed.destination, bound);
        if (state.kind !== "complete") return checkStop(state);
        for (const transfer of assignments) {
          assert.equal(transfer.value.kind, "use");
          state = assignHeld(meter, graph, exposed.value, state.value, transfer.place, transfer.value.operand);
          if (state.kind !== "complete") return checkStop(state);
        }
        const before = heldAt(graph, state.value, first.terminator.operand);
        assert.equal(before.has(bound), true);
        assert.equal(heldAt(graph, state.value, second.terminator.operand) === before, true);
        const after = driveHeld(meter, graph, state.value, first.terminator.operand);
        if (after.kind !== "complete") return checkStop(after);
        assert.equal(heldAt(graph, after.value, second.terminator.operand).size, 0);
        assert.equal(before.has(bound), true);
        return after;
      });
    }
  }
});

test("a lazy computation checks its original static read on entry to the drive, before either exit", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const prefix = "let written:boolean; async function read():Promise<boolean>{return written;}"
    + "async function fill():Promise<boolean>{written=true;return true;}";
  for (const [statements, lazy, eager] of [
    ["await read();written=v;", false, false],
    ["written=v;await read();", true, true],
    ["read();written=v;", true, false],
    ["if(v){await read();}written=v;", false, false],
    ["await (v?fill():read());written=v;", false, false],
    ["await (v?read():fill());written=v;", false, false],
    ["await (v?read():read());written=v;", false, false],
    ["await read();await read();written=v;", false, false],
    ["let held:Promise<boolean>;held=read();written=v;await held;", true, false],
    ["let held:Promise<boolean>;held=read();await held;written=v;", false, false],
    ["await fill();await read();", true, true],
  ]) {
    const source = prefix + "export async function observe(v:boolean):Promise<boolean>{" + statements + "return v;}";
    const base = await buildNativeInt32Input(fixture, source, true, ["observe"], {}, libraries);
    for (const [handleActivation, succeeds] of [["when-first-driven", lazy], ["at-creation", eager]]) {
      const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: sameHandleActivation(handleActivation) } } };
      const outcome = analyzeHostProgram(input);
      if (succeeds) assert.equal(outcome.kind, "ok", JSON.stringify(outcome.diagnostics));
      else {
        assert.notEqual(outcome.kind, "ok", handleActivation + ": " + statements);
        assert.deepEqual(outcome.diagnostics.map(row => row.message), ["Static storage can be read before it is initialized."]);
        const [diagnostic] = outcome.diagnostics;
        const file = input.snapshot.source.input.packages.files.find(file => file.text.endsWith(source));
        assert.equal(diagnostic.site.origin.start, file.text.indexOf("return written") + "return ".length);
        const propagation = diagnostic.related.find(row => row.message === "The called execution carries this initialization need.");
        const at = propagation.site.origin;
        const entered = file.text.slice(at.start, at.start + at.length);
        if (handleActivation === "when-first-driven") assert.ok(entered.startsWith("await "), entered);
        else assert.equal(entered, "read()");
      }
    }
  }
});

test("a forwarded factory handle keeps its own deferred static read and its exit-specific write", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const prefix = "let written:boolean; async function read():Promise<boolean>{return written;} "
    + "async function fill():Promise<boolean>{written=true;return true;} "
    + "function make():Promise<boolean>{return read();} function relay():Promise<boolean>{return make();} "
    + "function writer():Promise<boolean>{return fill();} ";
  for (const [statements, lazy, eager] of [
    ["let held:Promise<boolean>;held=relay();written=v;await held;", true, false],
    ["let held:Promise<boolean>;held=relay();await held;written=v;", false, false],
    ["relay();written=v;", true, false],
    ["written=v;await relay();", true, true],
    ["await writer();await relay();", true, true],
    ["writer();await relay();written=v;", false, false],
  ]) {
    const source = prefix + "export async function observe(v:boolean):Promise<boolean>{" + statements + "return v;}";
    const base = await buildNativeInt32Input(fixture, source, true, ["observe"], {}, libraries);
    for (const [handleActivation, succeeds] of [["when-first-driven", lazy], ["at-creation", eager]]) {
      const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: sameHandleActivation(handleActivation) } } };
      const result = analyzeHostProgram(input);
      assert.equal(result.kind, succeeds ? "ok" : "refused", handleActivation + ": " + statements + " " + JSON.stringify(result.diagnostics));
      if (succeeds) continue;
      assert.deepEqual(result.diagnostics.map(row => row.message), ["Static storage can be read before it is initialized."]);
      const file = input.snapshot.source.input.packages.files.find(file => file.text.endsWith(source));
      assert.equal(result.diagnostics[0].site.origin.start, file.text.indexOf("return written") + "return ".length);
    }
  }
});

test("escaped cell needs keep the sibling write at the original read and the actual first drive", async () => {
  const { accountFailure, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "let earlier:boolean;let required:boolean;async function read():Promise<boolean>{earlier=true;return required;}"
    + "function make():Promise<boolean>{return read();}function relay():Promise<boolean>{return make();}"
    + "async function observe():Promise<boolean>{return await relay();}"
    + "export async function entry():Promise<boolean>{required=true;return await observe();}";
  const base = await buildNativeInt32Input(fixture, source, true, ["entry"], {}, libraries);
  const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: sameHandleActivation("when-first-driven") } } };
  const account = createAccount(input.limits.dataflow);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const typed = typeSourceBarrier(input, captured.value, account);
  assert.equal(typed.kind, "ok");
  const { result: analysis, summaries } = observeAnalysis(() => analyzeTypedSource(input, typed.value, account));
  assert.equal(analysis.kind, "ok", JSON.stringify(analysis.diagnostics));
  const selected = name => summaries.find(value =>
    value.key.kind === "body" && typed.value.bodies.get(fixture.types.instanceKey(value.key.execution.instance)).owner.endsWith(";" + name + "]"));
  for (const [name, kind] of [["make", "drive-cell-need"], ["relay", "drive-cell-need"], ["observe", "need"]]) {
    const parsed = structuredClone(selected(name));
    const summary = parsed;
    const table = summary.initialization;
    const position = table.points.findIndex(point => point.kind === kind);
    assert.notEqual(position, -1, name);
    const need = table.points[position];
    const credits = table.rows.filter(row => row.point === position && row.cell !== null);
    assert.deepEqual(credits.map(row => [summary.arena.cells[table.cells[row.cell]].role.declaration.definition.endsWith(";earlier]"), row.condition]), [[true, 1]], name);
    assert.equal(summary.arena.cells[table.cells[need.cell]].role.declaration.definition.endsWith(";required]"), true, name);
  }
});

test("two enclosing lazy drives preserve a still-required static read without demanding the transitive factory again", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { pipelineWiring } = await import("../../packages/host/dist/pipeline/wiring.js");
  const { summaryKey } = await import("../../packages/host/dist/ir-facts/index.js");
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const prefix = "let original:boolean;async function reading():Promise<boolean>{return original;}"
    + "function create():Promise<boolean>{return reading();}function forward():Promise<boolean>{return create();}"
    + "async function observe(value:boolean):Promise<boolean>{await forward();return value;}";
  for (const [before, after, ok] of [["original=true;", "", true], ["", "original=true;", false]]) {
    const source = prefix + "export async function outer(value:boolean):Promise<boolean>{" + before + "await observe(value);" + after + "return value;}";
    const base = await buildNativeInt32Input(fixture, source, true, ["outer"], {}, libraries);
    const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: sameHandleActivation("when-first-driven") } } };
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, ok ? "ok" : "refused", JSON.stringify(result.diagnostics));
    if (ok) continue;
    assert.deepEqual(result.diagnostics.map(row => row.message), ["Static storage can be read before it is initialized."]);
    const file = input.snapshot.source.input.packages.files.find(row => row.text.endsWith(source));
    assert.equal(result.diagnostics[0].site.origin.start, file.text.indexOf("return original") + "return ".length);
  }
});

test("a fresh ordinary call result cannot supply either exit of a suspended handle", async () => {
  const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const base = await buildNativeInt32Input(fixture,
    "function build():boolean[]{return [true];} export function observe():boolean[]{return build();}", true, ["observe"]);
  for (const handleActivation of ["when-first-driven", "at-creation"]) {
    const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: sameHandleActivation(handleActivation),
      arrayConstruction: { kind: "exact-length", extentFailure: "abort", rangeCopy: "contiguous" } } } };
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
    const account = createAccount(input.limits.dataflow);
    const typed = typeSourceBarrier(input, captured.value, account);
    assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
    const { result: analyzed, summaries } = observeAnalysis(() => analyzeTypedSource(input, typed.value, account));
    assert.equal(analyzed.kind, "ok", JSON.stringify(analyzed.diagnostics));
    const summary = summaries.find(value =>
      value.key.kind === "body" && typed.value.bodies.get(fixture.types.instanceKey(value.key.execution.instance)).owner.endsWith(";observe]"));
    const producer = summary.arena.producers.find(row => row.kind === "created-call-result");
    const bound = summary.arena.boundProducers.find(row => row.producer === producer.id);
    assert.equal(summary.arena.origins[summary.result].producers.includes(bound.id), true);
    assert.equal(summary.initialization.points.some(point => point.kind === "completed"), false);
  }
});

test("native text and integer addition requires an explicit conversion in either operand position", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "declare function String(value:number):string;" }];
  for (const expression of ['"id:"+id', 'id+":id"', '"id:"+String(id)', 'String(id)+":id"']) {
    const source = `export function format(id:Native):string { return ${expression}; }`;
    const input = await buildNativeInt32Input(fixture, source, true, ["format"], {}, libraries);
    const result = analyzeHostProgram(input);
    if (expression.includes("String(")) {
      assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    } else {
      assert.equal(result.kind, "refused");
      assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.source, row.site.kind, row.site.origin.length]),
        [["TSONIC_NATIVE_STRING_OPERANDS", "rules", "source", expression.length]]);
    }
  }
});

test("indexed iteration passes the native element of the actual array, not the checker's erased number", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const source = `
    function load(id:Native):Native { return id; }
    function ordinary(id:number):number { return id; }
    export function marked(ids:Native[]):Native { for (const id of ids) return load(id); return 0; }
    export function unmarked(ids:Array<number>):number { for (const id of ids) return ordinary(id); return 0; }`;
  const input = await buildNativeInt32Input(fixture, source, true, ["marked", "unmarked"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { nodes } = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint);
  const loops = nodes.filter(node => node.kind === "ForOfStatement");
  assert.equal(loops.length, 2);
  for (const [position, primitive] of ["int32", "float64"].entries()) {
    const { subject, iterable, element, mechanism } = loops[position].tsonic.iteration.value;
    assert.equal(subject, loops[position].expression.id);
    assert.equal(mechanism.kind, "array-like-index");
    const receiver = fixture.types.readType(captured.value.types, iterable);
    assert.equal(receiver.kind, "array");
    assert.equal(mechanism.source, iterable);
    assert.equal(mechanism.indexedElement, receiver.element);
    assert.equal(element, receiver.element);
    assert.deepEqual(fixture.types.readType(captured.value.types, element), { kind: "primitive", primitive });
  }
  const program = analyzeHostProgram(input);
  assert.equal(program.kind, "ok", JSON.stringify(program.diagnostics));
  const chapter = program.value.modules.find(row => row.module === input.snapshot.entryPoint);
  for (const [name, primitive] of [["marked", "int32"], ["unmarked", "float64"]]) {
    const { tir, mir } = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(`;${name}]`));
    const [loop] = tir.root.statements.nodes;
    const binding = loop.initializer.declarations.nodes[0];
    const selected = mir.blocks.map(block => block.terminator).find(term => term.kind === "call");
    assert.equal(loop.tsonic.index.read, binding.tsonic.storage);
    assert.equal(program.value.index.types.terms[binding.tsonic.storage].primitive, primitive);
    assert.equal(selected.callee.resolution.decision.result, binding.tsonic.storage);
  }
});

test("a structurally array-like declaration keeps its actual iterator protocol", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const libraries = fixture.sdk.getBundledLibraryClosure(["lib.es5.d.ts", "lib.es2015.iterable.d.ts"]);
  const base = await buildNativeInt32Input(fixture, `
    interface Cursor {
      next(): {done:false, value:Native} | {done:true};
    }
    interface Bag {
      readonly length:number;
      readonly [index:number]:Native;
      [Symbol.iterator](): Cursor;
    }
    export function first(values:Bag):Native {
      for (const value of values) return value;
      return 0;
    }`, true, ["first"], {}, libraries);
  const input = { ...base, snapshot: { ...base.snapshot,
    nativeFacts: { ...base.snapshot.nativeFacts, arrayIteration: "indexed" } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { nodes } = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint);
  const loop = nodes.find(node => node.kind === "ForOfStatement");
  const selection = loop.tsonic.iteration;
  assert.equal(selection.kind, "available");
  assert.equal(selection.value.subject, loop.expression.id);
  assert.equal(selection.value.mechanism.kind, "synchronous-iterator-protocol");
  assert.equal(selection.value.mechanism.execution.kind, "selected");
  const bag = nodes.find(node => node.kind === "InterfaceDeclaration" && node.name.text === "Bag");
  const iterator = bag.members.nodes.find(node => node.kind === "MethodSignature" && node.name.kind === "ComputedPropertyName");
  const { member } = selection.value.mechanism.execution.acquire;
  assert.equal(member.node, iterator.id);
  assert.equal(captured.value.descriptions.get(member.owner).parent, bag.tsonic.definition);
  const receiver = fixture.types.readType(captured.value.types, selection.value.iterable);
  assert.notEqual(receiver.kind, "array");
});

test("native code-point selection qualifies the checked string and not a string-valued protocol", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const libraries = fixture.sdk.getBundledLibraryClosure(["lib.es5.d.ts", "lib.es2015.iterable.d.ts"]);
  const base = await buildNativeInt32Input(fixture, `
    interface Cursor { next(): {done:false, value:string} | {done:true}; }
    interface Bag { [Symbol.iterator](): Cursor; }
    export function text(source:string):string { for (const value of source) return value; return ""; }
    export function protocol(source:Bag):string { for (const value of source) return value; return ""; }
    export function authoredLiteral():string { for (const value of "😀z") return value; return ""; }
  `, true, ["text"], {}, libraries);
  const capture = stringIteration => captureSourceBarrier({ ...base, snapshot: { ...base.snapshot,
    nativeFacts: { ...base.snapshot.nativeFacts, stringIteration } } });
  const stopped = capture("checked");
  assert.equal(stopped.kind, "ok", stopped.diagnostics[0]?.message);
  const selected = capture("utf16-code-points");
  assert.equal(selected.kind, "ok", selected.diagnostics[0]?.message);
  const loopsIn = current => current.modules.find(row => row.module.module === base.snapshot.entryPoint).nodes
    .filter(node => node.kind === "ForOfStatement");
  const [string, protocol, literal] = loopsIn(selected.value);
  const [checkedString, checkedProtocol] = loopsIn(stopped.value);
  assert.equal(string.tsonic.iteration.kind, "available");
  const actual = string.tsonic.iteration.value;
  assert.equal(actual.subject, string.expression.id);
  assert.deepEqual(actual.mechanism, { kind: "string-code-points", source: actual.iterable });
  assert.deepEqual(fixture.types.readType(selected.value.types, actual.iterable), { kind: "string" });
  assert.deepEqual(fixture.types.readType(selected.value.types, actual.element), { kind: "string" });
  assert.notEqual(checkedString.tsonic.iteration.value.mechanism.kind, "string-code-points");
  const unchanged = protocol.tsonic.iteration.value.mechanism;
  assert.equal(unchanged.kind, "synchronous-iterator-protocol");
  assert.equal(unchanged.execution.kind, "selected");
  assert.deepEqual(unchanged.execution.acquire.member, checkedProtocol.tsonic.iteration.value.mechanism.execution.acquire.member);
  assert.equal(literal.tsonic.iteration.kind, "available");
  const exactLiteral = literal.tsonic.iteration.value;
  assert.equal(exactLiteral.subject, literal.expression.id);
  assert.deepEqual(exactLiteral.mechanism, { kind: "string-code-points", source: exactLiteral.iterable });
  const literalType = fixture.types.readType(selected.value.types, exactLiteral.iterable);
  assert.equal(literalType.kind, "literal");
  assert.deepEqual(literalType.value, { kind: "string", value: "😀z" });
  assert.deepEqual(fixture.types.readType(selected.value.types, literalType.base), { kind: "string" });
});

test("indexed for-of publishes its actual native cursor, element binding and continued loop in Typed", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = analysisInput(fixture, "es5", `
    export function run(input: readonly boolean[]): boolean {
      outer: for (const value of input) {
        if (!value) continue outer;
        return value;
      }
      return false;
    }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const ready = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(ready.kind, "ok", JSON.stringify(ready.diagnostics));
  const body = [...ready.value.bodies.values()].find(entry => entry.owner.endsWith(";run]"));
  const [labeled] = body.root.statements.nodes;
  const loop = labeled.statement;
  const [binding] = loop.initializer.declarations.nodes;
  const plan = loop.tsonic;
  assert.equal(plan.role, "indexed");
  assert.equal(plan.index.receiver, loop.expression.tsonic.convertedType);
  assert.equal(plan.index.read, binding.tsonic.storage);
  assert.equal(plan.storage, binding.tsonic.storage);
  assert.equal(plan.index.write, null);
  assert.equal(plan.index.writeCheck, null);
  assert.equal(binding.initializer, null);
  assert.equal(body.locals[binding.tsonic.declaration.local.local].role, "iteration");
  assert.equal(loop.statement.statements.nodes[0].thenStatement.tsonic.target.node, labeled.id);
  const cursor = fixture.types.readType(captured.value.types, plan.index.key);
  assert.equal(cursor.kind, "primitive");
  assert.equal(cursor.primitive, input.snapshot.nativeFacts.arrayExtents.find(row => row.carrier === "array").result);
  assert.notEqual(plan.index.key, plan.index.read);
  assert.equal(plan.advance.decision.operation.operator, "+");
});

test("native indexed for-of publishes a value edge and a distinct normal completion", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { visitMirControlEdges } = await import("../../packages/host/dist/ir-mir/index.js");
  const input = analysisInput(fixture, "es5", `
    export function run(input: readonly boolean[], other: readonly boolean[]): boolean {
      outer: for (const value of input) {
        input = other;
        if (!value) continue outer;
        return value;
      }
      return false;
    }
    export function finish(input: readonly boolean[], flag: boolean): boolean {
      try { if (flag) return true; } finally {
        for (var value of input) { if (value) break; }
      }
      return false;
    }
  `, ["run", "finish"]);
  const completed = analyzeHostProgram(input);
  assert.equal(completed.kind, "ok", JSON.stringify(completed.diagnostics));
  const chapter = completed.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const bodies = chapter.bodies.filter(row => row.kind === "selected" && row.mir.blocks.some(block => block.terminator.kind === "indexed-test"));
  assert.equal(bodies.length, 2);
  for (const { tir, mir } of bodies) {
    const loop = mir.blocks.find(block => block.terminator.kind === "indexed-test");
    const terminal = loop.terminator;
    const element = mir.places[terminal.place];
    const cursor = element.base.projection.operand.place;
    const receiver = mir.places[element.base.place];
    assert.equal(element.base.kind, "checked");
    assert.equal(element.base.projection.kind, "index");
    assert.equal(mir.locals[receiver.base.local].role.kind, "temporary");
    assert.equal(mir.locals[mir.places[cursor].base.local].role.kind, "temporary");
    assert.equal(terminal.tir.body, tir.body);
    assert.notEqual(terminal.next, terminal.done);
    assert.equal("unwind" in terminal, false);
    const operations = mir.blocks[terminal.next].statements.filter(statement => statement.kind === "assign");
    assert.deepEqual(operations[0].value, { kind: "use", operand: { kind: "place", place: terminal.place } });
    assert.equal(operations[1].place, cursor);
    assert.deepEqual(operations[1].value.left, { kind: "place", place: cursor });
    assert.equal(mir.constants[operations[1].value.right.constant].value.value.value.numerator, 1n);
    const decoded = structuredClone(mir);

    for (const cap of [0, 1, 2]) {
      const stop = { cap };
      const reads = [];
      const edges = [];
      let available = cap;
      const result = visitMirControlEdges({ ...terminal,
        get next() { reads.push("next"); return terminal.next; },
        get done() { reads.push("done"); return terminal.done; },
      }, {
        kind: "edges", admit: () => available-- > 0 ? null : stop,
        visit: (kind, target, destination) => { edges.push([kind, target, destination]); return null; },
      });
      assert.equal(result, cap === 2 ? null : stop);
      assert.deepEqual(reads, ["next", "done"].slice(0, cap));
      assert.deepEqual(edges, [["normal", terminal.next, null], ["normal", terminal.done, null]].slice(0, cap));
    }
  }


});

test("the authored virtual slot lowers with its actual place and never a direct activation", async tester => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const mir = await import("../../packages/host/dist/ir-mir/index.js");
  const lower = await import("../../packages/host/dist/pipeline/lower-mir-step.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { read(value:boolean):boolean { return value; } }
    export function run(box:Box, other:Box, flag:boolean):boolean {
      other;
      return (box.read)(flag);
    }
  `, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const source = captured.value;
  const checked = source.modules.find(candidate => candidate.module.module === input.snapshot.entryPoint).module;
  const originalElaborate = wiring.elaborate.elaborate;
  const templates = new Map();
  tester.mock.method(wiring.elaborate, "elaborate", (deps, request) => {
    const result = originalElaborate(deps, request);
    if (result.kind === "ok" && result.value.root.origin.module === checked.module && result.value.bindings.kind === "parametric")
      templates.set(result.value.body, result.value);
    return result;
  });
  const actualDependencies = wiring.summaries.dependenciesOf;
  const reached = new Error("Capture the exact product of Typed for an independent LowerMir invocation.");
  let typed;
  tester.mock.method(wiring.summaries, "dependenciesOf", (deps, request) => {
    if (request.tir.owner.endsWith(";run]")) { typed = request.tir; throw reached; }
    return actualDependencies(deps, request);
  });
  assert.throws(() => typeSourceBarrier(input, source, createAccount(input.limits.dataflow)), error => error === reached);
  assert.equal(typed.bindings.kind, "instantiated");
  const [peerRead, returned] = typed.root.statements.nodes;
  const call = returned.expression;
  const slot = call.tsonic.application.decision;
  assert.equal(slot.kind, "virtual");
  assert.equal(slot.callee.receiver, call.expression.expression.expression.id);
  assert.equal("activation" in slot.callee, false);
  assert.match(slot.callee.decision.api.declaration, /;Box\/read\]$/u);
  assert.notEqual(slot.callee.decision.api.body, null);

  const itemOf = definition => {
    const reference = source.checked.declarationSourceOf(definition);
    return reference === null ? null : source.checked.nodeOf(reference);
  };
  const scopeOf = definition => source.descriptions.get(definition)?.generics;
  const declarationOf = definition => {
    const owned = itemOf(definition);
    const scope = scopeOf(definition);
    return owned === null || scope === undefined ? null : { scope, family: source.callableFamilyOf(definition),
      parameterCount: "parameters" in owned && "nodes" in owned.parameters ? owned.parameters.nodes.length : null,
      endpoints: owned.tsonic !== null && "signatures" in owned.tsonic ? owned.tsonic.signatures : [] };
  };
  const table = fixture.types.viewTypes(source.types);
  const bodyOf = instance => instance.bindings.kind === "parametric" ? templates.get(instance.body) ?? null
    : instance.body === typed.body && fixture.types.artifactBindingsKey(instance.bindings) === fixture.types.artifactBindingsKey(typed.bindings) ? typed : null;
  const root = [...templates.values()].find(body => body.root.kind === "SourceFile");
  assert.notEqual(slot.callee.receiver, peerRead.expression.id);

  const run = { interner: source.types, table, selectedNativeFacts: input.snapshot.nativeFacts,
    defs: { completionSelector: insertFixtureType(fixture.types, source.types, { kind: "primitive", primitive: "int32" }),
      exceptionStorage: insertFixtureType(fixture.types, source.types, { kind: "intrinsic", intrinsic: "unknown" }) },
    lowering: input.limits.lowering, declarationOf, bodyOf,
    bodyOwner: identity => source.checked.bodies.get(identity)?.owner ?? null,
    fieldInitializerOf: () => assert.fail("there is no initializer in this body"),
  };
  const provided = [3];
  const unit = { request: { query: "mirBody", key: typed.body }, position: { kind: "result" } };
  const lowered = wiring.lowerMir.lowerToMir(lower.lowerMirDeps(run, unit), typed, [], provided);
  assert.equal(lowered.kind, "ok");
  const body = lowered.value;
  const decoded = body;
  const block = decoded.blocks.find(entry => entry.terminator.kind === "call");
  const terminal = block.terminator;
  assert.equal(terminal.callee.kind, "virtual");
  assert.equal(terminal.receiver.kind, "place");
  assert.equal(terminal.callee.slot.receiver, slot.callee.receiver);
  const receiver = decoded.places[terminal.receiver.place];
  assert.equal(decoded.locals[receiver.base.local].role.index, 0);
  const other = decoded.places.find(place => place.base.kind === "local" && decoded.locals[place.base.local].role.index === 1);
  assert.equal(other.storage, receiver.storage);

});

test("an authored array method reaches call selection with its qualified member inventory", async tester => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const text = "export function run(values:boolean[]):boolean { return values.take(); }";
  const input = analysisInput(fixture, "sdk-minimal", text, ["run"]);
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": text }, externalEntries: input.snapshot.contributions.externalEntries,
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent +
      " interface Array<T> { take():T; unused(value:T):T; }" }] });
  const create = wiring.rules.createRuleTable;
  const originalInventory = wiring.decls.membersOf;
  const originalType = wiring.decls.memberTypeOf;
  const demands = [];
  const reachedCall = new Error("The real call contribution received the qualified method.");
  let selection;
  let completed;
  tester.mock.method(wiring.decls, "membersOf", (deps, request) => {
    assert.equal(typeof request, "object", "the native array carrier cannot provide a declaration inventory");
    demands.push(request);
    return originalInventory(deps, request);
  });
  tester.mock.method(wiring.decls, "memberTypeOf", (deps, request) => {
    demands.push(request);
    return originalType(deps, request);
  });
  tester.mock.method(wiring.rules, "createRuleTable", deps => {
    const rules = create(deps);
    const { call, member } = rules.constraints;
    return { ...rules, constraints: { ...rules.constraints, member: { ...member, evaluate: (evaluation, work) => {
      selection = evaluation;
      return member.evaluate(evaluation, work);
    } }, call: { ...call, evaluate: evaluation => {
      assert.equal(completed.location.kind, "method");
      assert.deepEqual(completed.location.call, evaluation.constraint.occurrence);
      assert.equal(completed.primary, selection.method.declaration);
      const type = fixture.types.readType(deps.types, completed.read);
      const [signature] = type.calls;
      const selected = evaluation.candidates.find(row => row.id === evaluation.constraint.application.candidates).candidates[0];
      const result = fixture.types.readSignature(deps.types, signature).result;
      assert.equal(result, fixture.types.readSignature(deps.types, selected.endpoints.value.apiSignature).result);
      assert.deepEqual(fixture.types.readType(deps.types, result), { kind: "primitive", primitive: "bool" });
      throw reachedCall;
    } } }, resumeMember: (paused, answers, work) => {
      const step = rules.resumeMember(paused, answers, work);
      if (step.kind === "done") {
        assert.equal(step.value.kind, "ok");
        completed = step.value.value.value.decision.member;
      }
      return step;
    } };
  });
  assert.throws(() => analyzeHostProgram({ ...input, snapshot }), error => error === reachedCall);
  assert.equal(demands.length, 2);
  assert.equal(demands[0] === demands[1], true);
  assert.equal(demands[0].access, "read");
  assert.equal(demands[0].receiver, selection.constraint.receiver);
  assert.deepEqual(demands[0].member.occurrence, selection.constraint.occurrence);
  assert.deepEqual(demands[0].member.receiver, selection.evidence[0].value.component.value);
  assert.equal(demands[0].member.declaration, selection.method.declaration);
});

test("an authored method designator earns its actual member inventory and bound type before call selection", async tester => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { createTypePublicationWork, typePublicationRefusalOf } = fixture.types;
  const { usedPublicationWork, usedPublicationRecords } = await import("../../packages/host/dist/ir-types/work.js");
  const input = analysisInput(fixture, "sdk-minimal", `class Cell {
    other(value:boolean):boolean { return value; }
    read(value:boolean):boolean { return value; }
  }
  export function run(cell:Cell, value:boolean):boolean { return (cell.read)(value); }`, ["run"]);
  const create = wiring.rules.createRuleTable;
  const calls = [];
  const answers = [];
  const reachedCall = new Error("The method is ready for the owning call contribution.");
  let captured;
  let selected;
  tester.mock.method(wiring.rules, "createRuleTable", deps => {
    const rules = create(deps);
    const { call, member } = rules.constraints;
    return { ...rules, constraints: { ...rules.constraints,
      member: { ...member, evaluate: (evaluation, work) => {
        const step = member.evaluate(evaluation, work);
        if (evaluation.constraint.access === "call") {
          assert.equal(captured, undefined);
          captured = { evaluation, work, rules, types: deps.types };
          assert.equal(step.kind, "paused");
          calls.push(step.requests[0]);
        }
        return step;
      } },
      call: { ...call, evaluate: application => {
        assert.equal(selected?.kind, "member");
        assert.deepEqual(selected.member.location, { kind: "method", call: application.constraint.occurrence });
        assert.equal(application.constraint.application.callee, captured.evaluation.constraint.result);
        assert.equal(application.constraint.application.receiver.type, captured.evaluation.constraint.receiver);
        throw reachedCall;
      } },
    }, resumeMember: (paused, offered, work) => {
      answers.push(offered);
      const step = rules.resumeMember(paused, offered, work);
      if (step.kind === "paused") calls.push(step.requests[0]);
      else selected = step.value.value.value.decision;
      return step;
    } };
  });
  assert.throws(() => analyzeHostProgram(input), error => error === reachedCall);
  const { evaluation, work, rules, types } = captured;
  const { method } = evaluation;
  assert.equal(method.call.body, evaluation.constraint.occurrence.body);
  assert.notEqual(method.call.node, evaluation.constraint.occurrence.node);
  assert.equal(evaluation.storage, null);
  assert.equal(evaluation.checkedRead, null);
  assert.deepEqual(calls.map(call => call.kind), ["membersOf", "memberTypeOf"]);
  const inventory = answers[0][0].value;
  const ordinal = calls[1].request.member;
  const entry = inventory.members[ordinal];
  const other = inventory.members.find(row => row.key.kind === "text" && row.key.value === "other");
  assert.equal(entry.kind, "method");
  assert.equal(entry.key.value, "read");
  assert.notEqual(other.readOrigins[0].declaration, method.declaration);
  assert.equal(selected.member.primary, method.declaration);
  assert.equal(selected.member.bindings === method.bindings, true);
  assert.deepEqual([selected.member.getter, selected.member.setter, selected.member.write, selected.refinement], [null, null, null, null]);
  assert.equal(fixture.types.readType(types, selected.member.read).kind, "callable");

  const first = account => rules.constraints.member.evaluate(evaluation, { ...work, typeWork: account });
  const unlimited = () => createTypePublicationWork({ maximumWork: 65536, maximumCreatedRecords: 65536 });
  const before = [first, account => rules.resumeMember(first(unlimited()).paused, answers[0], { ...work, typeWork: account }),
    account => {
      const prior = unlimited();
      const step = rules.resumeMember(first(prior).paused, answers[0], { ...work, typeWork: prior });
      return rules.resumeMember(step.paused, answers[1], { ...work, typeWork: account });
    }];
  for (const run of before) {
    const ample = unlimited();
    run(ample);
    const exactWork = usedPublicationWork(ample);
    const exactRecords = usedPublicationRecords(ample);
    assert.ok(exactWork > 0 && exactRecords > 0);
    for (const [workLimit, entriesLimit] of [[exactWork - 1, exactRecords], [exactWork, exactRecords - 1]]) {
      const account = createTypePublicationWork({ maximumWork: workLimit, maximumCreatedRecords: entriesLimit });
      const result = run(account);
      assert.equal(result.kind, "done");
      assert.equal(result.value === typePublicationRefusalOf(account), true);
      assert.equal(run(account).value === result.value, true);
    }
  }
  for (const changed of [{ ...entry, kind: "property" }, { ...entry, readOrigins: other.readOrigins }]) {
    const account = unlimited();
    const paused = first(account).paused;
    const members = inventory.members.map((row, position) => position === ordinal ? changed : row);
    assert.throws(() => rules.resumeMember(paused, [{ kind: "membersOf", request: inventory.receiver, value: { ...inventory, members } }],
      { ...work, typeWork: account }), /actual required method inventory entry|original callable declaration/u);
  }
  const ample = unlimited();
  const phases = [first(ample).paused, rules.resumeMember(first(ample).paused, answers[0], { ...work, typeWork: ample }).paused];
  const unread = { get 0() { assert.fail("A stopped member phase must not enter the returned answer."); } };
  for (const state of phases) {
    const account = createTypePublicationWork({ maximumWork: 0, maximumCreatedRecords: 65536 });
    const result = rules.resumeMember(state, unread, { ...work, typeWork: account });
    assert.equal(result.kind, "done");
    assert.equal(result.value === typePublicationRefusalOf(account), true);
  }
});

test("the real member contribution derives both declaration dependencies and keeps the actual selected receiver evidence separate", () => {
  const program = ready("export function read(box:Box):boolean{return box.flag;} export type Box={next:string;flag:boolean; other:string};");
  const body = program.checked.bodies.find(candidate => candidate.root.kind === "Block");
  const field = body.root.statements.nodes[0].expression;
  const group = program.inputs.groups.find(candidate => candidate.bodies.includes(body.body));
  const receiver = field.expression.tsonic.value.views.read.value;
  const expected = [receiver, 0, "read"];
  const solved = program.database.run(program.queries.solutionOf, group.id);
  assert.equal(solved.kind, "completed");
  const decisions = solved.value.solution.constraints.filter(row => row.constraint.body === body.body)
    .map(row => row.decision).filter(value => value.kind === "member");
  assert.equal(decisions.length, 1);
  const decision = decisions[0].member;
  assert.equal(decision.primary, field.tsonic.origins.value[0].declaration);
  assert.deepEqual(decision.location, { kind: "data", receiver: "by-reference", check: { kind: "none" } });
  const starts = program.database.started.filter(fact => fact.query === "membersOf" || fact.query === "memberTypeOf");
  assert.deepEqual(starts.map(fact => [fact.query, fact.key]),
    [["membersOf", receiver], ["memberTypeOf", expected]]);
  const information = program.database.errorOf({ request: { query: "memberTypeOf", key: expected },
    position: { kind: "result" } });
  assert.deepEqual(information, { kind: "completed", error: null });
});

test("a real Query budget refusal abandons the member contribution without resuming its Rules continuation", () => {
  const program = ready("export function read(box:Box):boolean{return box.flag;} export type Box={flag:boolean};");
  const group = program.inputs.groups.find(candidate => program.domain.bodyOf.get(candidate.bodies[0]).root.kind === "Block");
  const original = program.inputs.inference.rules;
  let entered = 0;
  let resumed = 0;
  const member = { ...original.constraints.member, evaluate: (input, work) => {
    entered += 1;
    const first = original.constraints.member.evaluate(input, work);
    assert.equal(first.kind, "paused");
    assert.notEqual(typeof first.paused, "function");
    return first;
  } };
  const inputs = { ...program.inputs, inference: { ...program.inputs.inference,
    rules: { ...original, resumeMember: (state, answers, work) => {
      resumed += 1;
      return original.resumeMember(state, answers, work);
    }, constraints: { ...original.constraints, member } } } };
  const { queries } = registration.createSourceSemanticQueries(program.base, inputs);
  const proved = new Set();
  for (let maximumRecords = 1; maximumRecords <= 64 && proved.size < 2; maximumRecords += 1) {
    entered = 0;
    resumed = 0;
    const database = query.createDatabase(program.base, { maximumRecords }, () => assert.fail("no member cycle"));
    const result = database.run(queries.solutionOf, group.id);
    assert.equal(result.kind, "refused");
    const stop = result.diagnostics[0];
    const blocked = stop.evidence[1];
    if (entered === 1 && (blocked === "membersOf" || blocked === "memberTypeOf")) {
      assert.equal(resumed, blocked === "membersOf" ? 0 : 1);
      assert.equal(stop.code.name, "TSONIC_COMPILER_RESOURCE_LIMIT");
      assert.equal(database.diagnostics()[0], stop);
      proved.add(blocked);
    }
  }
  assert.deepEqual([...proved], ["membersOf", "memberTypeOf"]);
});

test("the owning solve resumes the exact member contribution once and rejects crossed facts", () => {
  const program = ready("export function read(box:Box):boolean{return box.flag;} export type Box={earlier:string;flag:boolean};");
  const body = program.checked.bodies.find(candidate => candidate.root.kind === "Block");
  const group = program.inputs.groups.find(candidate => candidate.bodies.includes(body.body));
  const original = program.inputs.inference;
  const rules = original.rules;
  let rulesPause;
  const member = { ...rules.constraints.member, evaluate: (input, work) => {
    const step = rules.constraints.member.evaluate(input, work);
    assert.equal(step.kind, "paused");
    rulesPause = step.paused;
    return step;
  } };
  const inputs = { ...original, rules: { ...rules, constraints: { ...rules.constraints, member } } };
  const generation = wiring.infer.constraintsOf(inputs, group);
  assert.equal(generation.kind, "paused");
  const established = wiring.infer.resumeConstraintsOf(inputs, generation.paused, generation.requests.map(request => {
    assert.equal(request.kind, "declaredSignatureOf");
    const answer = program.database.run(program.queries.declaredSignatureOf, request.request);
    assert.equal(answer.kind, "completed");
    return { kind: request.kind, value: answer.value };
  }));
  const unit = { query: "solutionOf", key: group.id };
  const start = () => wiring.infer.solveGroup(inputs, group, established.value.value, unit);
  const first = start();
  assert.equal(first.kind, "paused");
  assert.equal(first.paused.kind, "member");
  assert.equal(first.requests[0].kind, "membersOf");
  const source = program.database.run(program.queries.membersOf, first.requests[0].request);
  assert.equal(source.kind, "completed");
  const supplied = { kind: "membersOf", request: first.requests[0].request, value: source.value };
  const foreignRules = wiring.rules.createRuleTable(program.rulesDeps);
  assert.notEqual(typeof rulesPause, "function");
  assert.equal(Object.hasOwn(rulesPause, "state"), false);
  const unread = { get 0() { return assert.fail("an unowned phase must not read a supplied answer"); },
    get length() { return assert.fail("an unowned phase must not read the supplied answer vector"); } };
  const prototypeCopy = value => Object.assign(Object.create(Object.getPrototypeOf(value)), value);
  const ruleWork = { typeWork: inputs.typeWork, unit };
  assert.throws(() => foreignRules.resumeMember(rulesPause, unread, ruleWork), /actual rule table/);
  assert.throws(() => rules.resumeMember({ ...rulesPause }, unread, ruleWork), /actual Rules suspension/);
  assert.throws(() => rules.resumeMember(prototypeCopy(rulesPause), unread, ruleWork), /actual Rules suspension/);
  assert.throws(() => new rulesPause.constructor({ owner: "rules" }, {}), /actual Rules suspension/);
  assert.equal("resume" in first.paused, false);
  assert.throws(() => wiring.infer.resumeSolveGroup({ ...inputs }, first.paused, unread), /actual solve/);
  assert.throws(() => wiring.infer.resumeSolveGroup(inputs, { ...first.paused }, unread), /actual solve/);
  assert.throws(() => wiring.infer.resumeSolveGroup(inputs, prototypeCopy(first.paused), unread), /actual solve/);
  assert.throws(() => wiring.infer.resumeSolveGroup(inputs,
    { ...first.paused, suspension: prototypeCopy(first.paused.suspension) }, unread), /actual solve/);
  assert.throws(() => new first.paused.suspension.constructor({ owner: "infer" }, {}), /actual solve/);
  assert.throws(() => first.paused.suspension.constructor.take({ owner: "infer" },
    first.paused.suspension, inputs, first.paused), /actual solve/);
  const second = wiring.infer.resumeSolveGroup(inputs, first.paused, [supplied]);
  rulesPause.state = { consumed: false };
  first.paused.suspension.state = { consumed: false };
  assert.throws(() => rules.resumeMember(rulesPause, unread, ruleWork), /actual rule table/);
  assert.throws(() => wiring.infer.resumeSolveGroup(inputs, first.paused, unread), /active member contribution once/);
  assert.deepEqual(second.requests, [{ kind: "memberTypeOf", request: { receiver: source.value.receiver, member: 1, access: "read" } }]);
  const wrong = start();
  const otherType = fixture.types.readType(program.interner, source.value.receiver).members[0].read;
  assert.notEqual(otherType, source.value.receiver);
  assert.throws(() => wiring.infer.resumeSolveGroup(inputs, wrong.paused, [{ ...supplied,
    value: { ...source.value, receiver: otherType } }]), /actual receiver inventory/);
  const typed = program.database.run(program.queries.memberTypeOf, second.requests[0].request);
  assert.equal(typed.kind, "completed");
  assert.deepEqual(fixture.types.readType(program.interner, typed.value.read), { kind: "primitive", primitive: "bool" });
  const origin = { request: { query: "memberTypeOf", key: [source.value.receiver, 1, "read"] }, position: { kind: "result" } };
  const answer = { kind: "memberTypeOf", request: second.requests[0].request, value: typed.value,
    origin, error: null };
  assert.throws(() => wiring.infer.resumeSolveGroup(inputs, second.paused, [{ ...answer,
    request: { ...answer.request, member: 0 } }]), /actual selected member type/);
  const writeRequest = { ...answer.request, access: "write" };
  const write = program.database.run(program.queries.memberTypeOf, writeRequest);
  assert.equal(write.kind, "completed");
  assert.deepEqual(write.value, { access: "write", write: typed.value.read });
  const writeOrigin = { request: { query: "memberTypeOf", key: [source.value.receiver, 1, "write"] }, position: { kind: "result" } };
  assert.deepEqual(program.database.errorOf(writeOrigin), { kind: "completed", error: null });
  for (const [crossed, cause] of [
    [{ ...answer, request: writeRequest, value: write.value, origin: writeOrigin }, /actual selected member type/],
    [{ ...answer, value: write.value }, /actual selected member type/],
    [{ ...answer, origin: writeOrigin }, /actual completed result position/],
  ]) {
    const inventory = start();
    const pending = wiring.infer.resumeSolveGroup(inputs, inventory.paused, [supplied]);
    assert.throws(() => wiring.infer.resumeSolveGroup(inputs, pending.paused, [crossed]), cause);
  }
});

test("successive checked member contributions resume the same solver cursor without replay, using isolated typed errors", () => {
  const program = ready("export function read(box:Box):boolean{box.first;return box.second;} export type Box={first:boolean;second:boolean};");
  const source = program.checked.bodies.find(candidate => candidate.root.kind === "Block");
  const group = program.inputs.groups.find(candidate => candidate.bodies.includes(source.body));
  const rules = program.inputs.inference.rules;
  const order = [];
  const member = { enumerate: input => {
    order.push(["enumerate", input.constraint.key.value]);
    return rules.constraints.member.enumerate(input);
  }, evaluate: (input, work) => {
    order.push(["evaluate", input.constraint.key.value]);
    return rules.constraints.member.evaluate(input, work);
  } };
  const inputs = { ...program.inputs.inference, rules: { ...rules, constraints: { ...rules.constraints, member },
    resumeMember: (state, answers, work) => {
      order.push(["resume", answers[0].kind]);
      return rules.resumeMember(state, answers, work);
    } } };
  const generation = wiring.infer.constraintsOf(inputs, group);
  assert.equal(generation.kind, "paused");
  const established = wiring.infer.resumeConstraintsOf(inputs, generation.paused, generation.requests.map(request => {
    assert.equal(request.kind, "declaredSignatureOf");
    const answer = program.database.run(program.queries.declaredSignatureOf, request.request);
    assert.equal(answer.kind, "completed");
    return { kind: request.kind, value: answer.value };
  }));
  assert.equal(established.value.kind, "ok");
  const unit = { query: "solutionOf", key: group.id };
  const errorType = insertFixtureType(fixture.types, program.interner, { kind: "error" });
  const origins = [];
  let step = wiring.infer.solveGroup(inputs, group, established.value.value, unit);
  for (const [ordinal, expression] of [source.root.statements.nodes[0].expression, source.root.statements.nodes[1].expression].entries()) {
    assert.equal(step.kind, "paused");
    assert.equal(step.paused.kind, "member");
    assert.deepEqual(step.paused.occurrence, { body: source.body, node: expression.id });
    assert.equal(step.requests[0].kind, "membersOf");
    const demand = step.requests[0].request;
    const found = program.database.run(program.queries.membersOf, demand);
    assert.equal(found.kind, "completed");
    const inventoryPause = step.paused;
    step = wiring.infer.resumeSolveGroup(inputs, inventoryPause, [{ kind: "membersOf", request: demand, value: found.value }]);
    assert.throws(() => wiring.infer.resumeSolveGroup(inputs, inventoryPause, []), /active member contribution once/);
    assert.equal(step.kind, "paused");
    const request = step.requests[0].request;
    assert.deepEqual(request, { receiver: found.value.receiver, member: ordinal, access: "read" });
    const original = program.database.run(program.queries.memberTypeOf, request);
    assert.equal(original.kind, "completed");
    const origin = { request: { query: "memberTypeOf", key: [request.receiver, request.member, request.access] }, position: { kind: "result" } };
    origins.push(origin);
    const error = { kind: "error", causes: [{ kind: "unit", unit: {
      request: { query: "isolated-member-owner", key: ordinal }, position: { kind: "result" },
    } }] };
    step = wiring.infer.resumeSolveGroup(inputs, step.paused, [{ kind: "memberTypeOf", request, origin, error,
      value: { ...original.value, read: errorType } }]);
  }
  assert.deepEqual(order, [
    ["enumerate", "first"], ["enumerate", "second"], ["evaluate", "first"],
    ["resume", "membersOf"], ["resume", "memberTypeOf"], ["evaluate", "second"], ["resume", "membersOf"], ["resume", "memberTypeOf"],
  ]);
  assert.equal(step.kind, "paused");
  assert.equal(step.paused.kind, "placement");
  const solved = step.paused.solved.filter(row => established.value.value.constraints[0].constraints[row.constraint.index].kind === "member");
  assert.deepEqual(solved.map(row => row.decision), origins.map(origin =>
    ({ kind: "error", error: { kind: "error", causes: [{ kind: "unit", unit: origin }] } })));
  assert.deepEqual(step.earned, []);
});

test("a first-class callback requests its actual completed signature without a second direct-call demand", () => {
  const program = ready(`
    function callback() { return true; }
    function peer() { return true; }
    function accept(value: () => boolean): boolean { return true; }
    export function passed(): boolean { return accept(callback); }
    export function direct(): boolean { return (callback)(); }
  `);
  const [callback, peer, accept, passed, direct] = program.checked.tree.statements.nodes;
  const definition = callback.tsonic.definition;
  const run = owner => {
    const body = owner.tsonic.body;
    const group = program.inputs.groups.find(row => row.bodies.includes(body));
    const step = wiring.infer.constraintsOf(program.inputs.inference, group);
    assert.equal(step.kind, "paused");
    assert.equal(step.requests.every(row => row.kind === "declaredSignatureOf"), true);
    assert.equal(step.requests.some(row => row.request.definition === peer.tsonic.definition), false);
    assert.deepEqual(step.paused.requestBodies, step.requests.map(() => body));
    const responses = step.requests.map(row => {
      const answer = program.database.run(program.queries.declaredSignatureOf, row.request);
      assert.equal(answer.kind, "completed");
      return { kind: row.kind, value: answer.value };
    });
    const selected = step.requests.map((row, index) => [row.request, responses[index].value])
      .filter(([request]) => request.definition === definition);
    assert.equal(selected.length, 1);
    const complete = wiring.infer.resumeConstraintsOf(program.inputs.inference, step.paused, responses);
    assert.equal(complete.kind, "done");
    assert.equal(complete.value.kind, "ok");
    return { selected: selected[0], draft: complete.value.value.constraints.find(row => row.body === body) };
  };
  const passedValue = run(passed);
  const directValue = run(direct);
  assert.deepEqual(passedValue.selected[0], directValue.selected[0]);
  assert.equal(passedValue.selected[1] === directValue.selected[1], true);
  const [invocation] = passedValue.draft.constraints.filter(row => row.kind === "call");
  assert.equal(invocation.occurrence.node, passed.body.statements.nodes[0].expression.id);
  const arguments_ = invocation.application.arguments;
  const argumentType = fixture.types.readType(program.interner, arguments_[0].type);
  assert.deepEqual(argumentType.calls, [passedValue.selected[1].id]);
  assert.notEqual(passedValue.selected[1].declaration, accept.tsonic.definition);
});

test("constraint pauses retain every actual request body and reject removed or foreign ownership metadata", () => {
  const program = ready("export function add(a: number, b: number): number { return a + b; }\n");
  const group = program.inputs.groups.find(group => program.domain.bodyOf.get(group.bodies[0]).root.kind === "Block");
  const generation = wiring.infer.constraintsOf(program.inputs.inference, group);
  assert.equal(generation.kind, "paused");
  assert.equal("signatureBodies" in generation.paused, false);
  assert.deepEqual(generation.paused.requestBodies, group.bodies);
  const signature = program.database.run(program.queries.declaredSignatureOf, generation.requests[0].request);
  assert.equal(signature.kind, "completed");
  const answers = [{ kind: "declaredSignatureOf", value: signature.value }];
  assert.throws(() => wiring.infer.resumeConstraintsOf(program.inputs.inference,
    { ...generation.paused, requestBodies: [] }, answers), /every pending semantic request/u);
  const module = program.checked.bodies.find(body => body.root.kind === "SourceFile");
  assert.throws(() => wiring.infer.resumeConstraintsOf(program.inputs.inference,
    { ...generation.paused, requestBodies: [module.body] }, answers), /outside its actual group/u);
  assert.throws(() => wiring.infer.resumeConstraintsOf(program.inputs.inference,
    { ...generation.paused, requests: [...generation.requests, ...generation.requests], requestBodies: [...group.bodies, ...group.bodies] },
    [...answers, ...answers]), /a complete signature request was repeated in one pause/u);
  assert.equal(wiring.infer.resumeConstraintsOf(program.inputs.inference, generation.paused, answers).value.kind, "ok");
});
