import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Session } from "node:inspector";
import { spawnSync } from "node:child_process";
import test, { after, before } from "node:test";
import { hostCatalogue } from "../architecture/host/catalogue.mjs";
import { compileIsolated, isolationDeps } from "../architecture/host/isolation.mjs";
import { checkCoverage } from "../architecture/host/coverage.mjs";
import { parseSources } from "../architecture/host/import-graph.mjs";
import { runCase } from "../host-cases/case.mjs";
import { identifySingleModule, loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { syntaxConstructorInputs } from "./fixtures/hir-syntax.mjs";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const moduleIdentity = "M[P[%002Fproject];main.ts]";
const definitionIdentity = `D[${moduleIdentity}]`;
const bodyIdentity = `B[${definitionIdentity};module;0]`;
const tooling = process.env.TSONIC_HOST_TOOLING_ROOT ?? repository;
const runtimeNames = ["index","bindings","declaration-scopes","storage","pragmas","endpoints","children","walk","operators"];
runtimeNames.push("copy-auxiliary", "copy-expressions", "copy-node", "copy-statements", "copy-syntax", "copy-types", "grouping-frontier");
runtimeNames.push("child-slot-storage", "control-slots", "declaration-slots", "documentation-slots", "expression-slots", "header-slots", "jsx-slots", "module-slots", "type-slots");
runtimeNames.push("static-storage", "storage-inputs", "class-source", "call-bindings", "suspension-channels", "layout");
const runtimeFiles = runtimeNames.map(name => resolve(repository, `packages/host/dist/ir-hir/${name}.js`));
const ownedSources = ["contract", "capture-data", "binding-data", ...runtimeNames].map(name => `packages/host/src/ir-hir/${name}.ts`);
const inspector = new Session();
const post = (method, parameters = {}) => new Promise((done, reject) => {
  inspector.post(method, parameters, (error, value) => error === null ? done(value) : reject(error));
});
let product;
let ids;
let childrenOfSyntax;
let indexSyntaxTree;
let walkSyntaxTree;
let evidenceDirectory;

before(async () => {
  assert.equal(process.env.TSONIC_TEST_ADMISSION !== undefined && process.env.TSONIC_TEST_ADMISSION_OWNER !== undefined,
    true, "the real whole unit, pure cases and compiler children use one admitted aggregate process-group guard");
  mkdirSync(resolve(repository, ".temp/host-f-ir-hir"), { recursive: true });
  evidenceDirectory = mkdtempSync(resolve(repository, ".temp/host-f-ir-hir/proof-"));
  inspector.connect();
  await post("Debugger.enable");
  await post("Profiler.enable");
  await post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
  product = await import(pathToFileURL(resolve(repository, "packages/host/dist/ir-hir/index.js")).href);
  ids = await import(pathToFileURL(resolve(repository, "packages/host/dist/ids/index.js")).href);
  ({ childrenOfSyntax, indexSyntaxTree, walkSyntaxTree } = product);
});

test("ordinary instance field authority excludes static, abstract and crossed source declarations", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    abstract class First {
      present: boolean = true;
      static shared: boolean = false;
      abstract abstractField: boolean;
    }
    class Second { present: boolean = false; }`);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const source = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [first, second] = source.tree.statements.nodes;
  const [present, shared, abstractField] = first.members.nodes;
  const peer = second.members.nodes[0];
  const select = product.checkedOrdinaryInstanceField;
  let paid = 0;
  const admit = work => { paid += work; return true; };
  assert.equal(select(first, present, admit), true);
  assert.equal(paid > 0, true);
  for (const field of [shared, abstractField, peer]) assert.equal(select(first, field, () => true), false);
  const unopened = new Proxy(present, { get(_target, key) { assert.fail(`an unadmitted field read ${String(key)}`); } });
  assert.equal(select(first, unopened, () => false), false);
});

test("a checked callable end belongs to its own body, not a sibling or module", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", "export function falls():void {} export function closed():void {return;}");
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const source = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  for (const [name, expected] of [["falls", true], ["closed", false], [null, null]]) {
    const body = source.bodies.find(row => name === null ? row.root.kind === "SourceFile" : row.owner.endsWith(";" + name + "]"));
    assert.equal(body.reachesEnd, expected);
  }
});

for (const merged of [false, true]) test(`a checked ${merged ? "merged" : "single-declaration"} promise selects its completion from the actual applied operand`, async () => {
  const fixture = await loadFrontFixture();
  const { nativeInt32Input } = await import("./fixtures/native-int32-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = await nativeInt32Input(fixture, `
    interface Other<T> { unbox(): T; }
    ${merged ? "interface Other<T> { otherValue(): T; }" : ""}
    export async function load(handle: Promise<(Promise<Native>)>, crossed: Promise<Other<Native>>, value: Native): Promise<Native> {
      await handle; return value;
    }`, true, ["load"], {}, [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent
      + " interface Promise<T> { then(accept: (value:T) => void): void; }"
      + (merged ? " interface Promise<T> { observe(): T; }" : "") }]);
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok", JSON.stringify(source.diagnostics));
  const module = source.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const callable = module.tree.statements.nodes.at(-1);
  const site = callable.body.statements.nodes[0].expression;
  const { route, completion } = site.tsonic.protocol.value;
  assert.equal(route.kind, "native-promise");
  assert.equal(route.depth, 2);
  const table = fixture.types.viewTypes(source.value.types);
  const signature = table.signatures[callable.tsonic.signatures[0].signature];
  const [handle, crossed, scalar] = signature.parameters.map(row => row.type);
  assert.equal(table.terms[handle].kind, merged ? "merged-interface" : "declared");
  assert.deepEqual(table.terms[scalar], { kind: "primitive", primitive: "int32" });
  assert.deepEqual(table.terms[completion], { kind: "primitive", primitive: "float64" });
  assert.notEqual(route.handle, handle);
  const project = (operand, cap) => {
    const reads = [];
    const stop = {};
    let work = 0;
    const terms = new Proxy(table.terms, { get(source, key) {
      if (key !== "length") reads.push([key, work]);
      return Reflect.get(source, key);
    } });
    const result = product.checkedPromiseCompletionOf(route, operand, { ...table, terms }, count => {
      if (count > cap - work) return stop;
      work += count;
      return null;
    });
    if (result.kind === "resource-stop") assert.equal(result.stop === stop, true);
    return { reads, work, result };
  };
  for (const [operand, expected] of [[handle, scalar], [route.handle, completion], [crossed, null], [scalar, null]]) {
    const full = project(operand, Infinity);
    assert.deepEqual(full.result, { kind: "complete", value: expected });
    assert.deepEqual(project(operand, full.work).result, full.result);
    for (let cap = 0; cap < full.work; cap++) {
      const prefix = project(operand, cap);
      assert.equal(prefix.result.kind, "resource-stop");
      assert.deepEqual(prefix.reads, full.reads.filter(([, paid]) => paid <= cap));
    }
  }
});

for (const merged of [false, true]) test(`a suspended call projects its ${merged ? "merged" : "single"} nominal channel under its actual signature bindings`, async () => {
  const fixture = await loadFrontFixture();
  const { nativeInt32Input } = await import("./fixtures/native-int32-input.mjs");
  const { insertFixtureSignature } = await import("./fixtures/types-construction.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = await nativeInt32Input(fixture, `
    interface Other<T> { unwrap(): T; }
    ${merged ? "interface Other<T> { second(): T; }" : ""}
    export async function lift<T>(value:T):Promise<T> { return value; }
    export function concrete(value: Native, other: Other<Native>):Native { return value; }
  `, true, ["lift", "concrete"], {}, [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent
    + " interface Promise<T> { then(accept: (value:T) => void): void; }"
    + (merged ? " interface Promise<T> { observe(): T; }" : "") }]);
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok", JSON.stringify(source.diagnostics));
  const arena = source.value.types;
  const module = source.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const body = module.bodies.find(row => row.owner.endsWith(";lift]"));
  const { suspension } = body;
  const original = fixture.types.readSignature(arena, suspension.completion.value.component.path[0].signature);
  const concrete = fixture.types.readSignature(arena, module.tree.statements.nodes.at(-1).tsonic.signatures[0].signature);
  const [scalar, foreign] = concrete.parameters.map(parameter => parameter.type);
  const bound = fixture.types.substituteSignature(arena, [original.id], { methodBindings: [
    { kind: "bound", parameter: original.typeParameters[0].declaration, type: scalar }
  ], classBindings: [], capturedBindings: [], selfBindings: [] }, input.limits.instantiation.typeExpansion, "selected", source.value.typeWork);
  assert.equal(bound.kind, "complete");
  const applied = fixture.types.readSignature(arena, bound.value[0]);
  assert.notEqual(original.id, applied.id);
  const crossed = insertFixtureSignature(fixture.types, arena, { ...applied, result: foreign });
  const table = fixture.types.viewTypes(arena);
  assert.equal(table.terms[applied.result].kind, merged ? "merged-interface" : "declared");
  assert.equal(table.terms[foreign].kind, table.terms[applied.result].kind);
  assert.deepEqual(table.terms[scalar], { kind: "primitive", primitive: "int32" });
  const project = (signature, maximumWork, maximumRecords) => {
    let work = 0, records = 0;
    const stop = {};
    const reads = [];
    const terms = new Proxy(table.terms, { get(rows, key) {
      reads.push([key, work, records]);
      return Reflect.get(rows, key);
    } });
    const result = product.checkedExecutionChannelsOf(suspension, original.id, signature, { ...table, terms }, (count, retain) => {
      if (count > maximumWork - work || retain > maximumRecords - records) return stop;
      work += count;
      records += retain;
      return null;
    });
    if (result.kind === "resource-stop") assert.equal(result.stop === stop, true);
    return { result, reads, work, records };
  };
  for (const [signature, completion] of [[original, suspension.completion.value.type], [applied, scalar], [table.signatures[crossed], null]]) {
    const full = project(signature, Infinity, Infinity);
    assert.deepEqual(full.result, completion === null ? { kind: "wrong-channel" } : { kind: "complete",
      value: { signature: signature.id, completion, yielded: null, sent: null } });
    for (const [limit, spend] of [["work", full.work], ["created", full.records]]) for (let cap = 0; cap < spend; cap++) {
      const prefix = project(signature, limit === "work" ? cap : Infinity, limit === "created" ? cap : Infinity);
      assert.equal(prefix.result.kind, "resource-stop");
      assert.deepEqual(prefix.reads, full.reads.filter(([, work, records]) => limit === "work" ? work <= cap : records <= cap));
    }
  }
});

test("a checked computed symbol key distinguishes its direct global reference from an equal alias", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "es2024", `
    declare const alias: typeof Symbol;
    class Direct { [Symbol.iterator](): boolean { return true; } }
    class Indirect { [alias.iterator](): boolean { return true; } }
    export function run(): boolean { return true; }
  `, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { module } = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint);
  const computedNames = tree => tree.statements.nodes.filter(node => node.kind === "ClassDeclaration").map(node => node.members.nodes[0].name);
  const [direct, alias] = computedNames(module.tree);
  assert.equal(direct.kind, "ComputedPropertyName");
  assert.equal(alias.kind, "ComputedPropertyName");
  assert.deepEqual(direct.tsonic.key, alias.tsonic.key);
  assert.equal(direct.tsonic.key.value.kind, "symbol");
  assert.equal(direct.tsonic.directGlobalSymbol, true);
  assert.equal(alias.tsonic.directGlobalSymbol, false);
  assert.notEqual(direct.expression.expression.id, alias.expression.expression.id);
  const [owner, other] = module.tree.statements.nodes.filter(node => node.kind === "ClassDeclaration");
  const stopped = {};
  const reads = [];
  const emitted = [];
  const expression = direct.expression;
  const continuation = (cap, eligible = () => true) => {
    let work = 0;
    return product.visitCheckedClassKeys(owner, units => {
      if (units > cap - work) return stopped;
      work += units;
      return null;
    }, eligible, (name, root) => {
      emitted.push({ name, root });
      return null;
    });
  };
  try {
    Object.defineProperty(direct, "expression", { configurable: true, enumerable: true, get: () => {
      reads.push(direct.id);
      return expression;
    } });
    for (const cap of [0, 1, 2]) assert.equal(continuation(cap) === stopped, true);
    assert.equal(continuation(2, node => node !== direct), null);
    assert.deepEqual(reads, []);
    assert.deepEqual(emitted, []);
    assert.equal(continuation(3), null);
    assert.deepEqual(reads, [direct.id]);
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].name === direct && emitted[0].root === expression, true);
  } finally { Object.defineProperty(direct, "expression", { configurable: true, enumerable: true, writable: true, value: expression }); }
  const execution = product.walkCheckedModuleExecution(module.tree, [owner.id, other.id], current =>
    current === owner ? emitted.map(slot => slot.root) : null);
  assert.equal(execution.filter(node => node === expression).length, 1);
  assert.equal(execution.includes(alias.expression), false);
  assert.equal(execution.includes(owner.members.nodes[0].body), false);

  const localInput = analysisInput(fixture, "sdk-minimal", `
    interface SymbolConstructor { readonly iterator: unique symbol; }
    declare var Symbol: SymbolConstructor;
    class Declared { [Symbol.iterator]():boolean { return true; } }
    export function run():boolean { return true; }
  `, ["run"]);
  const declared = captureSourceBarrier(localInput);
  assert.equal(declared.kind, "ok", JSON.stringify(declared.diagnostics));
  const local = declared.value.modules.find(row => row.module.module === localInput.snapshot.entryPoint);
  const [written] = computedNames(local.module.tree);
  assert.equal(written.tsonic.key.value.kind, "symbol");
  assert.equal(written.tsonic.directGlobalSymbol, false);
});

test("a checked static field requires its actual receiver and declaring storage", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Base { static flag:boolean=false; value:boolean=false; }
    class Derived extends Base {}
    export function named():boolean { return (Derived).flag; }
    export function held(receiver:typeof Derived):boolean { return receiver.flag; }
    export function instance(receiver:Derived):boolean { return receiver.value; }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { checked, modules, types, bindingOf } = captured.value;
  const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [base, , named, held, instance] = module.tree.statements.nodes;
  const reference = declaration => {
    const body = checked.bodies.get(declaration.tsonic.body);
    return { body: body.body, node: body.root.statements.nodes[0].expression.id };
  };
  const readers = {
    bodyOf: id => checked.bodies.get(id) ?? null, nodeOf: checked.nodeOf, bindingOf,
    itemOf: definition => {
      const node = checked.declarationSourceOf(definition);
      return node === null ? null : checked.nodeOf(node);
    },
    typeOf: type => fixture.types.readType(types, type),
  };
  const namedRef = reference(named);
  const heldRef = reference(held);
  const attempts = [];
  const metered = (workCap, recordCap) => {
    let work = 0;
    let records = 0;
    let stopped = false;
    return product.checkedClassStaticFieldOf(namedRef, {
      ...readers,
      admit: (units, entries) => {
        assert.equal(stopped, false);
        if (work + units > workCap || records + entries > recordCap) {
          stopped = true;
          return false;
        }
        work += units;
        records += entries;
        attempts.push([work, records]);
        return true;
      },
    });
  };
  const direct = metered(Infinity, Infinity);
  assert.equal(direct.qualifier, "name");
  const property = base.members.nodes[0];
  assert.deepEqual(direct.field, { owner: property.tsonic.declaration.definition, node: property.id });
  const alternate = product.checkedClassStaticFieldOf(heldRef, { ...readers, admit: () => true });
  assert.equal(alternate.qualifier, "evaluate");
  assert.deepEqual(alternate.field, direct.field);
  assert.equal(alternate.carrier, direct.carrier);
  assert.equal(product.checkedClassStaticFieldOf(reference(instance), { ...readers, admit: () => true }), null);
  assert.equal(product.checkedClassStaticFieldOf(namedRef, {
    ...readers, admit: () => true, nodeOf: node => node.value.node === direct.receiver.node
      ? checked.nodeOf({ kind: "body", value: alternate.receiver }) : checked.nodeOf(node),
    typeOf: () => assert.fail("The crossed receiver cannot open its carrier."),
  }), null);
  for (const [work, records] of attempts.slice()) {
    assert.equal(metered(work - 1, Infinity), null);
    if (records !== 0) assert.equal(metered(Infinity, records - 1), null);
  }
});

test("a native class test authenticates its checked operand and class rather than the qualifier type alone", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Failure { flag: boolean = false; }
    class Peer { flag: boolean = false; }
    export function named(value: unknown): boolean { return value instanceof (Failure); }
    export function other(value: unknown): boolean { return value instanceof Peer; }
    export function held(value: unknown, qualifier: typeof Failure): boolean { return value instanceof qualifier; }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const { checked, modules, types, bindingOf } = captured.value;
  const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [failure, peer, named, other, held] = module.tree.statements.nodes;
  const occurrence = declaration => {
    const body = checked.bodies.get(declaration.tsonic.body);
    return { body: body.body, node: body.root.statements.nodes[0].expression.id };
  };
  const namedAt = occurrence(named);
  const otherAt = occurrence(other);
  const readers = { nodeOf: checked.nodeOf, bindingOf, admit: () => true,
    itemOf: definition => {
      const node = checked.declarationSourceOf(definition);
      return node === null ? null : checked.nodeOf(node);
    },
    typeOf: type => fixture.types.readType(types, type) };
  const left = product.checkedClassTestOf(namedAt, readers);
  const right = product.checkedClassTestOf(otherAt, readers);
  const written = checked.nodeOf({ kind: "body", value: namedAt });
  assert.deepEqual(left, { operand: written.left.id, qualifier: written.right.id,
    target: { owner: failure.tsonic.definition, node: failure.id } });
  assert.deepEqual(right.target, { owner: peer.tsonic.definition, node: peer.id });
  assert.equal(product.checkedClassTestOf(occurrence(held), readers), null);
  assert.equal(product.checkedClassTestOf(namedAt, { ...readers, itemOf: () => peer }), null);
  const crossed = checked.nodeOf({ kind: "body", value: { body: otherAt.body, node: right.qualifier } });
  assert.equal(product.checkedClassTestOf(namedAt, { ...readers,
    nodeOf: reference => reference.kind === "body" && reference.value.node === left.qualifier ? crossed : checked.nodeOf(reference),
    typeOf: () => assert.fail("a foreign qualifier cannot open its type"),
  }), null);
  const prefix = [];
  const run = (limit, retained) => {
    let work = 0;
    let records = 0;
    let stopped = false;
    return product.checkedClassTestOf(namedAt, { ...readers, admit: (amount, entries) => {
      assert.equal(stopped, false);
      stopped = work + amount > limit || records + entries > retained;
      if (stopped) return false;
      work += amount;
      records += entries;
      if (limit === Infinity && retained === Infinity) prefix.push(work);
      return true;
    } });
  };
  assert.deepEqual(run(Infinity, Infinity), left);
  for (const work of prefix) assert.equal(run(work - 1, Infinity), null);
  assert.equal(run(Infinity, 1), null);
});

test("a caught class view qualifies the exact positive branch and the original field receiver", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Failure { flag: boolean = false; }
    export function inspect(value: Failure): boolean {
      try { throw value; }
      catch (caught) {
        if ((caught instanceof Failure)) { return caught.flag; }
        throw caught;
      }
    }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const { checked, modules, types, bindingOf } = captured.value;
  const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [failure, inspect] = module.tree.statements.nodes;
  const body = checked.bodies.get(inspect.tsonic.body);
  const [branch, outside] = body.root.statements.nodes[0].catchClause.block.statements.nodes;
  const access = branch.thenStatement.statements.nodes[0].expression;
  const readers = { nodeOf: checked.nodeOf, bindingOf, bodyOf: id => checked.bodies.get(id) ?? null, admit: () => true,
    itemOf: definition => {
      const node = checked.declarationSourceOf(definition);
      return node === null ? null : checked.nodeOf(node);
    },
    typeOf: type => fixture.types.readType(types, type) };
  const view = product.checkedCatchClassViewOf(body, access.expression, readers);
  assert.deepEqual(view, { occurrence: { body: body.body, node: access.expression.id }, storage: body.locals[view.local.local].checkerSlot.value,
    result: access.expression.tsonic.value.views.read.value,
    predicate: { body: body.body, node: branch.expression.expression.id },
    target: { owner: failure.tsonic.definition, node: failure.id }, local: access.expression.tsonic.resolution.local });
  const field = product.checkedSourceObjectFieldsOf(body, readers).field(access);
  assert.equal(field.kind, "local");
  assert.deepEqual(field.local, view.local);
  assert.equal(field.receiver, view.result);
  assert.equal(field.field, failure.members.nodes[0].tsonic.declaration.definition);
  assert.equal(product.checkedCatchClassViewOf(body, outside.expression, readers), null);
  const checkpoints = [];
  const attempt = limit => {
    let work = 0;
    let stopping = false;
    return product.checkedCatchClassViewOf(body, access.expression, { ...readers,
      admit: amount => {
        assert.equal(stopping, false);
        work += amount;
        stopping = work > limit;
        if (!stopping && limit === Infinity) checkpoints.push(work);
        return !stopping;
      } });
  };
  assert.deepEqual(attempt(Infinity), view);
  for (const work of checkpoints) assert.equal(attempt(work - 1), null);
});

test("a mutable reference holds only its actual closed source declarations and selected field", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  for (const [sourceType, byValueCall] of [["Box", false], ["Twin", false], ["Box", true]]) {
    const source = `type Box = { flag:boolean }; type Twin = { flag:boolean };
      export function read(first:Box, second:${sourceType}, value:boolean):boolean {
        let alias = first; alias = second; ${byValueCall ? "observe(alias);" : ""} alias.flag = value; return alias.flag;
      }
      ${byValueCall ? "function observe(box: Box): boolean { return box.flag; }" : ""}`;
    const input = analysisInput(fixture, "sdk-minimal", source);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
    const { checked, modules } = captured.value;
    const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
    const [box, twin, callable] = module.tree.statements.nodes;
    const body = checked.bodies.get(callable.tsonic.body);
    const statements = body.root.statements.nodes;
    const reassignment = statements[1];
    const write = statements.at(-2);
    const returned = statements.at(-1);
    const place = write.expression.left;
    const read = returned.expression;
    const local = read.expression.tsonic.resolution.local;
    const itemOf = definition => checked.nodeOf(checked.declarationSourceOf(definition));
    const slot = body.locals[local.local];
    const binding = checked.nodeOf(slot.declaration);
    const bound = binding.tsonic.inferredTypeBound;
    const sources = body.params.slice(0, 2).map(formal => formal.local);
    assert.equal(reassignment.expression.right.tsonic.resolution.local.local, sources[1]);
    if (byValueCall) {
      const call = statements[2].expression;
      assert.equal(call.kind, "CallExpression");
      assert.equal(call.arguments.nodes[0].tsonic.resolution.local.local, local.local);
    }
    assert.equal(box.tsonic.definition === twin.tsonic.definition, false);
    const scalar = () => assert.fail("A scalar field annotation has no object value to open.");
    const storage = { bodyOf: id => checked.bodies.get(id) ?? null, nodeOf: checked.nodeOf, itemOf,
      bindingOf: captured.value.bindingOf, typeOf: scalar, admit: () => true };
    if (sourceType === "Twin") {
      assert.equal(product.checkedSourceObjectFieldsOf(body, storage).field(read), null);
      continue;
    }
    assert.equal(bound.kind, "available");
    assert.deepEqual(bound.value.sources, [binding.initializer.id, reassignment.expression.right.id]);
    const expectedField = { kind: "local", local, declaration: box.tsonic.definition, receiver: slot.checkerSlot.value,
      occurrence: { body: body.body, node: place.id }, field: place.tsonic.origins.value[0].declaration, parent: null,
      requiredReference: null, presence: null };
    const access = bodySource(place.id, body.body);
    const first = body.locals[sources[0]].declaration;
    const second = body.locals[sources[1]].declaration;
    const placed = binding.tsonic.initializer;
    const placedLookup = 1 + placed.length;
    const replacementLookup = 1 + body.body.length;
    const replacementWork = 5 + placedLookup + replacementLookup;
    const initialWork = 7 + 2 * placedLookup + replacementLookup;
    const totalWork = 11 + 2 * placedLookup + replacementLookup;
    const totalCreated = 8 + 3;
    const readsAt = [[access, 1, 0], [slot.declaration, 2, 1],
      [bodySource(reassignment.expression.right.id, body.body), replacementWork, 5], [second, replacementWork, 5],
      [bodySource(binding.initializer.id, placed), initialWork, 6], [first, initialWork, 6]];
    for (const [maximumWork, maximumCreated] of [
      ...Array.from({ length: totalWork + 1 }, (_, work) => [work, totalCreated]),
      ...Array.from({ length: totalCreated }, (_, created) => [totalWork, created]),
    ]) {
      let spent = 0, created = 0, stopped = false;
      const reads = [];
      const proof = product.checkedSourceObjectFieldsOf(body, {
        ...storage, nodeOf: reference => { assert.equal(stopped, false); reads.push(reference); return checked.nodeOf(reference); },
        admit: (work, entries) => {
          if (stopped || spent + work > maximumWork || created + entries > maximumCreated) { stopped = true; return false; }
          spent += work; created += entries;
          return true;
        },
      }).field(place);
      assert.deepEqual(reads, readsAt.filter(([, work, entries]) => work <= maximumWork && entries <= maximumCreated)
        .map(([reference]) => reference), `prefix at ${maximumWork}/${maximumCreated}`);
      const complete = maximumWork === totalWork && maximumCreated === totalCreated;
      assert.equal(stopped, !complete);
      assert.deepEqual(proof, complete ? expectedField : null);
      if (complete) assert.deepEqual([spent, created], [totalWork, totalCreated]);
    }
    assert.deepEqual(product.checkedSourceObjectFieldsOf(body, storage).field(read),
      { ...expectedField, occurrence: { body: body.body, node: read.id } });
  }
});

test("a checked return holding borrows the actual endpoint and either its annotation or completed inferred carrier", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { readSignature, readType } = await import("../../packages/host/dist/ir-types/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    type Box = { flag: boolean };
    export function reference(value: Box): Box { return value; }
    export function twin(value: Box): Box { return value; }
    export function optional(value: Box | undefined): Box | undefined { return value; }
    export function scalar(value: boolean): boolean { return value; }
    interface Nominal { readonly flag: boolean }
    export function inferred(value: Nominal) { return value; }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const { checked, modules, types, bindingOf } = captured.value;
  const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [, reference, twin, optional, scalar, , inferred] = module.tree.statements.nodes;
  const itemOf = definition => checked.nodeOf(checked.declarationSourceOf(definition));
  const storage = { bodyOf: identity => checked.bodies.get(identity) ?? null, nodeOf: checked.nodeOf, itemOf, bindingOf,
    typeOf: type => readType(types, type) };
  for (const [declaration, expected] of [[reference, "reference"], [optional, "reference-optional"], [scalar, null], [inferred, "reference"]]) {
    const [endpoint] = declaration.tsonic.signatures;
    const { result } = readSignature(types, endpoint.signature);
    let work = 0;
    const full = product.checkedSourceResultHoldingOf(declaration, endpoint, result, { ...storage,
      admit: amount => { work += amount; return true; } });
    assert.equal(full, expected);
    if (expected === null) continue;
    let remaining = work - 1;
    let stopped = false;
    assert.equal(product.checkedSourceResultHoldingOf(declaration, endpoint, result, { ...storage,
      admit: amount => {
        if (stopped || amount > remaining) { stopped = true; return false; }
        remaining -= amount;
        return true;
      },
    }), null);
    assert.equal(stopped, true);
    const [other] = twin.tsonic.signatures;
    assert.equal(product.checkedSourceResultHoldingOf(declaration, other, result, {
      ...storage, admit: () => true, typeOf: () => assert.fail("a crossed endpoint must not open its type"),
    }), null);
  }
});

test("nominal reference holding admits the actual result before opening its declaring owner", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { readSignature, readType } = await import("../../packages/host/dist/ir-types/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    interface Box { readonly flag:boolean }
    interface Peer { readonly flag:boolean }
    export function read(value:Box):Box { return value; }
    export function optional(value:Box|undefined):Box|undefined { return value; }
    export function structural(value:{ readonly flag:boolean }):{ readonly flag:boolean } { return value; }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const { modules, types } = captured.value;
  const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [box, peer, read, optional, structural] = module.tree.statements.nodes;
  const typeOf = type => readType(types, type);
  for (const [owner, expected] of [[read, "reference"], [optional, "reference-optional"]]) {
    const result = readSignature(types, owner.tsonic.signatures[0].signature).result;
    const cost = (owner === optional ? 2 : 1) + 2 + box.tsonic.definition.length;
    for (const cap of [0, cost - 1, cost]) {
      let work = 0, owners = 0, stopped = false;
      const holding = product.checkedNominalReferenceHoldingOf(result, {
        typeOf: type => { assert.equal(stopped, false); return typeOf(type); },
        itemOf: definition => { assert.equal(stopped, false); assert.equal(definition, box.tsonic.definition); owners++; return box; },
        admit: count => {
          if (work + count > cap) { stopped = true; return false; }
          work += count;
          return true;
        },
      });
      assert.equal(holding, cap === cost ? expected : null);
      assert.equal(owners, cap === cost ? 1 : 0);
    }
    assert.equal(product.checkedNominalReferenceHoldingOf(result, { typeOf, itemOf: () => peer, admit: () => true }), null);
  }
  const sameShape = readSignature(types, structural.tsonic.signatures[0].signature).result;
  assert.equal(product.checkedNominalReferenceHoldingOf(sameShape, {
    typeOf, itemOf: () => assert.fail("a shape must not open a nominal owner"), admit: () => true,
  }), null);
});

test("readonly reference flows use their own return or placed variable annotation", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { readType } = await import("../../packages/host/dist/ir-types/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    type Item = { count: number };
    type View = { readonly count: number };
    export function direct(input: Item): View { return input; }
    export function held(input: Item): View { const result: View = input; return result; }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { checked, modules, types, bindingOf } = captured.value;
  const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [, , direct, held] = module.tree.statements.nodes;
  const owner = checked.bodies.get(direct.tsonic.body);
  const returned = owner.root.statements.nodes[0].expression;
  const variable = held.body.statements.nodes[0].declarationList.declarations.nodes[0];
  const placed = checked.bodies.get(variable.tsonic.initializer);
  const read = { bodyOf: identity => checked.bodies.get(identity) ?? null, nodeOf: checked.nodeOf,
    itemOf: identity => checked.nodeOf(checked.declarationSourceOf(identity)), bindingOf, typeOf: type => readType(types, type) };
  for (const [body, value, role, annotation] of [[owner, returned, "return", direct.type],
    [placed, placed.root, "initialization", variable.type]]) {
    const from = value.tsonic.value.views.read.value;
    const to = annotation.tsonic.type.value;
    const at = { owner: body.owner, node: annotation.id };
    const prove = (destination, storage, readers) => product.checkedReferenceFlowOf(body, value, role, destination, from, storage, readers);
    let work = 0;
    assert.equal(prove(at, to, { ...read, admit(amount) { work += amount; return true; } }), true);
    let remaining = work - 1;
    assert.equal(prove(at, to, { ...read, admit(amount) { remaining -= amount; return remaining >= 0; } }), false);
    assert.equal(prove(at, from, { ...read, admit: () => true }), false);
    assert.equal(prove({ ...at, owner: held.tsonic.definition }, to, { ...read, admit: () => true,
      itemOf: () => assert.fail("a different annotation owner cannot open its declaration") }), false);
  }
});

test("nullable nominal result holding qualifies the actual authored present declaration", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { readSignature, readType } = await import("../../packages/host/dist/ir-types/index.js");
  const { accountFailure, chargeWork, chargeResultEntries, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { InvocationAccount } = await import("../../packages/host/dist/dataflow/account.js");
  const { checkReachedProofCuts } = await import("./fixtures/dataflow-cuts.mjs");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { flag: boolean; }
    class Peer { flag: boolean; }
    export function direct(value: Box): Box { return value; }
    export function optional(value: Box, choice: boolean): Box | null { if (choice) return value; return null; }
    export function foreign(value: Peer): Peer | undefined { return value; }
    export function asserted(value: Box | undefined): Box { return value!; }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { checked, modules, types, bindingOf } = captured.value;
  const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [box, peer, direct, optional, foreign, asserted] = module.tree.statements.nodes;
  const itemOf = definition => checked.nodeOf(checked.declarationSourceOf(definition));
  const holder = (account, declaration, lookup = itemOf) => {
    const [endpoint] = declaration.tsonic.signatures;
    const { result } = readSignature(types, endpoint.signature);
    const value = product.checkedSourceResultHoldingOf(declaration, endpoint, result, {
      bodyOf: identity => checked.bodies.get(identity) ?? null, nodeOf: checked.nodeOf, itemOf: lookup,
      bindingOf, typeOf: type => readType(types, type),
      admit: (work, records) => (chargeWork(account, work) ?? chargeResultEntries(account, records)) === null,
    });
    return accountFailure(account) ?? { kind: "complete", value };
  };
  const account = () => createAccount(input.limits.dataflow);
  assert.deepEqual(holder(account(), direct), { kind: "complete", value: "reference" });
  for (const declaration of [optional, foreign]) {
    checkReachedProofCuts(InvocationAccount.stateOf, meter => holder(meter, declaration),
      "reference-optional", declaration.name.text);
  }
  const boxIdentity = box.tsonic.definition;
  assert.deepEqual(holder(account(), optional, definition => definition === boxIdentity ? peer : itemOf(definition)),
    { kind: "complete", value: null });
  const body = checked.bodies.get(asserted.tsonic.body);
  const value = body.root.statements.nodes[0].expression;
  const [endpoint] = asserted.tsonic.signatures;
  const signature = readSignature(types, endpoint.signature);
  const storage = signature.parameters[0].type;
  const present = signature.result;
  const reference = { owner: asserted.tsonic.definition, node: asserted.type.id };
  const prove = (meter, operand, from, at = reference, owner = body) => {
    const proof = product.checkedOptionalReferenceReturnOf(owner, operand, at, from, present, {
      bodyOf: identity => checked.bodies.get(identity) ?? null, nodeOf: checked.nodeOf, itemOf, bindingOf,
      typeOf: type => readType(types, type),
      admit: (work, records) => (chargeWork(meter, work) ?? chargeResultEntries(meter, records)) === null,
    });
    return accountFailure(meter) ?? { kind: "complete", value: proof };
  };
  const expected = { storage, present };
  const stopped = createAccount({ ...input.limits.dataflow, maximumWork: 0 });
  const unreadBody = new Proxy(body, { get() { return assert.fail("The first cut must not open the body identity."); } });
  assert.equal(prove(stopped, value, storage, reference, unreadBody) === accountFailure(stopped), true);
  assert.equal(prove(stopped, value, storage, reference, unreadBody) === accountFailure(stopped), true);
  const unpaid = createAccount({ ...input.limits.dataflow, maximumWork: 1 });
  const unreadReturn = { get parent() { return assert.fail("The unpaid body key cannot open the return parent."); } };
  assert.equal(prove(unpaid, unreadReturn, storage) === accountFailure(unpaid), true);
  checkReachedProofCuts(InvocationAccount.stateOf, meter => prove(meter, value, storage), expected, "asserted optional return");
  assert.deepEqual(prove(account(), value, present), { kind: "complete", value: null });
  const copied = { ...value, get tsonic() { return assert.fail("A different expression cannot lend a return proof."); } };
  assert.deepEqual(prove(account(), copied, storage), { kind: "complete", value: null });
  assert.deepEqual(prove(account(), value, storage, { owner: foreign.tsonic.definition, node: foreign.type.id }),
    { kind: "complete", value: null });
});

test("an unannotated receiving local borrows the exact authored call result's native object holding", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { readType } = await import("../../packages/host/dist/ir-types/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { flag:boolean; }
    function make():Box { return new Box(); }
    function other():Box { return new Box(); }
    export function use(choice:boolean):boolean {
      const item = (make());
      item.flag = choice;
      return item.flag;
    }
  `, ["use"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { checked, modules, types, bindingOf } = captured.value;
  const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [box, make, other, use] = module.tree.statements.nodes;
  const body = checked.bodies.get(use.tsonic.body);
  const field = body.root.statements.nodes[2].expression;
  const local = field.expression.tsonic.resolution.local;
  const declaration = checked.nodeOf(body.locals[local.local].declaration);
  assert.equal(declaration.type, null);
  const initializer = checked.bodies.get(declaration.tsonic.initializer);
  assert.equal(initializer.root === declaration.initializer, true);
  assert.equal(initializer.root.kind, "ParenthesizedExpression");
  const call = initializer.root.expression;
  const { authoredOffers } = call.tsonic.application.value;
  assert.equal(authoredOffers.declarations[authoredOffers.selected].declaration, make.tsonic.definition);
  assert.equal(make.type.tsonic.type.value, other.type.tsonic.type.value);
  const calledBody = make.tsonic.body;
  const itemOf = definition => checked.nodeOf(checked.declarationSourceOf(definition));
  const read = { bindingOf, nodeOf: checked.nodeOf, itemOf,
    typeOf: type => readType(types, type), bodyOf: identity => {
      assert.notEqual(identity, calledBody, "holding does not execute or inspect the called body");
      return checked.bodies.get(identity) ?? null;
    } };
  const inspect = (admit, extra = {}) =>
    product.checkedSourceObjectFieldsOf(body, { ...read, ...extra, admit }).field(field);
  let work = 0;
  let entries = 0;
  const complete = inspect((units, records) => { work += units; entries += records; return true; });
  assert.equal(complete.declaration, box.tsonic.definition);
  assert.equal(complete.field, field.tsonic.origins.value[0].declaration);
  assert.equal(complete.occurrence.body, body.body);
  assert.equal(complete.occurrence.node, field.id);
  const offer = authoredOffers.declarations[authoredOffers.selected];
  const watches = [[offer, "declaration"], [offer, "signature"], [make.tsonic, "body"]];
  const originals = watches.map(([row, key]) => Object.getOwnPropertyDescriptor(row, key));
  const seen = watches.map(() => 0);
  for (const [index, [row, key]] of watches.entries()) Object.defineProperty(row, key, { configurable: true, get: () => {
    seen[index] += 1;
    return originals[index].value;
  } });
  try {
    assert.deepEqual(inspect(() => true), complete);
    assert.deepEqual(seen, [1, 1, 1]);
  } finally {
    for (const [index, [row, key]] of watches.entries()) Object.defineProperty(row, key, originals[index]);
  }
  const crossed = new Proxy(other, { get(target, key, receiver) {
    assert.notEqual(key, "type", "an equally typed foreign endpoint must not open its result annotation");
    return Reflect.get(target, key, receiver);
  } });
  assert.equal(inspect(() => true, { itemOf: definition => definition === make.tsonic.definition ? crossed : itemOf(definition) }), null);
  for (const dimension of [0, 1]) {
    const maximum = dimension === 0 ? work : entries;
    for (let cap = 0; cap <= maximum; cap += 1) {
      const spent = [0, 0];
      let stopped = false;
      const proof = inspect((units, records) => {
        const next = [spent[0] + units, spent[1] + records];
        if (next[dimension] > cap || stopped) { stopped = true; return false; }
        spent[0] = next[0]; spent[1] = next[1];
        return true;
      });
      assert.equal(stopped, cap !== maximum);
      assert.deepEqual(proof, cap === maximum ? complete : null);
    }
  }
  const verified = analyzeHostProgram(input);
  assert.equal(verified.kind, "ok", JSON.stringify(verified.diagnostics));

  const imported = fixture.projectSnapshot({
    sourceFiles: {
      "main.ts": `import { make as create } from "./factory";
        export function use(choice:boolean):boolean { const item = create(); item.flag = choice; return item.flag; }`,
      "factory.ts": `export class Box { flag:boolean; } export function make():Box { return new Box(); }`,
    },
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
  });
  const exported = { ...imported, contributions: { ...imported.contributions, externalEntries: [{ module: imported.entryPoint, name: "use" }] } };
  const linked = analyzeHostProgram({ ...input, snapshot: exported });
  assert.equal(linked.kind, "ok", JSON.stringify(linked.diagnostics));
});

test("a named field receiver preserves its own alias and the field that supplied it", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { readType } = await import("../../packages/host/dist/ir-types/index.js");
  for (const optional of [false, true]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      type Child = { flag: boolean };
      type Twin = { flag: boolean };
      type Box = { part: Child${optional ? " | undefined" : ""} };
      export function read(box: Box): boolean {
        ${optional ? "if (box.part === undefined) return false;" : ""}
        return box.part.flag;
      }
    `, ["read"]);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
    const { checked, modules, types } = captured.value;
    const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
    const [child, twin, box, callable] = module.tree.statements.nodes;
    const body = checked.bodies.get(callable.tsonic.body);
    const access = body.root.statements.nodes.at(-1).expression;
    const [part] = box.type.members.nodes;
    const [flag] = child.type.members.nodes;
    const declared = property => property.tsonic.declaration.definition;
    const childType = child.tsonic.type.value;
    const childIdentity = child.tsonic.definition;
    const itemOf = definition => checked.nodeOf(checked.declarationSourceOf(definition));
    const reader = { bodyOf: id => checked.bodies.get(id) ?? null, nodeOf: checked.nodeOf, bindingOf: captured.value.bindingOf,
      itemOf, typeOf: type => readType(types, type), admit: () => true };
    const proof = product.checkedSourceObjectFieldsOf(body, reader).field(access);
    assert.ok(proof);
    assert.equal(proof.receiver, childType);
    assert.equal(proof.field, declared(flag));
    assert.equal(proof.declaration, declared(part));
    assert.equal(proof.parent.field, declared(part));
    assert.equal(proof.parent.declaration, box.tsonic.definition);
    assert.equal(proof.parent.requiredReference, optional ? null : childType);
    assert.deepEqual(proof.parent.presence, optional ? { storage: part.tsonic.declaredType.value, present: childType } : null);
    let childReadAt = null;
    let work = 0;
    let records = 0;
    let childReadRecords = null;
    assert.ok(product.checkedSourceObjectFieldsOf(body, { ...reader, admit: (units, retained) => {
      work += units; records += retained; return true;
    }, itemOf: definition => {
      if (definition === childIdentity) { childReadAt = work; childReadRecords = records; }
      return itemOf(definition);
    } }).field(access));
    assert.ok(childReadAt > 0 && childReadRecords > 0);
    for (const [workCap, recordCap] of [[childReadAt - 1, records], [work, childReadRecords - 1]]) {
      let remainingWork = workCap;
      let remainingRecords = recordCap;
      const stopped = product.checkedSourceObjectFieldsOf(body, { ...reader, admit: (units, retained) => {
        if (units > remainingWork || retained > remainingRecords) return false;
        remainingWork -= units; remainingRecords -= retained; return true;
      }, itemOf: definition => {
        assert.notEqual(definition, declared(flag));
        if (workCap !== work) assert.notEqual(definition, childIdentity);
        return itemOf(definition);
      } }).field(access);
      assert.equal(stopped, null);
    }
    const crossed = product.checkedSourceObjectFieldsOf(body, { ...reader, itemOf: definition => {
      assert.notEqual(definition, declared(flag));
      return definition === childIdentity ? twin : itemOf(definition);
    } }).field(access);
    assert.equal(crossed, null);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.instance.body === body.body);
    assert.deepEqual(selected.mir.blocks.filter(row => row.terminator.kind === "check")
      .map(row => selected.mir.places[row.terminator.place].base.projection.kind), optional ? ["refined"] : []);
  }
});

test("native argument storage reads the actual local binding and stops before an unpaid source read", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    export function entry(input: boolean): boolean {
      let writable: boolean = input;
      const stable: boolean = input;
      writable;
      stable;
      (input);
      return input;
    }
    export function peer(input: boolean): boolean { return input; }
  `, ["entry"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { checked, modules } = captured.value;
  const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [entry, peer] = module.tree.statements.nodes;
  const body = checked.bodies.get(entry.tsonic.body);
  const read = { nodeOf: checked.nodeOf, bodyOf: id => checked.bodies.get(id) ?? null, parentOf: checked.parentOf,
    itemOf: definition => checked.nodeOf(checked.declarationSourceOf(definition)) };
  const source = index => ({ body: body.body, node: body.root.statements.nodes[index].expression.id });
  for (const [index, access] of [[2, "mutable"], [3, "readonly"], [4, "mutable"]]) {
    let work = 0;
    assert.equal(product.checkedNativeArgumentStorageOf(source(index), {
      ...read, admit: units => { work += units; return true; },
    }), access);
    for (let cap = 0; cap < work; cap += 1) {
      let remaining = cap;
      let refused = false;
      assert.equal(product.checkedNativeArgumentStorageOf(source(index), {
        ...read,
        nodeOf: at => { assert.equal(refused, false); return read.nodeOf(at); },
        bodyOf: id => { assert.equal(refused, false); return read.bodyOf(id); },
        admit: units => {
          assert.equal(refused, false);
          refused = units > remaining;
          if (!refused) remaining -= units;
          return !refused;
        },
      }), null);
      assert.equal(refused, true);
    }
  }
  assert.equal(product.checkedNativeArgumentStorageOf(source(2), {
    ...read, bodyOf: () => checked.bodies.get(peer.tsonic.body), admit: () => true,
  }), null);
});

test("a native location reads mutability from the exact owned module declaration", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    let writable: boolean = true;
    const stable: boolean = false;
    export function entry(): boolean { writable; stable; return writable; }
  `, ["entry"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const { checked, modules } = captured.value;
  const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [writable, stable, entry] = module.tree.statements.nodes;
  const body = checked.bodies.get(entry.tsonic.body);
  const read = { nodeOf: checked.nodeOf, bodyOf: id => checked.bodies.get(id) ?? null, parentOf: checked.parentOf,
    itemOf: definition => checked.nodeOf(checked.declarationSourceOf(definition)) };
  const argument = index => ({ body: body.body, node: body.root.statements.nodes[index].expression.id });
  assert.equal(product.checkedNativeArgumentStorageOf(argument(1), { ...read, admit: () => true }), "readonly");
  let total = 0;
  assert.equal(product.checkedNativeArgumentStorageOf(argument(0), {
    ...read, admit: work => { total += work; return true; },
  }), "mutable");
  for (let remaining = 0; remaining < total; remaining += 1) {
    let work = remaining;
    let refused = false;
    assert.equal(product.checkedNativeArgumentStorageOf(argument(0), {
      ...read,
      nodeOf: at => { assert.equal(refused, false); return read.nodeOf(at); },
      itemOf: definition => { assert.equal(refused, false); return read.itemOf(definition); },
      parentOf: node => { assert.equal(refused, false); return read.parentOf(node); },
      admit: units => {
        assert.equal(refused, false);
        refused = units > work;
        if (!refused) work -= units;
        return !refused;
      },
    }), null);
    assert.equal(refused, true);
  }
  assert.equal(product.checkedNativeArgumentStorageOf(argument(0), {
    ...read, itemOf: () => stable.declarationList.declarations.nodes[0], admit: () => true,
  }), null);
  assert.equal(product.checkedNativeArgumentStorageOf(argument(0), {
    ...read, parentOf: () => writable.declarationList, admit: () => true,
  }), null);
});

test("an explicit native placement retains its own checked storage occurrence and admission", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const name = "reference-markers";
  const root = `/project/node_modules/${name}`;
  const source = `
    import { write } from "reference-markers";
    export function entry(value: boolean): boolean {
      let actual: boolean = value;
      const other: boolean = value;
      write(actual);
      write(other);
      return actual;
    }
  `;
  const base = analysisInput(fixture, "sdk-minimal", source, ["entry"]);
  const reference = { package: fixture.packageOf("/semantics"), version: "1", moduleSpecifier: "./plugin.js", exportId: "markers" };
  const manifest = { moduleSpecifier: name, packageName: name, packageVersion: "1.0.0", capabilities: ["call-marker"],
    exports: [{ kind: "call-marker", exportName: "write", marker: "write-only-reference" }] };
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
    externalEntries: base.snapshot.contributions.externalEntries,
    providerPackages: [{ root: "/semantics", name: "semantics" }], semanticModules: [reference],
    otherPackages: [{ root, name, modules: { "index.d.ts": ["declaration", "export declare function write<T>(value: T): T;", true] } }],
    extraFiles: { [root + "/package.json"]: JSON.stringify({ name, version: "1.0.0", types: "index.d.ts" }) },
  });
  const extensions = fixture.front.createCheckerExtensions([{ reference, outputs: [{ kind: "semantics-module", value: manifest }] }]);
  const result = captureSourceBarrier({ ...base, snapshot, extensions });
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const { checked, modules } = result.value;
  const { module } = modules.find(row => row.module.module === snapshot.entryPoint);
  const entry = module.tree.statements.nodes.find(row => row.kind === "FunctionDeclaration");
  const body = checked.bodies.get(entry.tsonic.body);
  const [writable, readonly] = body.root.statements.nodes.slice(2, 4).map(row => row.expression);
  const marked = product.checkedArgumentPlacementOf(writable);
  assert.equal(marked.mode, "byref-writeonly-must-init");
  assert.equal(product.checkedArgumentOperandOf(writable, marked, body.body) === writable.arguments.nodes[0], true);
  assert.equal(product.checkedArgumentOperandOf(readonly, marked, body.body), null);
  const bindings = { nodeOf: checked.nodeOf, bodyOf: id => checked.bodies.get(id) ?? null, parentOf: checked.parentOf,
    itemOf: definition => checked.nodeOf(checked.declarationSourceOf(definition)) };
  const point = node => ({ body: body.body, node: node.id });
  assert.equal(product.checkedNativeArgumentStorageOf(point(writable), { ...bindings, admit: () => true }), "mutable");
  assert.equal(product.checkedNativeArgumentStorageOf(point(readonly), { ...bindings, admit: () => true }), "readonly");
  const guarded = { ...writable, get arguments() { assert.fail("A refused placement did not open its storage operand."); } };
  assert.equal(product.checkedNativeArgumentStorageOf(point(writable), {
    ...bindings, nodeOf: () => guarded, admit: units => units === 1 + body.body.length,
  }), null);
});

test("named by-value views revisit siblings but do not unroll a recursive ancestor", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { readSignature, readType } = await import("../../packages/host/dist/ir-types/index.js");
  for (const recursive of [false, true]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      type Caller = { flag: boolean${recursive ? "; next: Caller | undefined" : ""} };
      type Formal = { flag: boolean${recursive ? "; next: Formal | undefined" : ""} };
      function touch(formal: { x: Formal | undefined; z: Formal }): boolean { return formal.z.flag; }
      export function entry(caller: { x: undefined | Caller; z: Caller }): boolean {
        ${recursive ? "caller; return true;" : "return touch(caller);"}
      }
    `);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
    const { checked, modules, types } = captured.value;
    const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
    const [callerAlias, formalAlias, touch, entry] = module.tree.statements.nodes;
    const body = checked.bodies.get(entry.tsonic.body);
    const expression = body.root.statements.nodes[0].expression;
    const argument = recursive ? expression : expression.arguments.nodes[0];
    const caller = argument.tsonic.value.views.read.value;
    const endpoint = touch.tsonic.signatures.find(row => row.role === "api-body");
    const [formal] = readSignature(types, endpoint.signature).parameters;
    const member = (alias, ordinal) => alias.type.members.nodes[ordinal].tsonic.declaration.definition;
    const reached = [];
    const view = product.checkedReferenceArgumentViewOf({ body, argument: { body: body.body, node: argument.id },
      caller, endpoint, ordinal: 0, formal }, {
      bodyOf: id => checked.bodies.get(id) ?? null, nodeOf: checked.nodeOf, typeOf: type => readType(types, type),
      bindingOf: captured.value.bindingOf,
      itemOf: key => { reached.push(key); return checked.nodeOf(checked.declarationSourceOf(key)); }, admit: () => true,
    });
    const callerFlag = member(callerAlias, 0);
    const formalFlag = member(formalAlias, 0);
    if (recursive) {
      assert.equal(view, null);
      assert.equal(reached.filter(key => key === callerFlag).length, 1);
      assert.deepEqual(reached.slice(-4), [member(callerAlias, 1), callerAlias.tsonic.definition,
        member(formalAlias, 1), formalAlias.tsonic.definition]);
    } else {
      assert.deepEqual(view.fields.map(row => row.parent), [null, 0, null, 2]);
      assert.deepEqual(view.fields.filter(row => row.parent !== null).map(row => [row.caller, row.formal]),
        [[callerFlag, formalFlag], [callerFlag, formalFlag]]);
      const result = analyzeHostProgram(input);
      assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    }
  }
});

test("checked by-value reference views pair actual field declarations and native present arms", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { readSignature, readType } = await import("../../packages/host/dist/ir-types/index.js");
  for (const other of ["boolean", "string", "readonly"]) {
    const same = other === "boolean";
    const input = analysisInput(fixture, "sdk-minimal", `
      function touch(formal: { ${other === "readonly" ? "readonly " : ""}y: ${other === "string" ? "string" : "boolean"}; x: { flag: boolean } | undefined }): boolean { return true; }
      export function entry(caller: { x: undefined | { flag: boolean }; y: boolean }): boolean {
        ${same ? "return touch(caller);" : "caller; return true;"}
      }
    `);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
    const { checked, modules, types } = captured.value;
    const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
    const [touch, entry] = module.tree.statements.nodes;
    const body = checked.bodies.get(entry.tsonic.body);
    const expression = body.root.statements.nodes[0].expression;
    const argument = expression.kind === "CallExpression" ? expression.arguments.nodes[0] : expression;
    const endpoint = touch.tsonic.signatures.find(row => row.role === "api-body");
    const [formal] = readSignature(types, endpoint.signature).parameters;
    const caller = argument.tsonic.value.views.read.value;
    const site = { body, argument: { body: body.body, node: argument.id }, caller, endpoint, ordinal: 0, formal };
    const admissions = [];
    const reads = [];
    const reader = (admit, collect) => ({
      bodyOf: id => checked.bodies.get(id) ?? null,
      bindingOf: captured.value.bindingOf,
      nodeOf: reference => { collect("node", reference.value.node); return checked.nodeOf(reference); },
      itemOf: definition => { collect("item", definition); const actual = checked.declarationSourceOf(definition); return actual === null ? null : checked.nodeOf(actual); },
      typeOf: type => { collect("type", type); return readType(types, type); },
      admit,
    });
    let work = 0;
    let records = 0;
    const output = product.checkedReferenceArgumentViewOf(site, reader((units, retained) => {
      admissions.push([units, retained]); work += units; records += retained; return true;
    }, (role, value) => reads.push([admissions.length, role, value])));
    if (!same) {
      assert.equal(output, null);
      continue;
    }
    assert.ok(output);
    const callerShape = readType(types, caller);
    const formalShape = readType(types, formal.type);
    const [sourceX, sourceY] = callerShape.members;
    const [targetX, targetY] = formalShape.members;
    const [sourceFlag] = readType(types, readType(types, sourceX.read).value).members;
    const [targetFlag] = readType(types, readType(types, targetX.read).value).members;
    const expected = (parent, source, target) => ({ parent, caller: source.origins[0].declaration, callerType: source.read,
      formal: target.origins[0].declaration, formalType: target.read });
    assert.notEqual(caller, formal.type);
    assert.deepEqual(output, { caller, formal: formal.type,
      fields: [expected(null, sourceX, targetX), expected(0, sourceFlag, targetFlag), expected(null, sourceY, targetY)] });
    assert.ok(output.fields.every(row => row.caller !== row.formal));
    for (const [dimension, total] of [["work", work], ["records", records]]) {
      for (let cap = 0; cap < total; cap += 1) {
        let spent = 0;
        let admitted = 0;
        let stopped = false;
        const prefix = [];
        assert.equal(product.checkedReferenceArgumentViewOf(site, reader((units, retained) => {
          assert.equal(stopped, false);
          const cost = dimension === "work" ? units : retained;
          if (cost > cap - spent) { stopped = true; return false; }
          spent += cost;
          admitted += 1;
          return true;
        }, (role, value) => { assert.equal(stopped, false); prefix.push([admitted, role, value]); })), null);
        assert.deepEqual(prefix, reads.filter(([index]) => index <= admitted), `${dimension} at ${cap}`);
      }
    }
    const completeRead = reader(() => true, () => {});
    for (const crossed of [
      { ...site, ordinal: 1 },
      { ...site, argument: { ...site.argument, body: endpoint.body } },
      { ...site, endpoint: { ...endpoint, signature: entry.tsonic.signatures[0].signature } },
      { ...site, formal: { ...formal, declaration: readSignature(types, entry.tsonic.signatures[0].signature).parameters[0].declaration } },
    ]) assert.equal(product.checkedReferenceArgumentViewOf(crossed, completeRead), null);
  }
});

test("checked reference correspondence qualifies both actual declarations of a quoted key", async () => {
  const { checkLiteralFieldCall } = await import("./fixtures/literal-field-call.mjs");
  await checkLiteralFieldCall();
});

test("checked numeric binding distinguishes the declared member from an equal-typed sibling", async () => {
  const { checkLiteralFieldCall } = await import("./fixtures/literal-field-call.mjs");
  await checkLiteralFieldCall("number");
});

test("checked object alias chains preserve the actual terminal declaration and paid lookup order", async () => {
  const { checkObjectAliasHolding } = await import("./fixtures/object-alias-holding.mjs");
  await checkObjectAliasHolding();
});

test("a binding field retains its actual required or guarded enclosing object place", async () => {
  const { checkHeldFieldBinding } = await import("./fixtures/held-field-binding.mjs");
  await checkHeldFieldBinding();
});

test("a held field argument qualifies both actual reference declarations before projection", async () => {
  const { checkHeldReferenceArgument } = await import("./fixtures/held-reference-argument.mjs");
  await checkHeldReferenceArgument();
});

test("an imported object holding borrows each actual qualified binding hop before field selection", async () => {
  const { checkImportedObjectHolding } = await import("./fixtures/imported-object-holding.mjs");
  await checkImportedObjectHolding();
});

test("qualified type names and type-only import annotations retain each actual checked name", async () => {
  const { checkQualifiedTypeHolding } = await import("./fixtures/qualified-type-holding.mjs");
  await checkQualifiedTypeHolding();
});

test("each holding wrapper admits its actual operand before reading it", async () => {
  const { checkReceiverWrapperCuts } = await import("./fixtures/receiver-wrapper-cuts.mjs");
  await checkReceiverWrapperCuts();
});

test("a native scalar field does not need its imported annotation binding as object evidence", async () => {
  const { nativeInt32Input } = await import("./fixtures/native-int32-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { readType } = await import("../../packages/host/dist/ir-types/index.js");
  const input = await nativeInt32Input(await loadFrontFixture(),
    "export function read(input: { value: Native }): Native { return input.value; }", true);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { checked, modules, types } = captured.value;
  const callable = modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes
    .find(row => row.kind === "FunctionDeclaration");
  const body = checked.bodies.get(callable.tsonic.body);
  const access = body.root.statements.nodes[0].expression;
  const property = callable.parameters.nodes[0].type.members.nodes[0];
  assert.equal(property.type.typeName.tsonic.resolution.kind, "binding");
  assert.deepEqual(readType(types, property.tsonic.declaredType.value), { kind: "primitive", primitive: "int32" });
  const proof = product.checkedSourceObjectFieldsOf(body, {
    bodyOf: id => checked.bodies.get(id) ?? null,
    nodeOf: checked.nodeOf,
    itemOf: definition => checked.nodeOf(checked.declarationSourceOf(definition)),
    bindingOf: () => assert.fail("a scalar cannot demand an imported object representation"),
    typeOf: id => readType(types, id),
    admit: () => true,
  }).field(access);
  assert.equal(proof?.field, property.tsonic.declaration.definition);
  assert.equal(proof.requiredReference, null);
  assert.equal(proof.presence, null);
});

test("a placed field write authenticates the receiver's actual outer storage", async () => {
  const { checkCapturedFieldRefinement } = await import("./fixtures/native-refinement-proofs.mjs");
  await checkCapturedFieldRefinement();
});

test("a saved nullable field read qualifies the actual bound local and preserves original proof cuts", async () => {
  const { checkSavedReferenceQualification } = await import("./fixtures/saved-reference-presence.mjs");
  await checkSavedReferenceQualification();
});

test("a grouped nullable alias requires its actual declaration before opening the annotation", async () => {
  const { checkNullableReferenceAliasQualification } = await import("./fixtures/nullable-reference-alias.mjs");
  await checkNullableReferenceAliasQualification();
});

test("a static text binding selector retains its original qualified field", async () => {
  const { checkNamedBindingSelectors } = await import("./fixtures/named-binding-selector.mjs");
  await checkNamedBindingSelectors();
});

test("a field binding authenticates its selected field in an actual placed array execution", async () => {
  const { checkPlacedArrayReturn } = await import("./fixtures/native-array-initialization.mjs");
  await checkPlacedArrayReturn();
});

test("inferred reference storage closes only its actual local cell inputs", async () => {
  const { readSignature } = await import("../../packages/host/dist/ir-types/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    type Box = { flag: boolean };
    declare function keep(...values: Box[]): void;
    function other(value: Box): Box { return value; }
    export function local(left: Box, right: Box): boolean {
      let held = (left);
      (held) = (right);
      keep(left, (held));
      held.flag = true;
      return held.flag;
    }
    export function spread(left: Box, values: Box[]): boolean {
      let held = left;
      keep(...values, held);
      return held.flag;
    }
    export function produced(left: Box, right: Box): boolean {
      let held = left;
      held = other(right);
      keep(held);
      return held.flag;
    }
    export function captured(left: Box, right: Box, input: { value?: boolean }): boolean {
      let held = left;
      const { value = (held = right, held.flag) } = input;
      return value;
    }
    export function unresolved(left: Box): boolean {
      let held = left;
      missing(held);
      keep(held);
      return held.flag;
    }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { modules, types: interner } = captured.value;
  const checked = modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const bodies = checked.tree.statements.nodes.slice(3);
  const declarations = bodies.map(body => body.body.statements.nodes[0].declarationList.declarations.nodes[0]);
  const replaced = bodies[0].body.statements.nodes[1].expression.right;
  assert.equal(replaced.kind, "ParenthesizedExpression");
  const expected = [[declarations[0].initializer.expression.id, replaced.expression.id], null, null, null, null];
  const unresolved = bodies[4].body.statements.nodes[1].expression.tsonic.application;
  assert.equal(unresolved.kind, "unavailable");
  assert.equal(unresolved.reason, "checker-error");
  assert.deepEqual(unresolved.causes.map(({ diagnostic }) => {
    assert.equal(diagnostic.kind, "checker");
    const { module, index } = diagnostic.diagnostic;
    return [module, checked.checkerDiagnostics[index].code.rendered];
  }), [[checked.module, "TS2304"]]);
  assert.deepEqual(declarations.map(node => node.tsonic.inferredTypeBound.value.sources), expected);
  const candidates = declarations.map(node => ({ local: node.tsonic.declaration.local,
    type: node.tsonic.inferredTypeBound.value.type, initializer: node.initializer }));
  assert.equal(checked.bodies.some(body => body.captures.some(local => local.body === candidates[3].local.body
    && local.local === candidates[3].local.local)), true);
  const nodes = product.indexSyntaxTree(checked.tree);
  const cuts = [];
  const run = (maximum, saveCut = () => {}) => {
    let work = 0;
    let stopped = false;
    function* input() {
      for (const node of nodes) {
        assert.equal(stopped, false, "the next authored node is unread after refusal");
        yield node;
      }
    }
    return product.collectInferredStorageSources(candidates, input(), nodes.length, checked.bodies, id => {
      assert.equal(stopped, false, "the selected signature is unread after refusal");
      return readSignature(interner, id);
    }, units => {
      assert.equal(stopped, false);
      if (units > maximum - work) { stopped = true; return false; }
      work += units;
      saveCut(work);
      return true;
    });
  };
  assert.deepEqual(run(100000, cut => cuts.push(cut)), expected);
  assert.deepEqual(run(cuts.at(-1)), expected);
  for (const cut of cuts) assert.equal(run(cut - 1), null, `inferred storage work ${cut - 1}`);

  const writeOf = module => module.tree.statements.nodes[3].body.statements.nodes[3].expression.left;
  const written = writeOf(checked);
  const actualPlace = written.tsonic.place;
  assert.equal(actualPlace.kind, "available");
  assert.deepEqual(actualPlace.value.base, { kind: "receiver", node: written.expression.id });

});

test("an authored excluded expression stays checked in the actual source chapter", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const input = analysisInput(await loadFrontFixture(), "sdk-minimal",
    'export function checkedOnly(): boolean { import("./main.js"); return true; }');
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const expression = module => module.tree.statements.nodes[0].body.statements.nodes[0].expression;
  const original = expression(checked);
  assert.equal(original.kind, "ExcludedExpression");
  assert.equal(original.form, "DynamicImport");

});

test("checked layout retains the authored selector and every geometry operand", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { layoutInput } = await import("./fixtures/front/layout-input.mjs");
  const { create } = layoutInput(await loadFrontFixture());
  const input = create(`interface Header { payload: boolean }
    const word = make<boolean>({ stride: 8, fields: [], bytesize: 8, bytealignment: 8, datalayout: Abi });
    export const fieldInfo = field<Header, boolean>({ bytealignment: 8,
      select: (record: Header) => record.payload, fieldlayout: word, byteoffset: 8 });
    const row = makeArray<boolean, 2>({ length: 2, datalayout: Abi, elementlayout: word,
      bytesize: 16, bytealignment: 8, stride: 16 });
    export const width = measure(row);`);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const readInitializer = (module, name) => module.tree.statements.nodes
    .find(statement => statement.kind === "VariableStatement" && statement.declarationList.declarations.nodes[0].name.text === name)
    .declarationList.declarations.nodes[0].initializer;
  const roles = [["word", "value", ["stride", "bytesize", "bytealignment"]],
    ["fieldInfo", "field", ["bytealignment", "byteoffset"]],
    ["row", "array", ["length", "bytesize", "bytealignment", "stride"]]];
  for (const [name, kind, expectedNames] of roles) {
    const original = readInitializer(checked, name);
    const layout = product.checkedLayoutConstructionOf(original);
    assert.equal(layout?.kind, kind, name);
    const properties = new Map(original.arguments.nodes[0].properties.nodes.map(property => [property.name.text, property.initializer]));
    const references = product.checkedLayoutGeometryOperands(layout);
    assert.equal(references.length, expectedNames.length, name);
    for (const [index, property] of expectedNames.entries())
      assert.equal(captured.value.checked.nodeOf(references[index]) === properties.get(property), true, property);
    if (layout.kind === "field") {
      const selector = properties.get("select");
      assert.equal(selector.tsonic.role, "layout-selector");
      assert.equal(captured.value.checked.nodeOf(layout.selector) === selector, true);
    }
  }
  const query = readInitializer(checked, "width");
  const observation = query.tsonic.observation.value;
  assert.equal(observation.operation, "size");
  assert.equal(observation.operand.node, query.arguments.nodes[0].id);
});

test("layout descriptors retain actual authored operands and admit each field before reading it", async () => {
  const fixture = await loadFrontFixture();
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const source = async (initializer) => {
    const tree = await fixture.captureSyntaxOf(`const datalayout = true; export const descriptor = ${initializer};`, module);
    return tree.statements.nodes[1].declarationList.declarations.nodes[0].initializer;
  };
  const descriptor = await source('{ fields: [true, false], "stride": 16, datalayout, bytealignment: 8, bytesize: 12 }');
  const rows = descriptor.properties.nodes;
  const [fields, stride, abi, alignment, size] = rows;
  const fieldOperands = [];
  const result = product.readLayoutDescriptor(descriptor, "value", () => null, operand => { fieldOperands.push(operand); return null; });
  assert.equal(result.kind, "complete");
  assert.equal(result.value.descriptor === descriptor, true);
  assert.equal(result.value.fields === fields.initializer && result.value.stride === stride.initializer, true);
  assert.equal(result.value.datalayout === abi.name && result.value.bytealignment === alignment.initializer
    && result.value.bytesize === size.initializer, true);
  assert.deepEqual(result.value.fields.elements.nodes.map(node => node.kind), ["TrueKeyword", "FalseKeyword"]);
  assert.equal(fieldOperands.every((operand, index) => operand === fields.initializer.elements.nodes[index]), true);
  let reached = 0;
  Object.defineProperty(rows, "0", { configurable: true, get() { reached += 1; return fields; } });
  const original = { reason: "layout admission" };
  for (const allowance of [0, 1, 2]) {
    let paid = 0;
    const stopped = product.readLayoutDescriptor(descriptor, "value", work => {
      if (paid + work > allowance) return original;
      paid += work;
      return null;
    }, () => assert.fail("a stopped descriptor cannot yield a field"));
    assert.equal(stopped.kind === "resource-stop" && stopped.stop === original, true);
    assert.equal(reached, 0);
  }
  const invalid = await source('{ fields: [], unexpected: 1, bytesize: 2 }');
  assert.deepEqual(product.readLayoutDescriptor(invalid, "value", () => null, () => null), { kind: "invalid", fault: {
    kind: "unknown-property", name: "unexpected", at: invalid.properties.nodes[1].name.id,
  } });
});

test("field selector syntax qualifies one formal and never opens the next raw occurrence before admission", async () => {
  const fixture = await loadFrontFixture();
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const source = async expression => {
    const tree = await fixture.captureSyntaxOf(`export const selection = ${expression};`, module);
    return tree.statements.nodes[0].declarationList.declarations.nodes[0].initializer;
  };
  const arrow = await source("(record: Header) => record.payload");
  const [formal] = arrow.parameters.nodes;
  const access = arrow.body;
  const receiver = access.expression;
  const trace = [];
  Object.defineProperty(arrow.parameters.nodes, 0, { configurable: true, get() { trace.push("formal"); return formal; } });
  Object.defineProperty(arrow, "body", { configurable: true, get() { trace.push("access"); return access; } });
  Object.defineProperty(access, "expression", { configurable: true, get() { trace.push("receiver"); return receiver; } });
  const stop = { selector: "admission" };
  for (const [maximum, records, expected] of [[0, 1, []], [11, 1, []], [12, 1, ["formal"]],
    [13, 1, ["formal", "access"]], [15, 1, ["formal", "access"]], [16, 0, ["formal", "access"]],
    [16, 1, ["formal", "access", "receiver"]]]) {
    trace.length = 0;
    let work = 0;
    let created = 0;
    const actual = product.readLayoutSelector(arrow, (cost, count) => {
      work += cost;
      created += count;
      return work <= maximum && created <= records ? null : stop;
    });
    assert.deepEqual(trace, expected);
    if (maximum === 16 && records === 1) {
      assert.equal(actual.kind, "complete");
      assert.equal(actual.value.arrow === arrow && actual.value.formal === formal && actual.value.access === access
        && actual.value.receiver === receiver, true);
    } else assert.equal(actual.kind === "resource-stop" && actual.stop === stop, true);
  }
  const nested = await source("(record: Header) => record.owner.payload");
  assert.deepEqual(product.readLayoutSelector(nested, () => null),
    { kind: "invalid", fault: { kind: "invalid-selector", at: nested.body.expression.id } });
});

after(async () => {
  try {
    const capture = await post("Profiler.takePreciseCoverage");
    const urls = new Set(runtimeFiles.map(path => pathToFileURL(path).href));
    const result = capture.result.filter(script => urls.has(script.url));
    const sources = [];
    for (const script of result) {
      const response = await post("Debugger.getScriptSource", { scriptId: script.scriptId });
      sources.push({ scriptId: script.scriptId, url: script.url, text: response.scriptSource });
    }
    await post("Profiler.stopPreciseCoverage");
    writeFileSync(resolve(evidenceDirectory, "raw-v8.json"), `${JSON.stringify({ result, sources })}\n`);
    const report = checkCoverage({ canonical: realpathSync, readText: path => readFileSync(path, "utf8"),
      parse: parseSources, project: (url, text) => url.startsWith("file:") ? { path: fileURLToPath(url), text } : null,
    }, runtimeFiles, [{ result, sources }]);
    writeFileSync(resolve(evidenceDirectory, "coverage.json"), `${JSON.stringify(report, null, 2)}\n`);
    writeFileSync(resolve(evidenceDirectory, "source-inputs.json"), `${JSON.stringify([...ownedSources.map(path => resolve(repository, path)), ...runtimeFiles]
      .map(path => ({ path, sha256: createHash("sha256").update(readFileSync(path)).digest("hex") })), null, 2)}\n`);
    assert.equal(result.length, runtimeNames.length, "each actual emitted product file has nonempty source-identified raw coverage");
    assert.deepStrictEqual(report.findings, []);
    assert.equal(report.status, "passed");
    for (const file of report.files) assert.deepStrictEqual([file.status, file.lines, file.branches, file.functions],
      ["covered", 100, 100, 100], file.path);
  } finally {
    inspector.disconnect();
  }
});

function header(id, parent = null, start = 0, length = 100) {
  return { id, parent, origin: { module: moduleIdentity, start, length, derived: [] },
    flags: [], loc: { pos: start, end: start + length }, tsonic: null };
}

function syntax(kind, id, properties = {}, parent = null) {
  return { ...header(id, parent), kind, ...properties };
}

function nodeList(nodes) {
  return { loc: { pos: 0, end: 100 }, nodes };
}





function assertNodes(actual, expected, label) {
  assert.equal(actual.length, expected.length, `${label}: complete child count`);
  assert.equal(actual.every((node, ordinal) => node === expected[ordinal]), true, `${label}: exact existing node identities/order`);
}

const functionAdapter = input => {
  const value = JSON.parse(input.text);
  const root = (value.root);
  return { kind: "accepted", value: {
    walk: walkSyntaxTree(root, []).map(node => node.id),
    stop: walkSyntaxTree(root, value.stopBefore).map(node => node.id),
  }, diagnostics: [] };
};

test("HIR authored function case executes the real generic walk and complete ordered outcome", async () => {
  const deps = { modules: ["ir-hir"], adapters: { function: functionAdapter }, evidenceDirectory: resolve(repository, ".temp/host-case-evidence"),
    readText: path => readFileSync(resolve(repository, path), "utf8"),
    canonical: path => relative(repository, realpathSync(resolve(repository, path))).split("\\").join("/"),
    list: path => readdirSync(resolve(repository, path)),
    decode: text => JSON.parse(text),
  };
  const path = "test/host-cases/ir-hir/function/preorder-and-boundary.case.json";
  const result = await runCase(deps, path);
  assert.deepStrictEqual(result, { status: "passed", path, outcome: {
    kind: "accepted", value: { walk: [0, 1, 2, 3], stop: [0, 3] }, diagnostics: [],
  } });
});

test("HIR index retains the one complete module tree and walks stop before exact nested roots", () => {
  const child = syntax("EmptyStatement", 2, {}, 1);
  const nested = syntax("Block", 1, { statements: nodeList([child]), multiLine: false }, 0);
  const sibling = syntax("EmptyStatement", 3, {}, 0);
  const end = syntax("EndOfFile", 4, {}, 0);
  const root = (syntax("SourceFile", 0, {
    statements: nodeList([nested, sibling]), endOfFileToken: end,
    languageVariant: "Standard", scriptKind: "TS", commentDirectives: [], pragmas: [], checkJsDirective: null,
  }));
  assertNodes(indexSyntaxTree(root), [root, nested, child, sibling, end], "dense module preorder");
  assertNodes(walkSyntaxTree(root, [nested.id]), [root, sibling, end], "nested body root is not visited");
  assertNodes(walkSyntaxTree(root, [root.id]), [], "stopping at the supplied root is empty");
  assertNodes(walkSyntaxTree(root, [nested.id, nested.id]), [root, sibling, end], "duplicate stop identity does not widen the walk");
  assert.equal(root.origin.module, moduleIdentity);
  assert.equal(child.parent, nested.id);
  assert.equal(root.statements.nodes[0] === nested, true);
});

test("HIR iterative traversal visits each supplied object once without copying shared child objects", () => {
  const child = syntax("EmptyStatement", 1, {}, 0);
  const root = (syntax("SyntaxList", 0, { children: [child, child] }));
  assertNodes(walkSyntaxTree(root, []), [root, child], "shared child is not cloned or revisited");
  const cyclic = syntax("SyntaxList", 0, { children: [] });
  cyclic.children.push(cyclic);

  assert.throws(() => walkSyntaxTree(cyclic, []), { name: "TypeError", message: "Syntax child cycle at $.root.children[0]" });
});

test("HIR index rejects a genuine SourceFile child cycle at its exact Block backedge", () => {
  const block = syntax("Block", 1, { statements: nodeList([]), multiLine: false }, 0);
  block.statements.nodes.push(block);
  const root = (syntax("SourceFile", 0, {
    statements: nodeList([block]), endOfFileToken: syntax("EndOfFile", 2, {}, 0),
    languageVariant: "Standard", scriptKind: "TS", commentDirectives: [], pragmas: [], checkJsDirective: null,
  }));
  assert.throws(() => indexSyntaxTree(root), { name: "TypeError",
    message: "Syntax child cycle at $.root.statements.nodes[0].statements.nodes[0]" });
});

test("HIR pure walkers handle a genuine 100000-level declared syntax chain iteratively", () => {
  const depth = 100_000;
  let expression = syntax("Identifier", depth, { text: "value" }, depth - 1);
  const leaf = expression;
  for (let ordinal = depth - 1; ordinal >= 0; ordinal -= 1) {
    expression = syntax("ParenthesizedExpression", ordinal, { expression }, ordinal === 0 ? null : ordinal - 1);
  }

  const actual = walkSyntaxTree(expression, []);
  assert.equal(actual.length, depth + 1);
  assert.equal(actual.every((node, ordinal) => node.id === ordinal), true, "complete dense deep preorder");
  assert.equal(actual[0] === expression && actual[depth] === leaf, true, "original root and deepest leaf survive");
  assert.equal(product.unparenthesizedExpression(expression) === leaf, true);
  assert.equal(product.unparenthesizedExpression(leaf) === leaf, true);
  const assertion = syntax("AsExpression", 0, { expression });
  assert.equal(product.unparenthesizedExpression(assertion) === assertion, true);
});

const constructorInputs = (count, nullOptionals, reversed) => syntaxConstructorInputs(syntax, nodeList, count, nullOptionals, reversed);

test("HIR contextual tuple assertion borrows only the authored literal, context and admitted source edges", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { accountFailure, chargeWork, createAccount, remainingWork } = await import("../../packages/host/dist/dataflow/index.js");
  const { readType } = await import("../../packages/host/dist/ir-types/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    export function selected(flag: boolean): readonly [boolean, true] { return <const>(([flag, true])); }
    export function direct(flag: boolean): readonly [boolean, true] { return [flag, true] as readonly [boolean, true]; }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [selected, direct] = module.tree.statements.nodes.map(node => node.body.statements.nodes[0].expression);
  const expected = selected.tsonic.views.contextual.value;
  const outer = selected.expression;
  const inner = outer.expression;
  const literal = inner.expression;
  const output = { kind: "complete", value: { product: expected, literal: literal.id } };
  const isTuple = type => readType(captured.value.types, type).kind === "tuple";
  const read = node => product.checkedContextualTupleAssertionOf(node, isTuple, () => null);
  assert.equal(selected.kind, "TypeAssertionExpression");
  assert.equal(outer.kind, "ParenthesizedExpression");
  assert.equal(inner.kind, "ParenthesizedExpression");
  assert.equal(literal.kind, "ArrayLiteralExpression");
  assert.deepEqual(read(selected), output);
  assert.deepEqual(read(direct), { kind: "complete", value: null });
  assert.deepEqual(read({ ...selected, expression: { ...selected.expression, parent: literal.id } }), { kind: "complete", value: null });
  const reads = [];
  const retainedInner = { ...inner, get expression() { reads.push("inner operand"); return literal; } };
  const retainedOuter = { ...outer, get expression() { reads.push("outer operand"); return retainedInner; } };
  const retainedAssertion = { ...selected, get expression() { reads.push("assertion operand"); return retainedOuter; } };
  const events = ["assertion operand", "outer operand", "inner operand", "original tuple", "contextual tuple"];
  const finalWork = 6;
  for (let maximumWork = 0; maximumWork <= finalWork; maximumWork += 1) {
    reads.length = 0;
    const account = createAccount({ maximumWork, maximumResultEntries: 0 });
    const inspect = () => product.checkedContextualTupleAssertionOf(retainedAssertion, type => {
      reads.push(type === expected ? "contextual tuple" : "original tuple");
      return isTuple(type);
    }, () => chargeWork(account, 1));
    const result = inspect();
    if (maximumWork === finalWork) {
      assert.deepEqual(result, output);
      assert.equal(remainingWork(account), 0);
    } else {
      assert.equal(result.kind === "resource-stop" && result.stop === accountFailure(account)
        && result.stop.dimension === "work" && result.stop.maximum === maximumWork, true, `work ${maximumWork}`);
      const retry = inspect();
      assert.equal(retry.kind === "resource-stop" && retry.stop === result.stop, true, `sticky work ${maximumWork}`);
    }
    assert.deepEqual(reads, events.slice(0, Math.max(0, maximumWork - 1)), `work ${maximumWork}`);
  }
});

test("HIR assignment literal selection follows only the result of each authored comma and parenthesis", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { chargeWork, createAccount, accountFailure } = await import("../../packages/host/dist/dataflow/index.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal",
    "export function sum(value:number):number { value += (2, (3, 4)); return value; }");
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const outer = module.tree.statements.nodes[0].body.statements.nodes[0].expression.right;
  const comma = outer.expression;
  const inner = comma.right;
  const result = inner.expression.right;
  assert.equal(result.text, "4");
  const reads = [];
  const deepest = { ...inner.expression, get left() { assert.fail("discarded expression"); },
    get right() { reads.push("last value"); return result; } };
  const grouped = { ...inner, get expression() { reads.push("inner group"); return deepest; } };
  const first = { ...comma, get left() { assert.fail("discarded expression"); }, get right() { reads.push("first value"); return grouped; } };
  const observed = { ...outer, get expression() { reads.push("outer group"); return first; } };
  const expected = ["outer group", "first value", "inner group", "last value"];
  for (let maximumWork = 0; maximumWork <= 5; maximumWork++) {
    reads.length = 0;
    const account = createAccount({ maximumWork, maximumResultEntries: 0 });
    const select = () => product.checkedResultLiteralOf(observed, "value-result", () => chargeWork(account, 1));
    const answer = select();
    if (maximumWork === 5) assert.equal(answer.kind === "complete" && answer.value === result, true);
    else {
      assert.equal(answer.kind === "resource-stop" && answer.stop === accountFailure(account), true);
      assert.equal(select().stop === answer.stop, true);
    }
    assert.deepEqual(reads, expected.slice(0, maximumWork));
  }
  const selected = expression => product.checkedResultLiteralOf(expression, "value-result", () => null).value;
  assert.equal(selected({ ...comma, right: result }), null);
  assert.equal(selected({ ...comma, operatorToken: { ...comma.operatorToken, kind: "PlusToken" } }), null);
  assert.equal(product.checkedResultLiteralOf(comma, "coalescing-fallback", () => null).value, null);
});

test("HIR assertion literal selection keeps the authored bigint sign and sequence result", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { accountFailure, chargeWork, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = analysisInput(fixture, "sdk-minimal",
    "function before():void {} export function run():bigint { return (before(), (-2n)) as bigint; }");
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const outer = module.tree.statements.nodes[1].body.statements.nodes[0].expression.expression;
  const sequence = outer.expression;
  const inner = sequence.right;
  const sign = inner.expression;
  const token = sign.operand;
  assert.equal(token.text, "2n");
  const reads = [];
  const observedSign = { ...sign, get operand() { reads.push("token"); return token; } };
  const observedInner = { ...inner, get expression() { reads.push("sign"); return observedSign; } };
  const observedSequence = { ...sequence, get left() { assert.fail("only the value position is read"); },
    get right() { reads.push("result"); return observedInner; } };
  const observed = { ...outer, get expression() { reads.push("sequence"); return observedSequence; } };
  for (let maximumWork = 0; maximumWork <= 5; maximumWork++) {
    reads.length = 0;
    const account = createAccount({ maximumWork, maximumResultEntries: 0 });
    const select = () => product.checkedResultLiteralOf(observed, "assertion-value", () => chargeWork(account, 1));
    const result = select();
    if (maximumWork === 5) assert.equal(result.kind === "complete" && result.site === observedSign && result.value === token, true);
    else {
      assert.equal(result.kind === "resource-stop" && result.stop === accountFailure(account), true);
      assert.equal(select().stop === result.stop, true);
    }
    assert.deepEqual(reads, ["sequence", "result", "sign", "token"].slice(0, maximumWork));
  }
  assert.equal(product.checkedResultLiteralOf(outer, "value-result", () => null).value, null);
  assert.equal(product.checkedResultLiteralOf({ ...sequence, right: token }, "assertion-value", () => null).value, null);
});

test("HIR coalescing fallback borrows only its actual transparent edges and one authored sign", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { accountFailure, chargeWork, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    export function signed(value: number | null): number { return value ?? -(1); }
    export function nested(value: number | null): number { return value ?? -(-1); }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const current = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [signed, nested] = current.tree.statements.nodes.map(node => node.body.statements.nodes[0].expression.right);
  const parenthesized = signed.operand;
  const literal = parenthesized.expression;
  const crossed = { ...signed, operand: nested.operand };
  assert.equal(product.checkedResultLiteralOf(crossed, "coalescing-fallback", () => null).value, null);
  assert.equal(product.checkedResultLiteralOf(nested, "coalescing-fallback", () => null).value, null);
  const reads = [];
  const observed = { ...signed, get operand() {
    reads.push("sign");
    return { ...parenthesized, get expression() { reads.push("parentheses"); return literal; } };
  } };
  for (let maximumWork = 0; maximumWork <= 3; maximumWork += 1) {
    reads.length = 0;
    const account = createAccount({ maximumWork, maximumResultEntries: 0 });
    const read = () => product.checkedResultLiteralOf(observed, "coalescing-fallback", () => chargeWork(account, 1));
    const answer = read();
    if (maximumWork === 3) assert.equal(answer.kind === "complete" && answer.value === literal && answer.site === observed, true);
    else {
      assert.equal(answer.kind === "resource-stop" && answer.stop === accountFailure(account), true);
      const retried = read();
      assert.equal(retried.kind === "resource-stop" && retried.stop === answer.stop, true);
    }
    assert.deepEqual(reads, ["sign", "parentheses"].slice(0, maximumWork));
  }
});

test("HIR tuple product proof follows admitted binding ordinals, not arbitrary initializer descendants", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { accountFailure, chargeResultEntries, chargeWork, createAccount, remainingWork } = await import("../../packages/host/dist/dataflow/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    export function hole(flag: boolean): null { const [, [absent, other]] = <const>([flag, <const>[null, flag]]); return absent; }
    export function typed(flag: boolean): null { const [[absent, other]]: readonly [readonly [null, boolean]] = [[null, flag]]; return absent; }
    export function asserted(flag: boolean): null { const [[absent, other]] = [[null, flag]] as readonly [readonly [null, boolean]]; return absent; }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const source = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [hole, typed, asserted] = source.tree.statements.nodes.map(node => node.body.statements.nodes[0].declarationList.declarations.nodes[0]);
  const assertion = hole.initializer;
  const grouping = assertion.expression;
  const outer = grouping.expression;
  const nested = outer.elements.nodes[1];
  const inner = nested.expression;
  assert.equal(assertion.kind, "TypeAssertionExpression");
  assert.equal(grouping.kind, "ParenthesizedExpression");
  assert.equal(nested.kind, "TypeAssertionExpression");
  assert.equal(inner.kind, "ArrayLiteralExpression");
  const values = [outer.elements.nodes[0], outer.elements.nodes[1]];
  const reads = [];
  const nestedValues = [...inner.elements.nodes];
  Object.defineProperties(nestedValues, {
    0: { get() { reads.push("first inner element"); return inner.elements.nodes[0]; } },
    1: { get() { reads.push("second inner element"); return inner.elements.nodes[1]; } },
  });
  const retainedInner = { ...inner, elements: { ...inner.elements, nodes: nestedValues } };
  const retainedNested = { ...nested, get expression() { reads.push("nested assertion operand"); return retainedInner; } };
  Object.defineProperties(values, {
    0: { get() { assert.fail("a hole must not pull an operand for a nested pattern"); } },
    1: { get() { reads.push("nested operand"); return retainedNested; } },
  });
  const retainedOuter = { ...outer, elements: { ...outer.elements, nodes: values } };
  const retainedGrouping = { ...grouping, get expression() { reads.push("grouping operand"); return retainedOuter; } };
  const retainedAssertion = { ...assertion, get expression() { reads.push("assertion operand"); return retainedGrouping; } };
  const owned = { ...hole, get initializer() { reads.push("initializer"); return retainedAssertion; } };
  const invoke = (node, admit) => {
    const visited = [];
    const stop = product.visitCheckedInferredTupleProducts(node, admit, literal => { visited.push(literal.id); return null; });
    return { stop, visited };
  };
  let work = 0;
  let entries = 0;
  assert.deepEqual(invoke(owned, (units, records) => { work += units; entries += records; return null; }),
    { stop: null, visited: [outer.id, inner.id] });
  assert.deepEqual([work, entries], [17, 2]);
  const getterSteps = [[1, "initializer"], [3, "assertion operand"], [4, "grouping operand"], [8, "nested operand"],
    [10, "nested assertion operand"], [13, "first inner element"], [16, "second inner element"]];
  assert.deepEqual(reads, getterSteps.map(([, event]) => event));
  for (const [limits, lastStep, dimension] of [
    ...Array.from({ length: work }, (_, cap) => [{ maximumWork: cap, maximumResultEntries: entries }, cap, "work"]),
    [{ maximumWork: work, maximumResultEntries: 0 }, 4, "result-entries"],
    [{ maximumWork: work, maximumResultEntries: 1 }, 10, "result-entries"],
    [{ maximumWork: work, maximumResultEntries: entries }, work, null],
  ]) {
    reads.length = 0;
    const account = createAccount(limits);
    const admit = (units, records) => chargeWork(account, units) ?? chargeResultEntries(account, records);
    const result = invoke(owned, admit);
    const label = JSON.stringify(limits);
    if (dimension === null) {
      assert.equal(result.stop, null, label);
      assert.equal(remainingWork(account), 0);
    } else {
      assert.equal(result.stop === accountFailure(account) && result.stop?.dimension === dimension, true, label);
      const retry = invoke(owned, admit);
      assert.equal(retry.stop === result.stop, true, label);
      assert.deepEqual(retry.visited, [], label);
    }
    assert.deepEqual(result.visited, [[4, outer.id], [10, inner.id]].filter(([step]) => step <= lastStep).map(([, id]) => id), label);
    assert.deepEqual(reads, getterSteps.filter(([step]) => step <= lastStep).map(([, event]) => event), label);
  }
  reads.length = 0;
  const absent = createAccount({ maximumWork: 1, maximumResultEntries: 0 });
  assert.deepEqual(invoke({ ...hole, get initializer() { reads.push("initializer"); return null; } },
    (units, records) => chargeWork(absent, units) ?? chargeResultEntries(absent, records)), { stop: null, visited: [] });
  assert.deepEqual(reads, ["initializer"]);
  assert.equal(remainingWork(absent), 0);
  assert.deepEqual(invoke({ ...typed, get initializer() { assert.fail("an annotated binding does not select the inferred product"); } }, () => null),
    { stop: null, visited: [] });
  assert.deepEqual(invoke({ ...asserted, initializer: { ...asserted.initializer,
    get expression() { assert.fail("a written assertion owns its operand context"); },
  } }, () => null), { stop: null, visited: [] });
});


test("HIR closed syntax constructors preserve authored direct children across null, empty, one and ordered several", () => {
  for (const [count, nullOptionals, reversed] of [[0, true, false], [0, false, false], [1, false, false], [3, false, false], [3, false, true]]) {
    for (const row of constructorInputs(count, nullOptionals, reversed)) {
      assertNodes(childrenOfSyntax(row.node), row.expected, `${row.node.kind}/${count}/${nullOptionals}/${reversed}`);
      assertNodes([...product.iterateChildrenOfSyntax(row.node)], row.expected,
        `lazy ${row.node.kind}/${count}/${nullOptionals}/${reversed}`);
    }
  }
});


test("HIR lazy child pulls never expand or read beyond an admitted NodeList prefix", () => {
  const child = syntax("Identifier", 1, { text: "actual" }, 0);
  let reads = 0;
  const nodes = new Proxy([], { get: (target, key, receiver) => {
    if (key === "length") return 10_000_000;
    if (typeof key === "string" && /^(0|[1-9][0-9]*)$/u.test(key)) {
      reads += 1;
      assert.equal(key, "0", "a refused next pull must never read a later actual child");
      return child;
    }
    return Reflect.get(target, key, receiver);
  } });
  const root = syntax("Block", 0, { statements: nodeList(nodes), multiLine: false });
  const cursor = product.iterateChildrenOfSyntax(root);
  assert.equal(reads, 0, "constructing the cursor does not read or copy the list");
  const first = cursor.next();
  assert.equal(first.done, false);
  assert.equal(first.value === child, true);
  assert.equal(reads, 1);
  cursor.return();
  assert.equal(cursor.next().done, true);
  assert.equal(reads, 1, "stopping before the next charged pull leaves the remainder unread");
  const untouched = product.iterateChildrenOfSyntax(root);
  untouched.return();
  assert.equal(reads, 1, "refusal before the first pull reads no child");
  assert.deepEqual([...product.iterateChildrenOfSyntax(syntax("Identifier", 0, { text: "leaf" }))], []);
});

const available = value => ({ kind: "available", value });
const unavailable = (reason = "not-provided") => ({ kind: "unavailable", reason, causes: [] });

const emptyBindings = () => ({ classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] });
const emptyScope = () => ({ classParameters: [], methodParameters: [], capturedParameters: [], selfOwners: [] });
const absentCore = () => ({ provider: available(null), markers: available({ struct: null, field: null, defaultValue: null, jsString: false, application: available(null) }),
  pointerType: available(null), pointerOperation: available(null), fieldBinding: available(null), recordBinding: available(null),
  attribute: available(null), safety: available(null), argumentPassing: available(null), flowState: available(null) });
const emptyViews = () => ({ read: unavailable(), declared: available(null), contextual: available(null) });
const emptyValue = () => ({ views: emptyViews(), place: available(null), memory: available(null), observation: available(null) });
const expressionMetadata = () => ({ ...emptyValue(), core: absentCore() });
const nameMetadata = () => ({ core: absentCore(), role: "value", value: emptyValue(), resolution: unavailable() });
function nameExpression(text = "value") {
  return syntax("Identifier", 0, { text, tsonic: nameMetadata() });
}
const typeMetadata = () => ({ core: absentCore(), type: unavailable(), referencedDefinitions: [] });
const bodySource = (node, body = bodyIdentity) => ({ kind: "body", value: { body, node } });
const nodeSite = (node, body = bodyIdentity) => ({ kind: "node", node: bodySource(node, body) });
const violation = (rule, site, value) => ({ rule, site, detail: [{ kind: "text", value }] });

function constructorMetadata(node) {
  const declaration = () => ({ ...declarationFacts(), definition: definitionIdentity });
  const variable = () => ({ ...declarationFacts(), declaration: { kind: "definition", definition: definitionIdentity }, declaredType: available(null), inferredTypeBound: null, initializer: null });
  const checkedClass = () => ({ ...declaration(), parameters: [], members: [] });
  switch (node.kind) {
    case "Identifier": case "PrivateIdentifier": case "QualifiedName": return nameMetadata();
    case "ComputedPropertyName": return { core: absentCore(), key: unavailable(), origins: unavailable(), directGlobalSymbol: false };
    case "ImportAttribute": case "PropertyAssignment": case "ShorthandPropertyAssignment":
      return { core: absentCore(), key: unavailable(), origins: unavailable() };
    case "VariableDeclaration": case "Parameter": case "PropertySignature": case "PropertyDeclaration": return variable();
    case "EnumMember": return { ...variable(), valueSource: null };
    case "VariableDeclarationList": return { core: absentCore(), disposal: [] };
    case "ObjectBindingPattern": case "ArrayBindingPattern": case "BindingElement":
      return { core: absentCore(), declaration: null, declaredType: available(null) };
    case "FunctionDeclaration": case "CallSignature": case "ConstructSignature": case "Constructor": case "GetAccessor":
    case "SetAccessor": case "IndexSignature": case "MethodSignature": case "MethodDeclaration":
      return { ...declaration(), parameters: [], signatures: [], body: null };
    case "ClassDeclaration": case "InterfaceDeclaration": return checkedClass();
    case "ClassExpression": return { ...expressionMetadata(), ...checkedClass() };
    case "TypeAliasDeclaration": case "JSTypeAliasDeclaration": return { ...declaration(), parameters: [], type: unavailable() };
    case "EnumDeclaration": return { ...declaration(), nominal: definitionIdentity, members: [] };
    case "ModuleDeclaration": return { ...declaration(), members: [] };
    case "ImportDeclaration": case "JSImportDeclaration": case "NamespaceImport": case "ImportEqualsDeclaration": case "ImportClause": case "ImportSpecifier":
      return { core: absentCore(), target: unavailable(), bindings: [] };
    case "ExportAssignment": return declaration();
    case "NamespaceExport": return { ...declaration(), binding: { kind: "item", value: { owner: definitionIdentity, node: node.id } } };
    case "NamespaceExportDeclaration": case "ExportSpecifier":
      return { core: absentCore(), binding: { kind: "item", value: { owner: definitionIdentity, node: node.id } } };
    case "ExportDeclaration": return { core: absentCore(), target: unavailable() };
    case "ClassStaticBlockDeclaration": return { ...declaration(), body: bodyIdentity };
    case "StringLiteral": case "NoSubstitutionTemplateLiteral":
      return { core: absentCore(), role: "attribute-value", literal: { kind: "string", value: node.text } };
    case "NumericLiteral": return { core: absentCore(), role: "attribute-value",
      literal: { kind: "number", token: node.text, value: { numerator: 1n, denominator: 1n, negativeZero: false } } };
    case "BigIntLiteral": return { core: absentCore(), role: "attribute-value", literal: { kind: "bigint", token: node.text, value: 1n } };
    case "BinaryExpression": return { core: absentCore(), role: "arithmetic", value: emptyValue() };
    case "PrefixUnaryExpression": case "PostfixUnaryExpression": return { core: absentCore(), role: "value", value: emptyValue() };
    case "NullKeyword": case "TrueKeyword": case "FalseKeyword": case "ThisKeyword": case "SuperKeyword": case "ImportKeyword":
      return { core: absentCore(), role: "value", value: emptyValue() };
    case "ExpressionWithTypeArguments": return { core: absentCore(), role: "heritage", type: unavailable(), declarations: unavailable() };
    case "ArrayLiteralExpression": case "ObjectLiteralExpression": return { core: absentCore(), role: "assignment-pattern", views: emptyViews() };
    case "CallExpression": case "NewExpression": case "TaggedTemplateExpression": return { ...expressionMetadata(), application: unavailable() };
    case "PropertyAccessExpression": case "ElementAccessExpression":
      return { core: absentCore(), role: "value", value: emptyValue(), origins: unavailable(), accessor: unavailable(), staticFamilyQualifier: null };
    case "AwaitExpression": case "SpreadElement": case "YieldExpression": return { ...expressionMetadata(), protocol: unavailable() };
    case "TypeOfExpression": return { ...expressionMetadata(), numericBases: [] };
    case "SpreadAssignment": return { keys: [] };
    case "ArrowFunction": case "FunctionExpression": return { ...declaration(), ...expressionMetadata(),
      body: bodyIdentity, capturesReceiver: false, captures: [], parameters: [], signatures: [] };
    case "ForInStatement": case "ForOfStatement": return { core: absentCore(), iteration: unavailable() };
    case "SourceFile": return { ...declaration(), body: bodyIdentity };
    case "TypeParameter": return { ...declaration(), parameter: {
      declaration: definitionIdentity, constraint: null, default: null,
    } };
    case "FunctionType": case "ConstructorType": return { ...typeMetadata(), ...declaration(), signatures: [] };
    case "AnyKeyword": case "BigIntKeyword": case "BooleanKeyword": case "IntrinsicKeyword": case "NeverKeyword":
    case "NumberKeyword": case "ObjectKeyword": case "StringKeyword": case "SymbolKeyword": case "UndefinedKeyword":
    case "UnknownKeyword": case "VoidKeyword": case "UnionType": case "IntersectionType": case "ConditionalType":
    case "TypeOperator": case "InferType": case "ArrayType": case "IndexedAccessType": case "TypeReference":
    case "LiteralType": case "ThisType": case "TypePredicate": case "TypeQuery": case "MappedType": case "TypeLiteral":
    case "TupleType": case "NamedTupleMember": case "OptionalType": case "RestType": case "ParenthesizedType":
    case "TemplateLiteralType": case "TemplateLiteralTypeSpan":
    case "JSDocTypeExpression": case "JSDocNonNullableType": case "JSDocNullableType": case "JSDocAllType":
    case "JSDocVariadicType": case "JSDocOptionalType": case "JSDocSignature": case "JSDocNameReference": case "ImportType": case "JSDocTypeLiteral":
      return typeMetadata();
    case "OmittedExpression": case "RegularExpressionLiteral": case "AsExpression": case "SatisfiesExpression":
    case "ConditionalExpression": case "MetaProperty": case "NonNullExpression": case "TemplateExpression":
    case "ParenthesizedExpression": case "DeleteExpression": case "VoidExpression":
    case "TypeAssertionExpression": case "PartiallyEmittedExpression": case "JsxElement": case "JsxAttributes":
    case "JsxNamespacedName": case "JsxOpeningElement": case "JsxSelfClosingElement": case "JsxFragment":
    case "JsxOpeningFragment": case "JsxClosingFragment": case "JsxExpression": case "JsxText": case "SyntheticReferenceExpression":
      return expressionMetadata();
    default: return null;
  }
}

function checkedConstructorInputs(count, nullOptionals, reversed) {
  return constructorInputs(count, nullOptionals, reversed).map(row => {
    const node = structuredClone(row.node);
    const nodes = [];
    const pending = [node];
    const seen = new Set();
    for (const value of pending) {
      if (value === null || typeof value !== "object" || seen.has(value)) continue;
      seen.add(value);
      if (Object.hasOwn(value, "tsonic") && Object.hasOwn(value, "origin")) nodes.push(value);
      for (const [name, child] of Object.entries(value)) if (name !== "tsonic" && child !== null && typeof child === "object") pending.push(child);
    }
    for (const value of nodes) value.tsonic = constructorMetadata(value);
    return node;
  });
}



function typedFixtureText(value) {
  return JSON.stringify(value, (name, field) => typeof field === "bigint" ? { __positiveBigInt: String(field) } : field)
    .replace(/\{"__positiveBigInt":"(-?\d+)"\}/gu, "$1n");
}

function numberSyntaxFixture(root) {
  const pending = [{ node: root, parent: null }];
  const seen = new Set();
  let ordinal = 0;
  while (pending.length > 0) {
    const frame = pending.pop();
    if (seen.has(frame.node)) continue;
    seen.add(frame.node);
    frame.node.id = ordinal;
    frame.node.parent = frame.parent;
    ordinal += 1;
    const children = fixtureChildren(frame.node);
    for (let index = children.length - 1; index >= 0; index -= 1)
      pending.push({ node: children[index], parent: frame.node.id });
  }
}

function moduleWith(statements = []) {
  const end = syntax("EndOfFile", 1, {}, 0);
  const tree = syntax("SourceFile", 0, { statements: nodeList(statements), endOfFileToken: end,
    languageVariant: "Standard", scriptKind: "TS", commentDirectives: [], pragmas: [], checkJsDirective: null,
    tsonic: { core: absentCore(), parent: null, attributes: [], memory: available(null), definition: definitionIdentity, body: bodyIdentity } });
  numberSyntaxFixture(tree);
  return { module: moduleIdentity, tree, items: [], bodies: [{ body: bodyIdentity, owner: definitionIdentity,
    params: [], locals: [], root: tree, captures: [], scopes: [], reachesEnd: null, suspension: null,
    candidateLists: [], nestedBodies: [] }], exports: [], bindings: [], moduleLinks: [], callableFamilies: [], checkerDiagnostics: [], obligations: [] };
}

test("checked declaration scopes retain lexical, static, explicit receiver and nominal ownership", () => {
  const templates = new Map(checkedConstructorInputs(1, false, false).map(node => [node.kind, node]));
  const node = (kind, fields = {}) => ({ ...structuredClone(templates.get(kind)), ...fields });
  const identity = (...names) => ids.encodeDefId({ module: moduleIdentity, segments: names.map(name => ({ name, ordinal: 0 })) });
  const parameter = (name, definition) => {
    const source = node("TypeParameter");
    return { ...source, name: nameExpression(name), tsonic: { ...source.tsonic, definition,
      parameter: { declaration: definition, constraint: null, default: null } } };
  };
  const declaration = (kind, definition, fields) => {
    const source = node(kind, fields);
    return { ...source, tsonic: { ...source.tsonic, definition } };
  };
  const classOwner = identity("Outer");
  const classParameter = identity("Outer", "Item");
  const interfaceOwner = identity("Interface");
  const interfaceParameter = identity("Interface", "Item");
  const inner = identity("Outer", "method", "Inner");
  const field = declaration("PropertyDeclaration", identity("Outer", "field"), { modifiers: nodeList([syntax("ReadonlyKeyword", 0)]) });
  const staticField = declaration("PropertyDeclaration", identity("Outer", "method", "Inner", "field"), { modifiers: nodeList([syntax("StaticKeyword", 0)]) });
  const innerClass = declaration("ClassDeclaration", inner, { typeParameters: null, members: nodeList([staticField]) });
  const protectedMethod = declaration("MethodDeclaration", identity("Outer", "method"), { modifiers: null, typeParameters: null,
    parameters: nodeList([node("Parameter", { name: nameExpression("value") })]), body: syntax("Block", 0, { statements: nodeList([innerClass]) }) });
  const receiver = declaration("MethodDeclaration", identity("Outer", "receiver"), { modifiers: null, typeParameters: null,
    parameters: nodeList([node("Parameter", { name: nameExpression("this") })]) });
  const solo = declaration("Constructor", identity("Outer", "constructor"), { modifiers: null, typeParameters: null, parameters: nodeList([]) });
  const staticBlock = declaration("ClassStaticBlockDeclaration", identity("Outer", "static"), {});
  const rootClass = declaration("ClassDeclaration", classOwner, { typeParameters: nodeList([parameter("Item", classParameter)]),
    members: nodeList([field, protectedMethod, receiver, solo, staticBlock]) });
  const call = declaration("CallSignature", identity("Interface", "call"), { typeParameters: null, parameters: nodeList([]) });
  const construct = declaration("ConstructSignature", identity("Interface", "construct"), { typeParameters: null, parameters: nodeList([]) });
  const iface = declaration("InterfaceDeclaration", interfaceOwner, { typeParameters: nodeList([parameter("Item", interfaceParameter)]),
    members: nodeList([call, construct]) });
  const freeField = declaration("PropertySignature", identity("Alias", "field"), {});
  const freeMethod = declaration("MethodSignature", identity("Alias", "method"), { typeParameters: null,
    parameters: nodeList([node("Parameter", { name: node("ObjectBindingPattern") })]) });
  const aliasOwner = identity("Alias");
  const aliasParameter = identity("Alias", "Item");
  const alias = declaration("TypeAliasDeclaration", aliasOwner, { typeParameters: nodeList([parameter("Item", aliasParameter)]),
    type: node("TypeLiteral", { members: nodeList([freeField, freeMethod]) }) });
  const closure = declaration("ArrowFunction", identity("closure"), { typeParameters: null });
  const namedFunction = declaration("FunctionDeclaration", identity("named"), { typeParameters: null });
  const functionValue = declaration("FunctionExpression", identity("functionValue"), { typeParameters: null });
  const root = moduleWith();
  root.tree.statements = nodeList([rootClass, iface, alias, namedFunction, syntax("ExpressionStatement", 0, { expression: closure }),
    syntax("ExpressionStatement", 0, { expression: functionValue })]);
  const nodes = indexSyntaxTree(root.tree);
  for (const [index, syntaxNode] of nodes.entries()) syntaxNode.id = index;
  for (const syntaxNode of nodes) for (const child of childrenOfSyntax(syntaxNode)) child.parent = syntaxNode.id;
  for (const entry of [rootClass, innerClass, field, staticField, protectedMethod, receiver, solo, staticBlock, iface, call, construct,
    alias, freeField, freeMethod, closure, namedFunction, functionValue]) root.items.push({ definition: entry.tsonic.definition, node: entry.id });
  const absent = identity("absent");
  const missingNode = identity("missingNode");
  root.items.push({ definition: missingNode, node: nodes.length });
  const crossedClass = identity("crossedClass");
  root.items.push({ definition: crossedClass, node: rootClass.id });
  const scopes = product.deriveDeclarationScopes(root, nodes);
  const scope = entry => scopes.bindingScopeOf(entry.tsonic.definition);
  assert.equal(scopes.module === root, true);
  assert.deepEqual(scope(field), { ...emptyScope(), classParameters: [classParameter], selfOwners: [classOwner] });
  assert.deepEqual(scope(receiver), { ...emptyScope(), classParameters: [classParameter] });
  assert.deepEqual(scope(staticField), { ...emptyScope(), capturedParameters: [classParameter], selfOwners: [classOwner] });
  assert.deepEqual(scope(staticBlock), emptyScope());
  assert.deepEqual(scope(call), { ...emptyScope(), classParameters: [interfaceParameter], selfOwners: [interfaceOwner] });
  assert.deepEqual(scope(construct), scope(call));
  assert.deepEqual(scope(freeField), { ...emptyScope(), classParameters: [aliasParameter] });
  assert.deepEqual(scope(freeMethod), { ...emptyScope(), capturedParameters: [aliasParameter] });
  assert.deepEqual(scope(namedFunction), emptyScope());
  assert.deepEqual(scope(functionValue), emptyScope());
  assert.deepEqual(scopes.nominalOf(interfaceOwner), { kind: "declared", facets: ["instance"] });
  for (const definition of [classOwner, inner])
    assert.deepEqual(scopes.nominalOf(definition), { kind: "declared", facets: ["instance", "value"] });
  for (const definition of [crossedClass, absent, missingNode]) assert.equal(scopes.nominalOf(definition), null);
  for (const definition of [absent, missingNode]) assert.equal(scopes.bindingScopeOf(definition), null);
  assert.throws(() => product.deriveDeclarationScopes(root, nodes.slice(1)), /not the module's own/u);
});

function fixtureChildren(node) {
  switch (node.kind) {
    case "SourceFile": return [...node.statements.nodes, node.endOfFileToken];
    case "Block": case "ModuleBlock": return node.statements.nodes;
    case "ClassDeclaration": case "ClassExpression": case "InterfaceDeclaration":
      return [...(node.modifiers?.nodes ?? []), ...(node.name === null ? [] : [node.name]), ...(node.typeParameters?.nodes ?? []),
        ...(node.heritageClauses?.nodes ?? []), ...node.members.nodes];
    case "TypeAliasDeclaration": case "JSTypeAliasDeclaration": return [...(node.modifiers?.nodes ?? []), node.name, ...(node.typeParameters?.nodes ?? []), node.type];
    case "EnumDeclaration": return [...(node.modifiers?.nodes ?? []), node.name, ...node.members.nodes];
    case "EnumMember": return [...(node.modifiers?.nodes ?? []), node.name,
      ...(node.postfixToken === null ? [] : [node.postfixToken]), ...(node.initializer === null ? [] : [node.initializer])];
    case "ModuleDeclaration": return [...(node.modifiers?.nodes ?? []), ...(node.asteriskToken === null ? [] : [node.asteriskToken]),
      node.name, ...(node.body === null ? [] : [node.body])];
    case "ImportDeclaration": case "JSImportDeclaration": return [...(node.modifiers?.nodes ?? []), ...(node.importClause === null ? [] : [node.importClause]),
      node.moduleSpecifier, ...(node.attributes === null ? [] : [node.attributes])];
    case "ExportDeclaration": return [...(node.modifiers?.nodes ?? []), ...(node.exportClause === null ? [] : [node.exportClause]),
      ...(node.moduleSpecifier === null ? [] : [node.moduleSpecifier]), ...(node.attributes === null ? [] : [node.attributes])];
    case "ExportAssignment": return [...(node.modifiers?.nodes ?? []), ...(node.type === null ? [] : [node.type]), node.expression];
    case "NamedExports": return node.elements.nodes;
    case "NamedImports": return node.elements.nodes;
    case "ImportClause": return [...(node.name === null ? [] : [node.name]), ...(node.namedBindings === null ? [] : [node.namedBindings])];
    case "ImportSpecifier": case "ExportSpecifier": return [...(node.propertyName === null ? [] : [node.propertyName]), node.name];
    case "NamespaceImport": case "NamespaceExport": return [node.name];
    case "TypeParameter": return [...(node.modifiers?.nodes ?? []), node.name, ...(node.constraint === null ? [] : [node.constraint]),
      ...(node.expression === null ? [] : [node.expression]), ...(node.defaultType === null ? [] : [node.defaultType])];
    case "HeritageClause": return node.types.nodes;
    case "PropertySignature": case "PropertyDeclaration": return [...(node.modifiers?.nodes ?? []), node.name,
      ...(node.postfixToken === null ? [] : [node.postfixToken]), ...(node.type === null ? [] : [node.type]),
      ...(node.initializer === null ? [] : [node.initializer])];
    case "ClassStaticBlockDeclaration": return [...(node.modifiers?.nodes ?? []), node.body];
    case "TryStatement": return [node.tryBlock, ...(node.catchClause === null ? [] : [node.catchClause]), ...(node.finallyBlock === null ? [] : [node.finallyBlock])];
    case "CatchClause": return [...(node.variableDeclaration === null ? [] : [node.variableDeclaration]), node.block];
    case "ArrayBindingPattern": case "ObjectBindingPattern": return node.elements.nodes;
    case "BindingElement": return [...(node.dotDotDotToken === null ? [] : [node.dotDotDotToken]),
      ...(node.propertyName === null ? [] : [node.propertyName]), ...(node.name === null ? [] : [node.name]),
      ...(node.initializer === null ? [] : [node.initializer])];
    case "ExpressionStatement": case "AwaitExpression": case "SpreadElement": case "ParenthesizedExpression":
    case "DeleteExpression": case "TypeOfExpression": case "VoidExpression": return [node.expression];
    case "ReturnStatement": return node.expression === null ? [] : [node.expression];
    case "PrefixUnaryExpression": case "PostfixUnaryExpression": return [node.operand];
    case "YieldExpression": return [...(node.asteriskToken === null ? [] : [node.asteriskToken]), ...(node.expression === null ? [] : [node.expression])];
    case "ForInStatement": case "ForOfStatement": return [...(node.awaitModifier === null ? [] : [node.awaitModifier]), node.initializer, node.expression, node.statement];
    case "SwitchStatement": return [node.expression, node.caseBlock];
    case "CaseBlock": return node.clauses.nodes;
    case "CaseClause": case "DefaultClause": return [...(node.expression === null ? [] : [node.expression]), ...node.statements.nodes];
    case "VariableStatement": return [...(node.modifiers?.nodes ?? []), node.declarationList];
    case "VariableDeclarationList": return node.declarations.nodes;
    case "VariableDeclaration": return [node.name, ...(node.exclamationToken === null ? [] : [node.exclamationToken]),
      ...(node.type === null ? [] : [node.type]), ...(node.initializer === null ? [] : [node.initializer])];
    case "Parameter": return [...(node.modifiers?.nodes ?? []), ...(node.dotDotDotToken === null ? [] : [node.dotDotDotToken]), node.name,
      ...(node.questionToken === null ? [] : [node.questionToken]), ...(node.type === null ? [] : [node.type]), ...(node.initializer === null ? [] : [node.initializer])];
    case "FunctionDeclaration": case "FunctionExpression": return [...(node.modifiers?.nodes ?? []), ...(node.asteriskToken === null ? [] : [node.asteriskToken]),
      ...(node.name === null ? [] : [node.name]), ...(node.typeParameters?.nodes ?? []), ...node.parameters.nodes,
      ...(node.type === null ? [] : [node.type]), ...(node.fullSignature === null ? [] : [node.fullSignature]), ...(node.body === null ? [] : [node.body])];
    case "CallSignature": return [...(node.typeParameters?.nodes ?? []), ...node.parameters.nodes,
      ...(node.type === null ? [] : [node.type]), ...(node.fullSignature === null ? [] : [node.fullSignature])];
    case "ArrowFunction": return [...(node.modifiers?.nodes ?? []), ...(node.typeParameters?.nodes ?? []), ...node.parameters.nodes,
      ...(node.type === null ? [] : [node.type]), ...(node.fullSignature === null ? [] : [node.fullSignature]),
      ...(node.asteriskToken === null ? [] : [node.asteriskToken]), node.equalsGreaterThanToken, ...(node.body === null ? [] : [node.body])];
    case "ArrayLiteralExpression": return node.elements.nodes;
    case "ObjectLiteralExpression": return node.properties.nodes;
    case "ExpressionWithTypeArguments": return [node.expression, ...(node.typeArguments?.nodes ?? [])];
    case "PropertyAccessExpression": return [node.expression, ...(node.questionDotToken === null ? [] : [node.questionDotToken]), node.name];
    case "BinaryExpression": return [node.left, node.operatorToken, node.right];
    case "CallExpression": return [node.expression, ...(node.questionDotToken === null ? [] : [node.questionDotToken]),
      ...(node.typeArguments?.nodes ?? []), ...node.arguments.nodes];
    case "NewExpression": return [node.expression, ...(node.typeArguments?.nodes ?? []), ...(node.arguments?.nodes ?? [])];
    case "LiteralType": return [node.literal];
    case "TypeAssertionExpression": return [node.type, node.expression];
    case "ElementAccessExpression": return [node.expression, ...(node.questionDotToken === null ? [] : [node.questionDotToken]), node.argumentExpression];
    case "Identifier": case "EndOfFile": case "EmptyStatement": case "NumericLiteral": case "BigIntLiteral":
    case "StringLiteral": case "NoSubstitutionTemplateLiteral": case "PlusToken": case "AnyKeyword": return [];
    default:
      if (/(?:Keyword|Token)$/u.test(node.kind)) return [];
      assert.fail(`fixture requires its independently authored child order: ${node.kind}`);
  }
}



test("selected endpoint roles: an advertised row for an overloaded family, the same complete endpoint otherwise", () => {
  const F = `D[${moduleIdentity};f]`;
  const G = `D[${moduleIdentity};g]`;
  const H = `D[${moduleIdentity};h]`;
  const EF = { declaration: F, role: "api-body", signature: 0, body: `B[${F};function;0]` };
  const EH = { declaration: H, role: "api-signature", signature: 1, body: null };
  const A1 = { declaration: G, role: "advertised", signature: 2, body: null };
  const A2 = { declaration: G, role: "advertised", signature: 3, body: null };
  const EG = { declaration: G, role: "api-body", signature: 4, body: `B[${G};function;0]` };
  const SG = { declaration: G, role: "api-signature", signature: 5, body: null };
  for (const [endpoints, expected] of [[[], false], [[EF], false], [[EH], false], [[A1, A2, EG], true], [[EG, A1], true],
    [new Array(2), false]]) assert.equal(product.hasOverloadEndpoints(endpoints), expected, JSON.stringify(endpoints));
  const cases = [
    ["ordinary function, the same endpoint", false, EF, EF, 0],
    ["ordinary bodiless declaration, the same endpoint", false, EH, EH, 0],
    ["overloads, first advertised row and the API body", true, A1, EG, 0],
    ["overloads, second advertised row and the API body", true, A2, EG, 0],
    ["overloads, an advertised row and a bodiless API signature", true, A1, SG, 0],
    ["overloads, the implementation used as advertised", true, EG, EG, 1],
    ["overloads, an advertised row used as the API endpoint", true, A1, A1, 2],
    ["overloads, both wrong", true, EG, A1, 3],
    ["ordinary function, an advertised row that is not its endpoint", false, { ...EF, role: "advertised", body: null }, EF, 1],
    ["ordinary function, the same signature with another body", false, { ...EF, body: `B[${G};function;0]` }, EF, 1],
    ["ordinary function, the same body with another signature", false, { ...EF, signature: 9 }, EF, 1],
    ["ordinary function, an API body without a body in both", false, { ...EF, body: null }, { ...EF, body: null }, 2],
    ["ordinary declaration, an API signature with a body in both", false, { ...EH, body: EF.body }, { ...EH, body: EF.body }, 2],
    ["ordinary function, an advertised row as the API endpoint", false, EF, { ...EF, role: "advertised", body: null }, 3],
    ["an overloaded family and an API row declared by another definition: roles hold, membership is the caller's", true, A1, EF, 0],
    ["two declarations without overloads", false, EF, { ...EF, declaration: H }, 1],
  ];
  for (const [label, overloaded, advertised, api, expected] of cases)
    assert.equal(product.selectedEndpointRoleFaults(overloaded, advertised, api), expected, label);
  // The one endpoint identity: all four fields of the record, in the canonical key encoding.
  assert.equal(product.callableEndpointKey(EH), `A4:S${H.length}:${H}S13:api-signatureF1:N`);
  assert.equal(product.callableEndpointKey(EF), `A4:S${F.length}:${F}S8:api-bodyF0:S${EF.body.length}:${EF.body}`);
  assert.equal(product.callableEndpointKey({ ...EF }), product.callableEndpointKey(EF));
  for (const changed of [{ ...EF, declaration: G }, { ...EF, role: "api-signature" }, { ...EF, signature: 1 }, { ...EF, body: null }])
    assert.notEqual(product.callableEndpointKey(changed), product.callableEndpointKey(EF), JSON.stringify(changed));
});

test("checked choices retain the observed numeric base only for an unambiguous selected arm", () => {
  const terms = [{ kind: "primitive", primitive: "int32" }, { kind: "string" }, { kind: "primitive", primitive: "int64" }];
  const selected = (members, bases) => {
    const categories = [];
    const carrier = product.visitCheckedChoice({ kind: "union", members }, bases, id => terms[id], () => true,
      (_id, _term, category) => { categories.push(category); return "continue"; });
    return { carrier, categories };
  };
  const one = [{ primitive: "float64", base: "number" }];
  assert.deepEqual(selected([1, 0], one), { carrier: "reference-sum", categories: ["string", "number"] });
  assert.equal(selected([0, 2], one).carrier, "unavailable");
  assert.equal(selected([0, 1], []).carrier, "unavailable");
  const both = [{ primitive: "int32", base: "number" }, { primitive: "int64", base: "bigint" }];
  assert.deepEqual(selected([2, 0], both), { carrier: "primitive-sum", categories: ["bigint", "number"] });
  assert.equal(selected([2, 0], [...both, { primitive: "int64", base: "number" }]).carrier, "unavailable");
});

test("HIR public index has exactly the current complete data and binding operations", () => {
  assert.deepStrictEqual(Object.keys(product).sort(), [
    "binaryOperatorOf", "callableEndpointKey", "checkedApiBodyOrdinalOf", "checkedArgumentOperandOf", "checkedArgumentPlacementOf", "checkedBindingKeyOf", "checkedCallableBodyOf", "checkedCatchClassViewOf", "checkedClassBaseSourceOf", "checkedClassCallQualifierOf", "checkedClassFieldPlacementOf", "checkedClassMemberTemplateOf", "checkedClassQualifierOf", "checkedClassReceiverOwnerOf", "checkedClassStaticFieldOf", "checkedClassTestOf", "checkedContextualTupleAssertionOf", "checkedDeclaringClassOf", "checkedExecutionChannelsOf", "checkedFieldKeyOf", "checkedGroupingFrontierOf", "checkedGuardedReadOf", "checkedImmutableInitializerOf", "checkedInterfaceFormalOf", "checkedInterfaceHeritageSourcesOf", "checkedInterfacePropertyAccess", "checkedIterationOwnerOf", "checkedLayoutConstructionOf", "checkedLayoutGeometryOperands", "checkedLayoutRoleOf", "checkedLocalFreeClosureTemplateOf", "checkedMemberKeyOf", "checkedMemberStorageOf", "checkedNamespaceCallDesignatorOf", "checkedNativeArgumentStorageOf", "checkedNominalReferenceHoldingOf", "checkedOptionalReferenceReturnOf", "checkedOrdinaryInstanceField", "checkedParameterHeadersOf", "checkedParameterPropertyPlacementOf", "checkedPromiseCompletionOf", "checkedReferenceArgumentViewOf", "checkedReferenceClass", "checkedReferenceConstructionOf", "checkedReferenceFlowOf", "checkedResultLiteralOf", "checkedSourceBindingFieldOf", "checkedSourceObjectFieldsOf", "checkedSourceObjectHoldingOf", "checkedSourceResultHoldingOf", "checkedUnsafeScopeOf", "checkedValueCallOperandOf", "checkedVariableStorageOf", "childrenOfSyntax", "classQualifierTerminalOf", "collectInferredStorageSources", "compoundAssignmentOperatorOf",
    "createModuleBindingViews", "deriveDeclarationScopes", "hasOverloadEndpoints", "indexSyntaxTree", "isCallableFamilyPair", "isCalleeWrapper", "isModuleBindingKind", "isTypeOnlyExportStar",
    "iterateChildrenOfSyntax", "iterateFunctionHeaderSlots", "iterateParameterHeaderSlots", "iterateSourceFileHeaderSlots", "iterateSyntaxChildEdges", "iterateSyntaxChildSlots", "nativeCallArgumentsOf", "nativeConstructorArgumentsOf", "orderPragmaArguments", "ordinaryObjectRepresentation", "prefixOperatorOf", "prepareFunctionHeader", "prepareSourceFileHeader", "prepareSyntaxArgumentList", "prepareSyntaxCopy", "prepareSyntaxStructure",
    "readCallableTypeSignature", "readLayoutDescriptor", "readLayoutSelector", "readSyntaxBindingScope", "readWriteRootStorageOf", "resolveAdmittedModuleBinding", "resolveCheckedLayout", "resolveCheckedLayoutAlias", "resolveModuleBinding", "resolveModuleExport", "sameCheckedMemberTarget", "selectedEndpointRoleFaults", "shortCircuitOperatorOf", "unparenthesizedExpression",
    "visitCheckedChoice", "visitCheckedClassInitializers", "visitCheckedClassKeys", "visitCheckedInferredTupleProducts", "walkCheckedModuleExecution", "walkSyntaxTree", "writableRootStorageOf",
  ]);
  assert.deepStrictEqual(readdirSync(resolve(repository, "packages/host/src/ir-hir")).filter(name => name.endsWith(".ts")).sort(),
    ownedSources.map(path => basename(path)).sort());
});


test("prepared syntax discovery cannot read another node after returning or refusing", () => {
  const stored = { prepare: null };
  const stop = { kind: "resource-limit", dimension: "work", maximum: 0 };
  let work = 0;
  const start = result => product.prepareSyntaxCopy({}, () => { work++; return stop; }, prepare => {
    stored.prepare = prepare;
    return result;
  });
  const poison = { get kind() { assert.fail("closed preparation opened a node"); } };
  const ready = start({ kind: "copied", value: { postorder: [], wireOf: () => undefined } });
  assert.throws(() => stored.prepare(poison), /one consuming materialization/u);
  assert.equal(ready.value(null).kind, "copied");
  assert.throws(() => ready.value(null), /one consuming materialization/u);
  assert.equal(start({ kind: "refused", stop }).stop === stop, true);
  assert.throws(() => stored.prepare(poison), /one consuming materialization/u);
  assert.equal(work, 0);
});



test("HIR only accepts exact qualified writable roots", () => {
  const local = { kind: "local", local: { body: bodyIdentity, local: ids.localId(0) } };
  const declared = { kind: "declarations", definitions: [definitionIdentity] };
  const other = `D[${moduleIdentity};other]`;
  const place = resolution => available({ base: { kind: "root", resolution }, step: null, write: available(ids.tyId(0)) });
  for (const target of [local, declared])
    assert.equal(product.writableRootStorageOf(place(structuredClone(target)), target), ids.tyId(0));
  for (const [source, target] of [
    [unavailable(), local],
    [available({ ...place(local).value, step: { kind: "deref" } }), local],
    [available({ ...place(local).value, base: { kind: "place" } }), local],
    [available({ ...place(local).value, write: unavailable() }), local],
    [available({ ...place(local).value, write: available(null) }), local],
    [place(local), { ...local, local: { ...local.local, body: `B[${other};function;0]` } }],
    [place(local), { ...local, local: { ...local.local, local: ids.localId(1) } }],
    [place(local), declared],
    [place(declared), { ...declared, definitions: [] }],
    [place(declared), { ...declared, definitions: new Array(1) }],
    [place({ ...declared, definitions: [definitionIdentity, other] }), declared],
    [place(declared), { ...declared, definitions: [other] }],
  ]) assert.equal(product.writableRootStorageOf(source, target), null);
  const storage = ids.tyId(0);
  const readWrite = read => available({ ...place(structuredClone(local)).value, read });
  assert.equal(product.readWriteRootStorageOf(readWrite(available(storage)), local), storage);
  for (const read of [unavailable(), available(null), available(ids.tyId(1))])
    assert.equal(product.readWriteRootStorageOf(readWrite(read), local), null);
  assert.equal(product.readWriteRootStorageOf(readWrite(available(storage)), declared), null);
});

test("checked variable storage reads the authored type or the actual unannotated checker bound", () => {
  const explicit = ids.tyId(0);
  const inferred = ids.tyId(1);
  for (const [declaredType, inferredTypeBound, expected] of [
    [available(explicit), available(inferred), explicit],
    [available(null), available(inferred), inferred],
    [available(null), unavailable(), null],
    [available(null), null, null],
    [unavailable(), available(inferred), null],
  ]) assert.equal(product.checkedVariableStorageOf({ tsonic: { declaredType, inferredTypeBound } }), expected);
});

test("HIR canonical nearest-binding views preserve all targets, qualification, cycles and exact F1 joins", async () => {
  const { resolveModuleBindingOn } = await import("../../packages/host/dist/ir-hir/bindings.js");
  const { accountFailure, chargeWork, chargeResultEntries } = await import("../../packages/host/dist/dataflow/index.js");
  const { InvocationAccount } = await import("../../packages/host/dist/dataflow/account.js");
  const { checkReachedProofCuts } = await import("./fixtures/dataflow-cuts.mjs");
  const item = (node, owner = definitionIdentity) => ({ kind: "item", value: { owner, node } });
  const executing = (node, body = bodyIdentity) => ({ kind: "body", value: { body, node } });
  for (const kind of ["ImportClause", "ImportSpecifier", "NamespaceImport", "ImportEqualsDeclaration", "ExportSpecifier", "NamespaceExport", "NamespaceExportDeclaration"]) {
    assert.equal(product.isModuleBindingKind(kind, true), true);
    assert.equal(product.isModuleBindingKind(kind, false), kind !== "ImportClause");
  }
  assert.equal(product.isModuleBindingKind("VariableDeclaration", true), false);
  for (const initial of [item(1), executing(1)]) {
    const next = initial.kind === "item" ? item(2) : executing(2);
    for (const target of [{ kind: "declarations", definitions: [definitionIdentity] }, { kind: "module", module: moduleIdentity },
      { kind: "member", through: { kind: "declarations", definitions: [definitionIdentity] }, key: available({ kind: "text", value: "member" }), origins: available([]) },
      { kind: "unresolved", diagnostics: [{ module: moduleIdentity, index: 0 }] }]) {
      const relation = product.createModuleBindingViews([[{ occurrence: initial, target: available({ kind: "binding", occurrence: next }) }],
        [{ occurrence: next, target: available(target) }]]);
      assert.equal(relation.bindingOf(initial).occurrence === initial, true);
      assert.equal(relation.bindingOf(initial.kind === "item" ? executing(3) : item(3)), null);
      const resolved = product.resolveModuleBinding(relation, initial, "all");
      assert.equal(resolved.target.value === target, true);
      assert.deepEqual(resolved.aliases, [initial, next]);
      assert.equal(resolved.cycle, null);
      assert.deepEqual(product.resolveModuleExport(relation, { name: "alias", typeOnlyStar: null, target: { kind: "binding", occurrence: initial } }), resolved);
    }
    const missing = unavailable("incomplete-association");
    const unavailableViews = product.createModuleBindingViews([[{ occurrence: initial, target: missing }]]);
    assert.equal(product.resolveModuleBinding(unavailableViews, initial, "all").target === missing, true);
    assert.throws(() => product.createModuleBindingViews([[{ occurrence: initial, target: missing }], [{ occurrence: initial, target: missing }]]));
    const cycle = product.createModuleBindingViews([[{ occurrence: initial, target: available({ kind: "binding", occurrence: next }) },
      { occurrence: next, target: available({ kind: "binding", occurrence: initial }) }]]);
    assert.deepEqual(product.resolveModuleBinding(cycle, initial, "all").cycle, initial);
    for (const [view, expected, name] of [
      [unavailableViews, { target: missing, aliases: [initial], cycle: null }, "unavailable"],
      [cycle, { target: missing, aliases: [initial, next], cycle: initial }, "cycle"],
    ]) {
      checkReachedProofCuts(InvocationAccount.stateOf, account => {
        const value = resolveModuleBindingOn(view, initial, "all", (work, records) =>
          chargeWork(account, work) ?? chargeResultEntries(account, records));
        return accountFailure(account) ?? { kind: "complete", value };
      }, expected, `${initial.kind} binding ${name}`);
    }
    assert.throws(() => product.resolveModuleBinding({ bindingOf: () => null }, initial, "all"));
    for (const wrong of [initial.kind === "item" ? executing(1) : item(1), initial.kind === "item"
      ? item(1, "D[M[P[%002Fproject];other.ts]]") : executing(1, "B[D[M[P[%002Fproject];other.ts]];module;0]"), item(7)]) {
      assert.throws(() => product.resolveModuleBinding({ bindingOf: () => ({ occurrence: wrong, target: missing }) }, initial, "all"));
    }
    for (const node of [-0, -1, 0.5, NaN, Infinity]) {
      const invalid = initial.kind === "item" ? item(node) : executing(node);
      assert.throws(() => product.createModuleBindingViews([[{ occurrence: invalid, target: missing }]]));
      assert.throws(() => product.resolveModuleBinding(unavailableViews, invalid, "all"));
    }
  }
  const occurrence = item(3);
  const relation = product.createModuleBindingViews([[{ occurrence, target: available({ kind: "module", module: moduleIdentity }) }]]);
  const entry = { name: "namespace", typeOnlyStar: null, target: { kind: "binding", occurrence } };
  assert.deepEqual(product.resolveModuleExport(relation, entry),
    { target: available({ kind: "module", module: moduleIdentity }), aliases: [occurrence], cycle: null });
  const direct = { name: "direct", typeOnlyStar: null, target: { kind: "declarations", definitions: [definitionIdentity] } };
  assert.equal(product.resolveModuleExport({ bindingOf: () => assert.fail("direct group does not read a binding") }, direct).target.value === direct.target, true);
});

test("HIR deep checked block syntax indexes 100000 levels without recursive input processing", () => {
  let block = syntax("Block", 0, { statements: nodeList([]), multiLine: false });
  for (let ordinal = 1; ordinal < 100_000; ordinal += 1)
    block = syntax("Block", 0, { statements: nodeList([block]), multiLine: ordinal % 2 === 0 });
  const value = (moduleWith([block]));
  const nodes = indexSyntaxTree(value.tree);
  const expected = [value.tree];
  let expectedBlock = value.tree.statements.nodes[0];
  while (true) {
    expected.push(expectedBlock);
    if (expectedBlock.statements.nodes.length === 0) break;
    expectedBlock = expectedBlock.statements.nodes[0];
  }
  expected.push(value.tree.endOfFileToken);
  assertNodes(nodes, expected, "every deep preorder entry is the actual declared object in order");
});

test("one native pragma boundary orders complete UTF16 entries and rejects duplicate names before printing", () => {
  const argument = { pos: 0, end: 1, name: "field", value: "value" };
  const names = ["\uE000", "z", "__proto__", "\uD800", "", "a", "a\u0000", "A"];
  const entries = names.map(name => ({ name, value: argument }));
  const expected = ["", "A", "__proto__", "a", "a\u0000", "z", "\uD800", "\uE000"]
    .map(name => ({ name, value: argument }));
  assert.deepStrictEqual(product.orderPragmaArguments(entries), expected);
  assert.deepStrictEqual(entries, names.map(name => ({ name, value: argument })));
  assert.deepStrictEqual(product.orderPragmaArguments([]), []);
  const failure = { name: "TypeError", message: "HIR pragma argument names must be unique." };
  for (const name of ["", "a", "\uD800"]) {
    const duplicate = [{ name, value: argument }, { name, value: { ...argument, value: "second" } }];
    assert.throws(() => product.orderPragmaArguments(duplicate), failure);
  }
});

test("HIR complete source ownership compiles in fresh strict whole-module isolation against real dependency values", async () => {
  const roots = JSON.parse(readFileSync(resolve(repository, "test/architecture/quarantine/areas.json"), "utf8")).areas.map(area => area.directory);
  const deps = isolationDeps(tooling, roots);
  const interfaceSources = ["packages/host/src/ids/contract.ts", "packages/host/src/ids/index.ts", "packages/host/src/diag/contract.ts",
    "packages/host/src/diag/index.ts", "packages/host/src/ir-types/contract.ts", "packages/host/src/ir-types/index.ts"];
  const candidates = ["ids", "diag", "ir-types"].flatMap(owner => readdirSync(resolve(repository, `packages/host/src/${owner}`))
    .filter(name => name.endsWith(".ts")).map(name => `packages/host/src/${owner}/${name}`));
  const graph = await deps.graph(new Map(candidates.map(path => [path, readFileSync(resolve(repository, path), "utf8")])));
  const closure = new Set(interfaceSources);
  for (const path of closure) for (const edge of graph) if (edge.source === path && edge.target !== null) {
    assert.equal(candidates.includes(edge.target), true, "declaration production cannot discover an unadmitted owner");
    closure.add(edge.target);
  }
  const report = await compileIsolated(deps, hostCatalogue.find(module => module.name === "ir-hir"), {
    root: repository, sourceFiles: ownedSources, interfaceSources, declarationSources: [...closure], outputDirectory: ".temp/host-f-ir-hir/isolation",
  });
  writeFileSync(resolve(evidenceDirectory, "isolation.json"), `${JSON.stringify(report, null, 2)}\n`);
  assert.equal(report.status, "passed", `${JSON.stringify(report.findings)}\n${report.diagnostics.join("\n")}`);
  assert.deepStrictEqual(report.findings, []);
  assert.equal(report.sourceInventory.length, ownedSources.length + closure.size);
  assert.equal(report.loadedInventory.every(path => report.expectedInventory.includes(path)), true);
  assert.equal(report.loadedInventory.some(path => path.endsWith("/isolated/packages/host/src/ir-types/index.d.ts")), true);
  assert.equal(report.loadedInventory.some(path => path.endsWith("/isolated/packages/host/src/ir-types/index.ts")), false);
});

test("HIR fresh actual declarations retain generic phases, the checked operations and exact readonly/shape refusals", () => {
  const stage = mkdtempSync(resolve(evidenceDirectory, "consumer-"));
  for (const owner of ["ids", "diag", "ir-types", "ir-hir"]) {
    const source = resolve(repository, `packages/host/dist/${owner}`);
    mkdirSync(resolve(stage, owner));
    for (const name of readdirSync(source).filter(name => name.endsWith(".d.ts")))
      writeFileSync(resolve(stage, owner, name), readFileSync(resolve(source, name)));
  }
  writeFileSync(resolve(stage, "package.json"), JSON.stringify({ type: "module", private: true }));
  const positive = `import { callableEndpointKey, checkedContextualTupleAssertionOf, checkedParameterHeadersOf, childrenOfSyntax, hasOverloadEndpoints, indexSyntaxTree, iterateChildrenOfSyntax, orderPragmaArguments, selectedEndpointRoleFaults, unparenthesizedExpression, walkSyntaxTree } from "./ir-hir/index.js";
import { readCallableTypeSignature, readSyntaxBindingScope } from "./ir-hir/index.js";
import type { ReadCallableTypeSignature, ReadSyntaxBindingScope, SyntaxBindingPath } from "./ir-hir/contract.js";
import type { AsExpression, CallableEndpointKey, CheckedContextualTupleAssertionOf, CheckedParameterHeadersOf, EndpointRoleFaults, Expression, HasOverloadEndpoints, HirBody, HirCallableEndpoint, HirNode, SelectedEndpointRoleFaults, HirModule, Phase, SyntaxPhase, CheckedPhase, Block, Statement, SourceFile, SyntaxNode, ChildrenOfSyntax, IndexSyntaxTree, IterateChildrenOfSyntax, OrdinarySyntaxPhase, OrderPragmaArguments, UnparenthesizedExpression, WalkSyntaxTree } from "./ir-hir/contract.js";
import type { BodyId, DefId, ModuleId, NodeId, TyId } from "./ids/contract.js";
import type { SourceNodeRef } from "./ids/contract.js";
import { nodeId as issueNode, localId as issueLocal, tyId as issueType, sigId as issueSignature, candidateListId as issueCandidates, expansionId as issueExpansion } from "./ids/index.js";
import { hostDiagnosticCode } from "./diag/index.js";
import type { HostDiagnosticCode } from "./diag/contract.js";
import type { ComponentSelector, TypeComponent } from "./ir-types/contract.js";
export function generic<P extends OrdinarySyntaxPhase<P>>(root: SourceFile<P>, node: SyntaxNode<P>, stop: readonly NodeId[]) {
const children: ChildrenOfSyntax = childrenOfSyntax; const index: IndexSyntaxTree = indexSyntaxTree; const walk: WalkSyntaxTree = walkSyntaxTree;
const iterate: IterateChildrenOfSyntax = iterateChildrenOfSyntax;
const cursor: Generator<SyntaxNode<P>, void, undefined> = iterate(node);
const childResult: readonly SyntaxNode<P>[] = children(node); const indexResult: readonly SyntaxNode<P>[] = index(root); const walkResult: readonly SyntaxNode<P>[] = walk(node, stop);
return { childResult, indexResult, walkResult, cursor }; }
export function transparent<P extends Phase>(expression: Expression<P>): Expression<P> {
const unwrap: UnparenthesizedExpression = unparenthesizedExpression; return unwrap(expression); }
export function contextual<Stop extends object>(node: AsExpression<CheckedPhase>, isTuple: (type: TyId) => boolean, admit: () => Stop | null) {
const read: CheckedContextualTupleAssertionOf = checkedContextualTupleAssertionOf; return read(node, isTuple, admit); }
export function checked() { const order: OrderPragmaArguments = orderPragmaArguments; return order([]); }
export function roles(endpoints: readonly HirCallableEndpoint[], advertised: HirCallableEndpoint, api: HirCallableEndpoint): EndpointRoleFaults {
const overloads: HasOverloadEndpoints = hasOverloadEndpoints; const faults: SelectedEndpointRoleFaults = selectedEndpointRoleFaults;
return faults(overloads(endpoints), advertised, api); }
export function member(endpoints: readonly HirCallableEndpoint[], endpoint: HirCallableEndpoint): boolean {
const key: CallableEndpointKey = callableEndpointKey;
return new Set(endpoints.map(row => key(row))).has(key(endpoint)); }
export function headers(callable: HirNode, body: HirBody, definitionAt: (node: NodeId) => DefId | undefined) {
const read: CheckedParameterHeadersOf = checkedParameterHeadersOf; return read(callable, body, definitionAt); }
export function callableTypes<P extends Phase, Stop extends object>(path: SyntaxBindingPath<P>, admit: (work: number, records: number) => Stop | null) {
const scope: ReadSyntaxBindingScope = readSyntaxBindingScope;
const signature: ReadCallableTypeSignature = readCallableTypeSignature;
return { scope: scope(path, admit), signature }; }
export function ownedOutput(module:HirModule) {
const identity:NodeId=module.tree.id;
const diagnostic:HostDiagnosticCode=hostDiagnosticCode("HIR_CONSUMER");
return {module,identity,diagnostic,node:issueNode(NaN),local:issueLocal(-0),type:issueType(Infinity),
signature:issueSignature(-1),candidates:issueCandidates(0.5),expansion:issueExpansion("authored")}; }
export function cyclicComponent(root:SourceNodeRef):TypeComponent {
const path:ComponentSelector[]=[]; const component:TypeComponent={root,path};
path.push({kind:"sum-arm",index:0,family:{origin:"authored",component,parameters:[],roles:[]}});
return component; }
export function finiteComponent(root:SourceNodeRef,depth:number):TypeComponent {
let component:TypeComponent={root,path:[]};
for(let ordinal=0;ordinal<depth;ordinal+=1)component={root,path:[{kind:"sum-arm",index:0,family:{origin:"authored",component,parameters:[],roles:[]}}]};
return component; }
export function cyclicSyntax(module:ModuleId,node:NodeId):Block<CheckedPhase> {
const nodes:Statement<CheckedPhase>[]=[]; const block:Block<CheckedPhase>={kind:"Block",id:node,parent:null,
origin:{module,start:0,length:0,derived:[]},flags:[],loc:{pos:0,end:0},statements:{loc:{pos:0,end:0},nodes},multiLine:false,tsonic:null};
nodes.push(block); return block; }
`;
  const constructors = constructorInputs(1, false, false).map(row => JSON.stringify(row.node)
    .replace(/"id":\d+/gu, '"id":nodeId').replaceAll(JSON.stringify(moduleIdentity), "moduleId")).join(",\n");
  const checkedConstructors = checkedConstructorInputs(1, false, false).map(node => typedFixtureText(node)
    .replace(/"id":\d+/gu, '"id":nodeId').replace(/"node":\d+/gu, '"node":nodeId').replaceAll(JSON.stringify(bodyIdentity), "bodyId")
    .replaceAll(JSON.stringify(definitionIdentity), "definitionId").replaceAll(JSON.stringify(moduleIdentity), "moduleId")).join(",\n");
  writeFileSync(resolve(stage, "positive.ts"), `${positive}\nexport function allConstructors(moduleId:ModuleId,nodeId:NodeId):readonly SyntaxNode<SyntaxPhase>[]{return [${constructors}];}\nexport function allCheckedConstructors(moduleId:ModuleId,nodeId:NodeId,definitionId:DefId,bodyId:BodyId):readonly SyntaxNode<CheckedPhase>[]{return [${checkedConstructors}];}\n`);
  const compiler = resolve(tooling, "node_modules/@typescript/native-preview/bin/tsgo.js");
  const run = (name, files) => {
    writeFileSync(resolve(stage, name), JSON.stringify({ compilerOptions: {
      strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noUnusedLocals: true, noUnusedParameters: true,
      noImplicitReturns: true, noFallthroughCasesInSwitch: true, forceConsistentCasingInFileNames: true, skipLibCheck: false,
      noEmit: true, target: "ES2022", lib: ["ES2022"], types: [], module: "NodeNext", moduleResolution: "NodeNext", verbatimModuleSyntax: true,
    }, files }));
    const result = spawnSync(process.execPath, [compiler, "--project", resolve(stage, name), "--pretty", "false", "--listFiles"],
      { cwd: stage, encoding: "utf8", maxBuffer: 2_097_152, timeout: 90_000 });
    assert.equal(result.error === undefined, true, "the actual consumer compiler completes under the aggregate guard");
    assert.equal(result.signal, null);
    const text = `${result.stdout}${result.stderr}`;
    writeFileSync(resolve(stage, `${name}.log`), text);
    return { status: result.status, text };
  };
  const accepted = run("positive.json", ["positive.ts"]);
  assert.equal(accepted.status, 0, accepted.text);
  const loaded = accepted.text.split(/\r?\n/u).filter(path => path.startsWith(stage));
  assert.equal(loaded.every(path => path.endsWith(".d.ts") || path === resolve(stage, "positive.ts")), true, "no dependency implementation source reaches the consumer");
  const negatives = [
    ["unpaid-scope.ts", 'import { readSyntaxBindingScope } from "./ir-hir/index.js"; import type { CheckedPhase, SyntaxBindingPath } from "./ir-hir/contract.js"; export function bad(path:SyntaxBindingPath<CheckedPhase>){ return readSyntaxBindingScope(path); }', 2554],
    ["scalar-numeric-base.ts", 'import type { CheckedPhase } from "./ir-hir/contract.js"; export function bad(value:CheckedPhase["TypeOfExpression"]){ return value.numericBase; }', 2551],
    ["mutable-numeric-bases.ts", 'import type { CheckedPhase } from "./ir-hir/contract.js"; export function bad(value:CheckedPhase["TypeOfExpression"]){ value.numericBases.push(); }', 2339],
    ["mutable-children.ts", 'import { childrenOfSyntax } from "./ir-hir/index.js"; import type { HirNode } from "./ir-hir/contract.js"; export function bad(node:HirNode){ childrenOfSyntax(node).push(node); }', 2339],
    ["mutable-walk.ts", 'import { walkSyntaxTree } from "./ir-hir/index.js"; import type { HirNode } from "./ir-hir/contract.js"; export function bad(node:HirNode){ walkSyntaxTree(node,[]).push(node); }', 2339],
    ["mutable-module.ts", 'import type { HirModule } from "./ir-hir/contract.js"; export function bad(value:HirModule){ value.bodies.push(); }', 2339],
    ["mutable-id.ts", 'import type { HirNode } from "./ir-hir/contract.js"; export function bad(value:HirNode){ value.parent=null; }', 2540],
    ["mutable-body.ts", 'import type { HirBody } from "./ir-hir/contract.js"; export function bad(value:HirBody){ value.suspension=null; }', 2540],
    ["mutable-capture.ts", 'import type { HirCoreCapture } from "./ir-hir/contract.js"; export function bad(value:HirCoreCapture){ value.flowState={kind:"available",value:null}; }', 2540],
    ["mutable-range.ts", 'import type { TextRange } from "./ir-hir/contract.js"; export function bad(value:TextRange){ value.pos=0; }', 2540],
    ["retired-checker-replay.ts", 'import { verifyHir } from "./ir-hir/index.js"; export const removed = verifyHir;', 2305],
    ["retired-checked-copy.ts", 'import { copyCheckedModule } from "./ir-hir/index.js"; export const removed = copyCheckedModule;', 2305],
    ["foreign-node-brand.ts", 'import type { NodeId } from "./ids/contract.js"; export const forged:NodeId=0;', 2322],
    ["foreign-host-code-brand.ts", 'import type { HostDiagnosticCode } from "./diag/contract.js"; export const forged:HostDiagnosticCode="HOST_CODE";', 2322],
    ["retired-for-kind-parameter.ts", 'import type { ForInOrOfStatement, SyntaxPhase } from "./ir-hir/contract.js"; export type Bad=ForInOrOfStatement<SyntaxPhase,"ForInStatement">;', 2314],
    ["retired-clause-kind-parameter.ts", 'import type { CaseOrDefaultClause, SyntaxPhase } from "./ir-hir/contract.js"; export type Bad=CaseOrDefaultClause<SyntaxPhase,"CaseClause">;', 2314],
    ["missing-child.ts", 'import type { SyntaxList, SyntaxPhase } from "./ir-hir/contract.js"; export const incomplete:SyntaxList<SyntaxPhase>={kind:"SyntaxList"};', 2740],
    ["unknown-kind.ts", 'import type { HirNode } from "./ir-hir/contract.js"; export function bad(value:HirNode){ value.kind="InventedNode"; }', 2540],
    ["private-helper.ts", 'import { createHirSchema } from "./ir-hir/index.js"; export const helper=createHirSchema;', 2305],
    ["retired-permission.ts", 'import { createSyntaxMaterializationPermission } from "./ir-hir/index.js"; export const factory=createSyntaxMaterializationPermission;', 2305],
    ["retired-cursor.ts", 'import { beginSyntaxCopy } from "./ir-hir/index.js"; export const begin=beginSyntaxCopy;', 2305],
    ["rebound-copy.ts", 'import type { CheckedPhase, FinishSyntaxCopy } from "./ir-hir/contract.js"; export const replay=(materialize:FinishSyntaxCopy<CheckedPhase,never,null>)=>materialize(null, { postorder:[] });', 2554],
  ];
  for (const [name, text] of negatives) writeFileSync(resolve(stage, name), text);
  const refused = run("negative.json", negatives.map(([name]) => name));
  assert.equal(refused.status, 1, "the pinned compiler documents diagnostics with no output as exit status 1");
  const actual = [...refused.text.matchAll(/^(.+)\(\d+,\d+\): error TS(\d+):/gmu)]
    .map(match => [basename(match[1]), Number(match[2])]).sort(([left], [right]) => left.localeCompare(right));
  assert.deepStrictEqual(actual, negatives.map(([name, , code]) => [name, code]).sort(([left], [right]) => left.localeCompare(right)), refused.text);
});

test("Checked for-of retains its original next result, separate reads and optional close", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "es2024", `
    interface Item { done?: false; value: boolean; }
    interface Finished { done: true; value: undefined; }
    interface Cursor { next(): Item | Finished; return?(): Finished; }
    interface Stream { [Symbol.iterator](): Cursor; }
    export function read(input: Stream): boolean {
      for (const value of input) { if (value) return true; }
      return false;
    }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { types: interner, modules } = captured.value;
  const checked = modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const callable = checked.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration");
  const [loop] = callable.body.statements.nodes;
  assert.equal(loop.kind, "ForOfStatement");
  assert.equal(loop.initializer.declarations.nodes[0].initializer, null);
  assert.equal(loop.tsonic.iteration.kind, "available");
  const { subject, iterable, mechanism } = loop.tsonic.iteration.value;
  assert.equal(subject, loop.expression.id);
  assert.equal(mechanism.kind, "synchronous-iterator-protocol");
  const { acquire, next, resultArms, close } = mechanism.execution;
  assert.equal(mechanism.execution.kind, "selected");
  assert.notEqual(acquire.signature, next.signature);
  assert.deepEqual(resultArms.map(arm => [arm.done.kind, arm.mayComplete, arm.value !== null]),
    [["read", true, false], ["read", false, true]]);
  assert.equal(close.kind, "optional");
  const { membersOf } = await import("../../packages/host/dist/decls/index.js");
  const table = fixture.types.viewTypes(interner);
  const cursor = table.signatures[acquire.signature].result;
  const deps = { ...captured.value, typeExpansion: input.limits.instantiation.typeExpansion,
    bindingScopeOf: definition => captured.value.descriptions.get(definition).generics };
  const selectedMember = (receiver, reference) => {
    const inventory = membersOf(deps, receiver).value;
    assert.equal(inventory.kind, "ok");
    const matching = inventory.value.members.filter(member =>
      member.readOrigins.some(origin => origin.kind === "declared" && origin.declaration === reference.owner));
    assert.equal(matching.length, 1);
    return matching[0];
  };
  assert.equal(selectedMember(iterable, acquire.member).kind, "method");
  assert.equal(selectedMember(cursor, next.member).kind, "method");
  assert.equal(selectedMember(cursor, close.call.member).optional, true);
  for (const arm of resultArms) {
    if (arm.done.kind === "read") assert.equal(selectedMember(arm.type, arm.done.member.declaration).kind, "property");
    if (arm.value !== null) assert.equal(selectedMember(arm.type, arm.value.declaration).kind, "property");
  }
});

test("Checked indexed iteration retains the index result's element, not a numeric cursor", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "es5", `
    export function read(input: readonly boolean[]): boolean {
      for (const value of input) { if (value) return true; }
      return false;
    }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { module } = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint);
  const loop = module.tree.statements.nodes[0].body.statements.nodes[0];
  const selected = loop.tsonic.iteration;
  assert.equal(selected.kind, "available");
  const { iterable, element, mechanism } = selected.value;
  assert.equal(mechanism.kind, "array-like-index");
  assert.equal(mechanism.source, iterable);
  assert.equal(mechanism.indexedElement, element);
  assert.deepEqual(fixture.types.readType(captured.value.types, element), { kind: "primitive", primitive: "bool" });
  const restored = module;
  assert.deepEqual(restored.tree.statements.nodes[0].body.statements.nodes[0].tsonic.iteration, selected);
  const [binding] = loop.initializer.declarations.nodes;
  const local = binding.tsonic.declaration.local;
  const source = captured.value.checked;
  assert.equal(source.bodies.get(local.body).locals[local.local].role, "iteration");
  const proven = product.checkedIterationOwnerOf(binding, local, source.nodeOf, () => null);
  assert.equal(proven.kind === "complete" && proven.value === loop, true);
  assert.deepEqual(product.checkedIterationOwnerOf(binding, { body: local.body, local: ids.localId(0) },
    () => assert.fail("a crossed, genuine parameter cannot open the iteration namespace"), () => null), { kind: "complete", value: null });
  for (let maximumWork = 0; maximumWork < 4; maximumWork += 1) {
    const work = fixture.types.createTypePublicationWork({ ...input.limits.instantiation, maximumWork });
    let reads = 0;
    const refused = product.checkedIterationOwnerOf(binding, local,
      reference => { reads += 1; return source.nodeOf(reference); },
      () => fixture.types.admitTypePublicationStep(work));
    assert.equal(refused.kind, "resource-stop");
    assert.equal(refused.stop === fixture.types.admitTypePublicationStep(work, 0), true);
    assert.equal(reads, maximumWork < 2 ? 0 : 1);
  }
});

test("HIR return write-fit coverage retains the actual annotated completion, not another equal checked type", async () => {
  const front = await loadFrontFixture();
  const source = "export function first(input: string): boolean { return input; } "
    + "export function second(input: boolean): boolean { return input; }";
  const { raw, checked } = front.checkedModuleOf(source);
  const [first, second] = checked.tree.statements.nodes;
  const statement = first.body.statements.nodes[0];
  const execution = checked.bodies.find(row => row.root === first.body);
  const coverage = raw.diagnosticCoverage[0];
  assert.equal(coverage.kind, "complete");
  assert.equal(coverage.obligations[0].kind, "write-fit");
  const definitions = identifySingleModule(front.front, { module: raw,
    componentRoots: [first.type, second.type].map(node => ({ module: raw.module, node: node.id })) });
  assert.equal(definitions.kind, "ok");
  const referenceOf = node => definitions.value.sourceOccurrences.find(row => row.node === node.id).occurrence;
  const occurrence = { body: execution.body, node: statement.id };
  assert.equal(first.type.tsonic.type.value, second.type.tsonic.type.value);
  assert.equal(raw.types.components[coverage.obligations[0].source].root.node, statement.expression.id);
  assert.equal(raw.types.components[coverage.obligations[0].destination].root.node, first.type.id);
  assert.notEqual(referenceOf(first.type).value.node, referenceOf(second.type).value.node);
  assert.equal(occurrence.body, first.tsonic.body);
});

test("HIR initializer write-fit retains its actual annotated destination and value body", async () => {
  const front = await loadFrontFixture();
  for (const placement of ["local", "module"]) {
    const source = placement === "local"
      ? "export function convert(input: string, other: boolean): boolean { const output: boolean = input; return output; }"
      : 'export const input: string = "text", other: boolean = true, output: boolean = input;';
    const { raw, checked, definitions } = front.checkedModuleOf(source);
    const declaration = checked.tree.statements.nodes[0];
    const [, other, variable] = placement === "local"
      ? [...declaration.parameters.nodes, declaration.body.statements.nodes[0].declarationList.declarations.nodes[0]]
      : declaration.declarationList.declarations.nodes;
    const [coverage] = raw.diagnosticCoverage;
    assert.equal(coverage.kind, "complete", placement);
    const [captured] = coverage.obligations;
    assert.equal(captured.kind, "write-fit", placement);
    assert.equal(raw.types.components[captured.destination].root.node, variable.type.id, placement);
    assert.equal(raw.types.components[captured.source].root.node, variable.initializer.id, placement);
    const sourceOccurrence = node => definitions.sourceOccurrences.find(row => row.node === node.id).occurrence;
    const occurrence = { body: placement === "local" ? declaration.tsonic.body : checked.tree.tsonic.body, node: variable.id };
    const value = sourceOccurrence(variable.initializer);
    assert.equal(value.kind, "body", placement);
    assert.equal(value.value.body, variable.tsonic.initializer, placement);
    assert.notEqual(value.value.body, occurrence.body, placement);
    assert.equal(variable.type.tsonic.type.value, other.type.tsonic.type.value, placement);
    assert.notEqual(variable.type.id, other.type.id, placement);
  }
});

test("HIR default write-fit uses the callable's checked header and the separate default execution", async () => {
  const front = await loadFrontFixture();
  const source = "export function convert(input: string, output: boolean = input): boolean { return output; }";
  const { raw, checked } = front.checkedModuleOf(source);
  const [callable] = checked.tree.statements.nodes;
  const [, parameter] = callable.parameters.nodes;
  const definitions = identifySingleModule(front.front, { module: raw,
    componentRoots: [parameter, parameter.type, parameter.initializer].map(node => ({ module: raw.module, node: node.id })) });
  assert.equal(definitions.kind, "ok");
  const sourceOf = node => definitions.value.sourceOccurrences.find(row => row.node === node.id).occurrence;
  const owner = sourceOf(parameter);
  const annotation = sourceOf(parameter.type);
  const value = sourceOf(parameter.initializer);
  assert.equal(owner.value.body, callable.tsonic.body);
  assert.equal(annotation.value.body, callable.tsonic.body);
  assert.equal(value.value.body, parameter.tsonic.initializer);
  assert.notEqual(value.value.body, owner.value.body);
  const [coverage] = raw.diagnosticCoverage;
  assert.equal(coverage.kind, "complete");
  const [captured] = coverage.obligations;
  assert.equal(captured.kind, "write-fit");
  assert.deepEqual([raw.types.components[captured.source].root.node, raw.types.components[captured.destination].root.node],
    [parameter.initializer.id, parameter.type.id]);
  const lexicalBody = checked.tree.tsonic.body;

  const execution = checked.bodies.find(body => body.root === callable.body);
  const owned = product.checkedCallableBodyOf(callable, execution);
  assert.equal(owned === callable.tsonic, true);
  assert.equal(product.checkedCallableBodyOf(checked.tree, execution), "not-callable");
  assert.equal(product.checkedCallableBodyOf(callable, { ...execution, root: { ...execution.root } }), "wrong-body");
  const [endpoint] = owned.signatures;
  const preceding = { ...endpoint, role: "advertised", body: null };
  const ordinalOf = signatures => product.checkedApiBodyOrdinalOf({ ...owned, signatures }, execution.body);
  assert.equal(ordinalOf([preceding, endpoint]), 0);
  assert.equal(ordinalOf([preceding]), "missing-endpoint");
  assert.equal(ordinalOf([endpoint, endpoint]), "duplicate-endpoint");
  assert.equal(ordinalOf([{ ...preceding, body: execution.body }]), "wrong-endpoint");
  assert.equal(ordinalOf([{ ...endpoint, declaration: checked.tree.tsonic.definition }]), "wrong-endpoint");
  const issued = new Map(checked.items.map(item => [item.node, item.definition]));
  const read = (node, body = execution) => product.checkedParameterHeadersOf(node, body, id => issued.get(id));
  assert.equal(read(callable) === callable.parameters.nodes, true);
  assert.equal(read(checked.tree) === null, true);
  assert.equal(read(callable, { ...execution, params: [{ ...execution.params[0], local: -0 }, execution.params[1]] }) === null, true);
  const crossedHeader = { ...parameter, tsonic: { ...parameter.tsonic,
    declaration: { kind: "local", local: { body: lexicalBody, local: parameter.tsonic.declaration.local.local } } } };
  const crossedCallable = { ...callable, parameters: { ...callable.parameters, nodes: [callable.parameters.nodes[0], crossedHeader] } };
  assert.equal(read(crossedCallable) === null, true);
});

test("HIR captures a native intrinsic as a checked value, not a storage place", async () => {
  const front = await loadFrontFixture();
  const { checked } = front.checkedModuleOf("export function read(): undefined { return undefined; }");
  const occurrenceOf = module => module.tree.statements.nodes[0].body.statements.nodes[0].expression;
  const decoded = checked;
  const occurrence = occurrenceOf(decoded);
  assert.equal(occurrence.kind, "Identifier");
  assert.deepStrictEqual(occurrence.tsonic.resolution, { kind: "intrinsic-value", intrinsic: "undefined" });
  assert.equal(occurrence.tsonic.value.views.read.kind, "available");
  assert.deepEqual(occurrence.tsonic.value.place, unavailable());
});

test("HIR export provenance must name the actual resolved type-only star, not a value star", async () => {
  const front = await loadFrontFixture();
  const { modules } = front.checkedModulesOf({
    "main.ts": "export * from './types.js';",
    "types.ts": "export type * from './leaf.js';",
    "values.ts": "export * from './leaf.js';",
    "leaf.ts": "export function run(value: boolean): boolean { return value; }",
  });
  const moduleOf = name => front.moduleOf(front.packageOf("/project"), `src/${name}.ts`);
  const original = modules.find(module => module.module === moduleOf("main"));
  const valueStar = modules.find(module => module.module === moduleOf("values"));
  assert.notEqual(original.exports[0].typeOnlyStar, null);
  const typesStar = modules.find(module => module.module === moduleOf("types"));
  const reference = original.exports[0].typeOnlyStar;
  assert.equal(reference.kind, "body");
  assert.equal(reference.value.body, typesStar.bodies.find(body => body.root === typesStar.tree).body);
  assert.equal(reference.value.node, typesStar.tree.statements.nodes[0].id);
  assert.notEqual(reference.value.body, valueStar.bodies.find(body => body.root === valueStar.tree).body);
});

test("checked module links retain actual runtime and erased declarations in authored order", async () => {
  const front = await loadFrontFixture();
  const { modules } = front.checkedModulesOf({
    "main.ts": "import './leaf.js'; import type { Flag } from './leaf.js'; export type * from './leaf.js'; export { run as published } from './leaf.js'; export * as group from './leaf.js'; export function read(value: Flag): boolean { return value; }",
    "leaf.ts": "export type Flag = boolean; export function run(value: Flag): boolean { return value; }",
  });
  const original = modules.find(module => module.module === front.moduleOf(front.packageOf("/project"), "src/main.ts"));
  const [eager, erasedImport, erasedExport, named, namespace] = original.tree.statements.nodes;
  assert.deepEqual(original.moduleLinks, [
    { declaration: eager.id, evaluation: "eager" },
    { declaration: erasedImport.id, evaluation: "erased" },
    { declaration: erasedExport.id, evaluation: "erased" },
    { declaration: named.id, evaluation: "eager" },
    { declaration: namespace.id, evaluation: "eager" },
  ]);
});

test("HIR closure template selection requires the actual closed body without captured storage", async () => {
  const front = await loadFrontFixture();
  const { checked } = front.checkedModuleOf(`export function host(flag: boolean): boolean {
    (() => !true);
    (function(value: boolean): boolean { return !value; });
    (() => !flag);
    return flag;
  }`);
  const nodes = product.indexSyntaxTree(checked.tree);
  const scopes = product.deriveDeclarationScopes(checked, nodes);
  const [owner] = checked.tree.statements.nodes;
  const [arrow, expression, captured] = owner.body.statements.nodes.slice(0, 3).map(row => row.expression.expression);
  const find = node => checked.bodies.find(body => body.body === node.tsonic.body);
  const select = (node, body = find(node)) => product.checkedLocalFreeClosureTemplateOf(node, body, scopes.bindingScopeOf(body.owner));
  assert.equal(select(arrow), true);
  assert.equal(select(expression), true);
  assert.equal(select(captured), false);
  assert.equal(select(arrow, find(expression)), false);
  const original = find(arrow);
  assert.equal(select(arrow, { ...original, root: { ...original.root } }), false);
});

test("an actual checked expression's checker cause must name its published diagnostic", async () => {
  const fixture = await loadFrontFixture();
  const { checked } = fixture.checkedModuleOf("export function read(): boolean { return missingName; }");
  const decoded = checked;
  const declaration = decoded.tree.statements.nodes[0];
  const read = declaration.body.statements.nodes[0].expression;
  const cause = read.tsonic.value.views.read.causes[0].diagnostic.diagnostic;
  const { module, index } = cause;
  assert.equal(module, decoded.module);
  assert.equal(decoded.checkerDiagnostics[index].code.rendered, "TS2304");
});

function declarationFacts(parent = definitionIdentity) {
  return { core: absentCore(), parent, attributes: [], memory: available(null) };
}
