import assert from "node:assert/strict";
import { test } from "node:test";
import { createAccount } from "../../packages/host/dist/dataflow/index.js";
import { OpenedProgram } from "../../packages/host/dist/front/handles.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { installedMemoryInput, installedUnsafeMarker } from "./fixtures/front/native-memory.mjs";
import { captureSingleModule, identifySingleModule, loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { effectsOn, walk } from "./fixtures/lower-mir/observe.mjs";

test("checked unsafe marker scope retains the registered provider and its actual source role", async () => {
  const fixture = await loadFrontFixture();
  const permission = installedUnsafeMarker(fixture);
  const input = installedMemoryInput(fixture, `
    import { grant as permission } from "native:permissions";
    function grant():void {}
    export function good(flag:boolean):boolean { permission(); return flag; }
    export function expression(flag:boolean):boolean { return permission(flag); }
    export function misplaced(flag:boolean):boolean { grant(); permission(); return flag; }
  `, ["good", "expression", "misplaced"], permission);
  const result = captureSourceBarrier(input);
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const module = result.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [, good, expression, misplaced] = module.tree.statements.nodes.filter(node => node.kind === "FunctionDeclaration");
  const [block, unary, peer, invalid] = [good.body.statements.nodes[0], expression.body.statements.nodes[0],
    ...misplaced.body.statements.nodes.slice(0, 2)].map(statement => statement.expression);
  const captures = [block, unary, invalid].map(node => {
    const role = node.tsonic.core.safety.value;
    assert.equal(role.family, "unsafe-context");
    assert.equal(role.provider, node.tsonic.core.provider.value);
    assert.equal(role.occurrence.value.node, node.id);
    return role;
  });
  assert.deepEqual(captures.map(role => role.operation), ["remaining-block", "expression", "remaining-block"]);
  assert.equal(captures[0].firstDirectStatement, true);
  assert.equal(captures[1].expression.value.node, unary.arguments.nodes[0].id);
  assert.equal(captures[2].firstDirectStatement, false);
  assert.equal(peer.tsonic.core.safety.value, undefined);
});

test("authored block and operand permission lower the actual pointer operations, not the marker", async () => {
  const fixture = await loadFrontFixture();
  const permission = installedUnsafeMarker(fixture);
  for (const [execution, expected] of [
    ["permit(); store(pointer, value); return load(pointer);", ["pointer-write", "pointer-read"]],
    ["const saved = pointer; return permit(load(saved));", ["pointer-read"]],
  ]) {
    const source = `
      import { grant as permit } from "native:permissions";
      import { type Ptr, load, store } from "native-memory";
      export function use(pointer:Ptr<boolean>, value:boolean):boolean { ${execution} }
    `;
    const input = installedMemoryInput(fixture, source, ["use"], permission);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
    const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.root.kind === "Block");
    assert.ok(body);
    const carrier = result.value.index.types.terms[body.mir.locals.find(local => local.role.kind === "parameter" && local.role.index === 0).storage];
    assert.equal(carrier.kind, "pointer");
    assert.deepEqual(result.value.index.types.terms[carrier.pointee], { kind: "primitive", primitive: "bool" });
    const terminators = body.mir.blocks.map(block => block.terminator);
    assert.equal(terminators.some(term => term.kind === "check" || term.kind === "call" && term.callee.kind !== "body"), false);
    const operations = terminators.filter(term => term.kind === "invoke");
    assert.deepEqual(operations.map(term => term.operation.decision.operation.kind), expected);
    assert.equal(operations.every(term => term.unwind.kind === "none" && term.operation.permissionScope !== null), true);
    assert.equal(operations.at(-1).destination !== null, true);
    if (expected.length === 2) assert.equal(operations[0].destination, null);
  }
});

test("taking a native address preserves the mutable local and does not evaluate a value copy", async () => {
  const fixture = await loadFrontFixture();
  const permission = installedUnsafeMarker(fixture);
  const prefix = `import { grant as permit } from "native:permissions";
    import { type Ptr, address, store } from "native-memory";
    export function update(flag:boolean):boolean {
      permit();
      let cell:boolean=flag;
      let saved:Ptr<boolean>;
      let copy:Ptr<boolean>;
      saved=address(`;
  const suffix = `); copy=saved; store(copy,!flag); return cell; }`;
  const qualify = source => installedMemoryInput(fixture, source, ["update"], permission);
  const valid = qualify(prefix + "cell" + suffix);
  const captured = captureSourceBarrier(valid);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const chapter = captured.value.modules.find(row => row.module.module === valid.snapshot.entryPoint);
  const update = chapter.nodes.find(node => node.kind === "FunctionDeclaration" && node.name?.text === "update");
  const address = chapter.nodes.find(node => node.kind === "CallExpression" && node.expression.kind === "Identifier" && node.expression.text === "address");
  const operand = address.arguments.nodes[0];
  assert.equal(address.tsonic.core.pointerOperation.value.arguments[0].value.node, operand.id);
  assert.equal(operand.tsonic.value.place.kind, "available");
  assert.deepEqual(operand.tsonic.value.place.value.base.resolution, operand.tsonic.resolution);
  const compiled = analyzeHostProgram(valid);
  assert.equal(compiled.kind, "ok", compiled.diagnostics[0]?.message);
  const emitted = compiled.value.modules.find(row => row.module === valid.snapshot.entryPoint).bodies.find(row =>
    row.kind === "selected" && row.instance.body === update.tsonic.body);
  const { mir } = emitted;
  const [materialized] = mir.blocks.flatMap(block => block.statements).filter(row => row.kind === "assign" && row.value.kind === "address-of");
  assert.equal(materialized.tir.node, address.id);
  const referenced = mir.locals[mir.places[materialized.value.place].base.local];
  assert.deepEqual(referenced.source, operand.tsonic.resolution.local);
  assert.equal(emitted.tir.locals[referenced.source.local].name, "cell");
  const write = mir.blocks.map(block => block.terminator).find(row => row.kind === "invoke" && row.operation.decision.operation.kind === "pointer-write");
  const returned = mir.blocks.map(block => block.terminator).find(row => row.kind === "return");
  assert.equal(write.destination, null);
  assert.equal(returned.value.place, materialized.value.place);
  assert.equal(mir.blocks.some(block => block.terminator.callee?.resolution?.decision?.api?.declaration === address.tsonic.core.pointerOperation.value.declaration), false);
  for (const [source, diagnostics] of [
    [prefix + "!flag" + suffix, [["TSONIC_NATIVE_ADDRESS_STORAGE_REQUIRED", "!flag"]]],
    [prefix.replace("let cell", "const cell") + "cell" + suffix, [["TSONIC_NATIVE_ADDRESS_STORAGE_REQUIRED", "cell"]]],
    [prefix.replace("permit();", "") + "cell" + suffix, [
      ["TSONIC_UNSAFE_CONTEXT_REQUIRED", "address(cell)"], ["TSONIC_UNSAFE_CONTEXT_REQUIRED", "store(copy,!flag)"],
    ]],
  ]) {
    const refused = analyzeHostProgram(qualify(source));
    assert.equal(refused.kind, "refused");
    assert.equal("value" in refused, false);
    assert.deepEqual([...refused.diagnostics].sort((left, right) => left.site.origin.start - right.site.origin.start)
      .map(({ code, site }) => [code.rendered, source.slice(site.origin.start, site.origin.start + site.origin.length)]), diagnostics);
  }
});

test("a guarded optional native pointer keeps the original location and neither accesses nor authorizes absence", async () => {
  const fixture = await loadFrontFixture();
  const permission = installedUnsafeMarker(fixture);
  const source = `
    import { grant as permit } from "native:permissions";
    import { type Ptr, load, store } from "native-memory";
    export function update(pointer:Ptr<boolean>|undefined, flag:boolean):boolean {
      permit();
      if (pointer === undefined) return false;
      store(pointer, flag);
      return load(pointer);
    }
  `;
  const inputOf = text => installedMemoryInput(fixture, text, ["update"], permission);
  const input = inputOf(source);
  for (const [failure, route] of [["unwind", "escape"], ["abort", "abort"]]) {
    const target = { ...input, snapshot: { ...input.snapshot, nativeFacts: { ...input.snapshot.nativeFacts, absentAccessFailure: failure } } };
    const actual = analyzeHostProgram(target);
    assert.equal(actual.kind, "ok", actual.diagnostics[0]?.message);
    const chapter = actual.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const { mir } = chapter.bodies.find(row => row.kind === "selected" && row.tir.root.kind === "Block");
    const values = actual.value.index.types.terms;
    const parameter = mir.locals.find(row => row.role.kind === "parameter" && row.role.index === 0);
    const optional = values[parameter.storage];
    assert.equal(optional.kind, "optional");
    const pointer = values[optional.value];
    assert.equal(pointer.kind, "pointer");
    assert.deepEqual(values[pointer.pointee], { kind: "primitive", primitive: "bool" });
    const terminators = mir.blocks.map(block => block.terminator);
    const checks = terminators.filter(row => row.kind === "check");
    const operations = terminators.filter(row => row.kind === "invoke");
    assert.deepEqual(checks.map(row => row.unwind.kind), [route, route]);
    assert.deepEqual(operations.map(row => row.operation.decision.operation.kind), ["pointer-write", "pointer-read"]);
    for (const [index, operation] of operations.entries()) {
      const place = mir.places[operation.operands[0].place];
      assert.equal(place.id, checks[index].place);
      assert.equal(place.storage, optional.value);
      assert.equal(place.base.projection.kind, "refined");
      assert.deepEqual(mir.places[place.base.place].base, { kind: "local", local: parameter.id });
      assert.equal(operation.unwind.kind, "none");
      assert.equal(operation.operation.permissionScope !== null, true);
    }
    const path = absent => effectsOn(walk(mir, { decide: row => row.kind === "switch" ? absent : "normal" }));
    assert.deepEqual(path(true).map(row => row.kind), []);
    assert.deepEqual(path(false).map(row => row.kind), ["check", "invoke", "check", "invoke"]);
  }
  const unguarded = inputOf(source.replace("if (pointer === undefined) return false;", ""));
  const deps = { extensions: unguarded.extensions, navigationCapture: unguarded.limits.navigationCapture,
    literalCapture: unguarded.limits.evaluation };
  const opened = fixture.front.openCheckedProgram(deps, unguarded.snapshot);
  assert.equal(opened.kind, "ok", opened.diagnostics[0]?.message);
  const raw = captureSingleModule(fixture.front, deps, opened.value, unguarded.snapshot.entryPoint);
  assert.equal(raw.kind, "ok", raw.diagnostics[0]?.message);
  const rejected = raw.value.calls.filter(row => row.kind === "conditional-candidates");
  assert.equal(rejected.length, 2);
  for (const call of rejected) {
    assert.deepEqual(call.diagnostics.map(row => raw.value.checkerDiagnostics[row.index].code.rendered), ["TS2345"]);
    assert.equal(raw.value.types.candidates[call.candidates].candidates.every(row =>
      row.arguments.kind === "unavailable" && row.inferenceContributions.kind === "unavailable"), true);
  }
  const captured = captureSourceBarrier(unguarded);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const original = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.checkerDiagnostics;
  const refused = typeSourceBarrier(unguarded, captured.value, createAccount(unguarded.limits.dataflow));
  assert.equal(refused.kind, "refused");
  assert.equal(refused.diagnostics.length, original.length);
  assert.equal(refused.diagnostics.every((row, index) => row === original[index]), true);
  const notPermitted = analyzeHostProgram(inputOf(source.replace("permit();", "")));
  assert.equal(notPermitted.kind, "refused");
  assert.deepEqual(notPermitted.diagnostics.map(row => row.code.rendered),
    ["TSONIC_UNSAFE_CONTEXT_REQUIRED", "TSONIC_UNSAFE_CONTEXT_REQUIRED"]);
});

test("a genuine permission cannot authorize a sibling operand or a misplaced block marker", async () => {
  const fixture = await loadFrontFixture();
  const permission = installedUnsafeMarker(fixture);
  for (const [execution, code] of [
    ["return permit(flag) || load(pointer);", "TSONIC_UNSAFE_CONTEXT_REQUIRED"],
    ["const before = flag; permit(); return before || load(pointer);", "TSONIC_UNSAFE_SCOPE_POSITION_INVALID"],
  ]) {
    const input = installedMemoryInput(fixture, `
      import { grant as permit } from "native:permissions";
      import { type Ptr, load } from "native-memory";
      export function use(pointer:Ptr<boolean>, flag:boolean):boolean { ${execution} }
    `, ["use"], permission);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "refused");
    assert.equal("value" in result, false);
    assert.deepEqual(result.diagnostics.map(row => [row.source, row.code.rendered]), [["validate", code]]);
  }
});

test("an admitted unsafe scope does not turn a structural lookalike into a pointer", async () => {
  const fixture = await loadFrontFixture();
  const input = installedMemoryInput(fixture, `
    import { grant as permit } from "native:permissions";
    import { type Ptr, load } from "native-memory";
    interface Lookalike { readonly marker:boolean; }
    export function genuine(pointer:Ptr<boolean>):boolean { permit(); return load(pointer); }
    export function use(ordinary:Lookalike):boolean { permit(); return load<boolean>(ordinary); }
  `, ["use"], installedUnsafeMarker(fixture));
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "refused");
  assert.equal("value" in result, false);
  assert.deepEqual(result.diagnostics.map(row => [row.source, row.code.rendered]), [["rules", "TSONIC_NO_APPLICABLE_NATIVE_CANDIDATE"]]);
});

test("an installed pointer load and its generic contribution retain the actual written pointee and operands", async () => {
  const input = installedMemoryInput(await loadFrontFixture(), `
    import { type Ptr, load as selected } from "native-memory";
    interface Lookalike<T> { readonly marker:T; }
    function ordinary(value:Lookalike<boolean>):boolean { return true; }
    export function read(value:Ptr<boolean>):boolean { return selected(value); }
    export function peer(value:Lookalike<boolean>):boolean { return ordinary(value); }
  `, ["read", "peer"]);
  const { snapshot } = input;
  const { value, diagnostics, kind } = captureSourceBarrier(input);
  assert.equal(kind, "ok", diagnostics[0]?.message);
  const module = value.modules.find(entry => entry.module.module === snapshot.entryPoint).module;
  const [read, peer] = module.tree.statements.nodes.filter(node => node.kind === "FunctionDeclaration"
    && (node.name?.text === "read" || node.name?.text === "peer"));
  const call = read.body.statements.nodes[0].expression;
  const argument = call.arguments.nodes[0];
  const annotation = read.parameters.nodes[0].type;
  const pointer = annotation.tsonic.core.pointerType.value;
  assert.equal(pointer.kind, "typed-location");
  assert.equal(pointer.mutability, "readwrite");
  assert.equal(pointer.pointee.type.kind, "available");
  assert.equal(pointer.pointee.component.root.value.node, annotation.typeArguments.nodes[0].id);
  const operation = call.tsonic.core.pointerOperation.value;
  assert.deepEqual([operation.family, operation.operation, operation.selection, operation.pointee],
    ["typed-location", "load", "applicable", "available"]);
  assert.deepEqual(operation.arguments, [{ kind: "body", value: { body: read.tsonic.body, node: argument.id } }]);
  const body = module.bodies.find(row => row.body === read.tsonic.body);
  const candidate = body.candidateLists[0].candidates[0];
  assert.equal(operation.declaration, candidate.declaration);
  const projected = candidate.contributions.find(row => row.role === "argument");
  assert.deepEqual(projected.source, operation.arguments[0]);
  assert.deepEqual(projected.component.path.map(slot => [slot.kind, slot.index]), [["parameter", 0], ["type-argument", 0]]);
  assert.deepEqual(projected.type, pointer.pointee.type);
  assert.deepEqual(peer.parameters.nodes[0].type.tsonic.core.pointerType, { kind: "available", value: null });
  assert.notEqual(peer.body.statements.nodes[0].expression.tsonic.core.pointerOperation.kind, "available");
});

test("selected pointer reads and writes require source permission at their actual calls, not at an ordinary peer", async () => {
  const fixture = await loadFrontFixture();
  const source = `
    import { type Ptr, load as selectedRead, store as selectedWrite } from "native-memory";
    export function read(pointer:Ptr<boolean>):boolean { return selectedRead(pointer); }
    export function write(pointer:Ptr<boolean>, value:boolean):void { selectedWrite(pointer, value); }
    function ordinary(flag:boolean):boolean { return flag; }
    export function peer(flag:boolean):boolean { return ordinary(flag); }
  `;
  for (const [entry, operation] of [["read", "load"], ["write", "store"]]) {
    const input = installedMemoryInput(fixture, source, [entry]);
    const original = captureSourceBarrier(input);
    assert.equal(original.kind, "ok", original.diagnostics[0]?.message);
    const module = original.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const callable = module.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration" && node.name?.text === entry);
    const call = callable.body.statements.nodes[0].expression;
    assert.equal(call.tsonic.core.pointerOperation.value.operation, operation);
    const typed = typeSourceBarrier(input, original.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
    const body = [...typed.value.bodies.values()].find(row => row.body === callable.tsonic.body && row.bindings.kind === "instantiated");
    const selected = body.root.statements.nodes[0].expression;
    const use = selected.tsonic.operation.decision;
    assert.equal(use.permissionScope, null);
    assert.deepEqual(use.decision.operation, { kind: operation === "load" ? "pointer-read" : "pointer-write" });
    assert.deepEqual(use.decision.operands, selected.arguments.nodes.map(node => node.tsonic.convertedType));
    assert.deepEqual(use.decision.execution, { kind: "invocation", failure: "none", writesStorage: operation === "store" });
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "refused");
    assert.equal("value" in result, false);
    assert.deepEqual(result.diagnostics.map(row => [row.source, row.code.rendered, row.site]), [
      ["validate", "TSONIC_UNSAFE_CONTEXT_REQUIRED", { kind: "source", origin: call.origin }],
    ]);
  }
  const peer = analyzeHostProgram(installedMemoryInput(fixture, source, ["peer"]));
  assert.equal(peer.kind, "ok", peer.diagnostics[0]?.message);
});

for (const fixed of [false, true]) test(`declared extent retains the actual ${fixed ? "fixed-array" : "unrelated call"} marker producer boundary`, async () => {
  const fixture = await loadFrontFixture();
  const root = "/project/node_modules/extent-markers";
  const registration = { package: fixture.packageOf("/source-semantics"), version: "1", moduleSpecifier: "./plugin.js", exportId: "semantics" };
  const marker = fixed ? { kind: "type-marker", exportName: "Buffer", marker: "fixed-array" }
    : { kind: "call-marker", exportName: "struct", marker: "struct" };
  const manifest = { moduleSpecifier: "extent-markers", packageName: "extent-markers", packageVersion: "1.0.0",
    capabilities: [marker.kind], exports: [marker] };
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `import type { Buffer as NativeBuffer } from "extent-markers";
    interface Buffer<T> { readonly item: T; }
    export type Example = NativeBuffer<boolean>;
    export type Ordinary = Buffer<boolean>;` },
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
    providerPackages: [{ root: "/source-semantics", name: "source-semantics" }], semanticModules: [registration],
    extraFiles: { [root + "/package.json"]: '{"name":"extent-markers","version":"1.0.0","types":"index.d.ts"}' },
    otherPackages: [{ root, name: "extent-markers", modules: {
      "index.d.ts": ["declaration", "export interface Buffer<T> { readonly item: T; } export declare function struct<T>(value: T): T;", true],
    } }] });
  const opened = fixture.openAndCapture(snapshot, [{ reference: registration, outputs: [{ kind: "semantics-module", value: manifest }] }]);
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const captured = captureSingleModule(fixture.front, opened.deps, opened.program, module);
  assert.equal(captured.kind, "ok");
  assert.deepEqual(captured.value.checkerDiagnostics, []);
  const [, local, alias, ordinary] = captured.value.tree.statements.nodes;
  const authoredType = node => captured.value.types.types.find(type => type.authoredTypeNode?.node === node.type.id && type.authoredTypeNode.module === module);
  const authored = authoredType(alias);
  assert.equal(authored.form.kind, "available");
  assert.equal(authored.form.value.kind, "declared");
  assert.deepEqual(authored.form.value.extent, fixed ? { kind: "unavailable", reason: "not-provided", causes: [] }
    : { kind: "available", value: null });
  const sameSpelling = authoredType(ordinary);
  assert.equal(sameSpelling.form.kind, "available");
  assert.equal(sameSpelling.form.value.kind, "declared");
  assert.deepEqual(sameSpelling.form.value.declaration, { module, node: local.id });
  assert.notDeepEqual(sameSpelling.form.value.declaration, authored.form.value.declaration);
  assert.deepEqual(sameSpelling.form.value.extent, { kind: "available", value: null });
});

test("actual marker calls retain the declared binder, instantiated signature and authored type arguments", async () => {
  assert.ok(process.env.TSONIC_TEST_ADMISSION);
  const fixture = await loadFrontFixture();
  const source = `import { struct as mark, field as slot } from "binding-markers";
import type { Flag as RenamedFlag } from "./model.js";
import type * as model from "./model.js";
export const Constructed: { direct: boolean; renamed: boolean; qualified: boolean; label: string } =
  mark({ direct: slot<boolean>(), renamed: slot<RenamedFlag>(), qualified: slot<model.Flag>(), label: slot<model.Label>() });
`;
  const markerRoot = "/project/node_modules/binding-markers";
  const registration = { package: fixture.packageOf("/source-semantics"), version: "1", moduleSpecifier: "./plugin.js", exportId: "semantics" };
  const manifest = { moduleSpecifier: "binding-markers", packageName: "binding-markers", packageVersion: "1.0.0",
    capabilities: ["call-marker"], exports: [
      { kind: "call-marker", exportName: "struct", marker: "struct" },
      { kind: "call-marker", exportName: "field", marker: "field" },
    ] };
  const snapshot = fixture.projectSnapshot({ sourceFiles: {
    "main.ts": source,
    "model.ts": "export type Flag = boolean; export type Label = string;",
  }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
  providerPackages: [{ root: "/source-semantics", name: "source-semantics" }],
  semanticModules: [registration],
  extraFiles: { [markerRoot + "/package.json"]: '{"name":"binding-markers","version":"1.0.0","types":"index.d.ts"}' },
  otherPackages: [{ root: markerRoot, name: "binding-markers", modules: {
    "index.d.ts": ["declaration", "export declare function struct<T>(value:T):T; export declare function field<T>():T;", true],
  } }] });
  const open = () => fixture.openAndCapture(snapshot, [{ reference: registration, outputs: [{ kind: "semantics-module", value: manifest }] }]);
  const opened = open();
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const modelModule = fixture.moduleOf(fixture.packageOf("/project"), "src/model.ts");
  const provider = fixture.moduleOf(fixture.packageOf(markerRoot), "index.d.ts");
  const checked = OpenedProgram.checked(opened.program);
  const { ast, sourceFacts } = checked;
  const file = identity => OpenedProgram.file(opened.program, identity).file;
  const { checker } = checked.getSourceFileQueries(file(module));
  const markedOwner = (syntax, sourceFile) => {
    const statement = syntax.statements(sourceFile).find(node => syntax.kindName(node) === "KindVariableStatement");
    const list = syntax.as.AsVariableStatement(statement).DeclarationList;
    return syntax.children(list).find(node => syntax.kindName(node) === "KindVariableDeclaration");
  };
  const owner = markedOwner(ast, file(module));
  const structCall = ast.as.AsVariableDeclaration(owner).Initializer;
  const [object] = ast.arguments(structCall);
  const properties = ast.properties(object);
  const [declaredStruct, declaredField] = ast.statements(file(provider));
  const [declaredFlag, declaredLabel] = ast.statements(file(modelModule));
  assert.equal(checked.diagnostics.filter(diagnostic => diagnostic.file === file(module) || diagnostic.file === file(modelModule)
    || diagnostic.file === file(provider)).length, 0);
  assert.equal(properties.length, 4);
  const marker = sourceFacts.getFact(owner, fixture.sdk.structFactKey);
  assert.equal(marker?.valueType, true);
  assert.equal(marker.fields.length, properties.length);

  const selected = (call, declaration) => {
    const info = checker.getResolvedCallInfo(call);
    assert.equal(info?.kind, "applicable");
    assert.equal(info.call === call, true);
    assert.equal(info.declarationOrder.kind, "available");
    assert.equal(info.declarationOrder.signatures.length, 1);
    const { application, inferenceContributions } = info.selection;
    const { signature, instantiatedSignature } = application;
    assert.equal(signature === info.declarationOrder.signatures[0], true);
    assert.equal(application.signatureShape.declaration === declaration, true);
    assert.equal(application.callee.selectedDeclaration === declaration, true);
    assert.equal(instantiatedSignature !== signature && instantiatedSignature.target === signature, true);
    assert.equal(signature.typeParameters.length, 1);
    assert.equal(instantiatedSignature.typeParameters.length, 0);
    assert.equal(instantiatedSignature === checker.getResolvedSignature(call), true);
    assert.equal(checker.getSignatureDeclaration(instantiatedSignature) === declaration, true);
    assert.equal(application.invocation === call, true);
    assert.equal(application.signatureTypeArguments.length, 1);
    const [binding] = application.signatureTypeArguments;
    assert.equal(binding.declaration === ast.typeParameters(declaration)[0], true);
    assert.equal(ast.parent(binding.declaration) === declaration, true);
    assert.equal(binding.typeParameter === signature.typeParameters[0], true);
    assert.equal(binding.checkedArgument !== undefined && binding.checkedArgument !== binding.typeParameter, true);
    assert.equal(binding.defaultTypeNode === undefined, true);
    assert.equal(checker.getReturnTypeOfSignature(signature)?.type === binding.typeParameter, true);
    assert.equal(checker.getReturnTypeOfSignature(instantiatedSignature)?.type === binding.checkedArgument, true);
    assert.equal(inferenceContributions.kind, "available");
    return { binding, contributions: inferenceContributions.contributions, selection: info.selection };
  };

  const inferred = selected(structCall, declaredStruct);
  assert.equal(inferred.binding.explicitTypeNode === undefined && ast.typeArguments(structCall).length === 0, true);
  assert.equal(inferred.selection.parameters.length, 1);
  const [parameter] = inferred.selection.parameters;
  const formal = ast.parameters(declaredStruct)[0];
  assert.equal(parameter.parameterDeclaration === formal && parameter.selectedType === inferred.binding.checkedArgument, true);
  assert.equal(inferred.selection.application.signatureShape.parameters[0].declaration === formal, true);
  const [argument] = inferred.selection.arguments.values;
  assert.equal(argument.sourceArgument === object && argument.effectiveArgument === object, true);
  assert.equal(argument.selectedParameterType === parameter.selectedType, true);
  assert.equal(argument.parameterIndex, 0);
  assert.equal(inferred.contributions.length, 2);
  assert.equal(inferred.contributions.every(contribution => contribution.typeParameter === inferred.binding.typeParameter
    && contribution.formalRootType === inferred.binding.typeParameter && contribution.sourcePath.length === 0
    && contribution.formalPath.length === 0), true);
  assert.equal(inferred.contributions.some(contribution => contribution.origin.kind === "argument"
    && contribution.origin.subject === object && contribution.origin.parameterIndex === 0), true);
  assert.equal(inferred.contributions.some(contribution => contribution.origin.kind === "contextual-result"
    && contribution.origin.subject === structCall), true);

  const explicit = properties.map((property, index) => {
    const call = ast.as.AsPropertyAssignment(property).Initializer;
    const actual = selected(call, declaredField);
    const typeNode = ast.typeArguments(call)[0];
    assert.equal(actual.binding.explicitTypeNode === typeNode, true);
    assert.equal(ast.parent(typeNode) === call, true);
    assert.equal(actual.binding.declaration !== inferred.binding.declaration, true);
    assert.equal(actual.contributions.length, 0);
    assert.equal(sourceFacts.getFact(property, fixture.sdk.fieldFactKey).type === typeNode, true);
    if (index === 0) {
      assert.equal(ast.kindName(typeNode), "KindBooleanKeyword");
    } else {
      const typeName = ast.as.AsTypeReferenceNode(typeNode).TypeName;
      let selectedSymbol;
      if (index === 1) {
        const alias = checker.getSymbolAtLocation(typeName);
        selectedSymbol = checker.getAliasedSymbol(alias);
        assert.equal(alias !== selectedSymbol, true);
      } else {
        assert.equal(ast.kindName(typeName), "KindQualifiedName");
        selectedSymbol = checker.getSymbolAtLocation(ast.as.AsQualifiedName(typeName).Right);
      }
      assert.equal(checker.getSymbolDeclarations(selectedSymbol).includes(index === 3 ? declaredLabel : declaredFlag), true);
    }
    assert.equal(actual.binding.checkedArgument === checker.getTypeFromTypeNode(typeNode).type, true);
    return { typeNode, binding: actual.binding };
  });
  assert.equal(new Set(explicit.map(argument => argument.typeNode)).size, explicit.length);
  assert.equal(explicit[0].binding.checkedArgument === explicit[1].binding.checkedArgument, true);
  assert.equal(explicit[1].binding.checkedArgument === explicit[2].binding.checkedArgument, true);
  assert.equal(explicit[3].binding.checkedArgument !== explicit[2].binding.checkedArgument, true);

  const raw = captureSingleModule(fixture.front, opened.deps, opened.program, provider);
  assert.equal(raw.kind, "ok");
  const identities = identifySingleModule(fixture.front, { module: raw.value, componentRoots: [] });
  assert.equal(identities.kind, "ok");
  const parameterRows = raw.value.tree.statements.nodes.map((declaration, index) => {
    const parameter = declaration.typeParameters.nodes[0];
    const actual = index === 0 ? inferred.binding.declaration : explicit[0].binding.declaration;
    const range = ast.authoredRange(actual);
    assert.equal(range.kind, "authored");
    assert.equal(ast.getSourceFile(actual) === file(provider), true);
    assert.equal(parameter.origin.module, provider);
    assert.equal(parameter.origin.start, range.start);
    assert.equal(parameter.origin.length, range.end - range.start);
    return identities.value.rows.find(row => row.node === parameter.id);
  });
  assert.equal(parameterRows.every(row => row !== undefined), true);
  assert.notEqual(parameterRows[0].definition, parameterRows[1].definition);

  const consumerCapture = captureSingleModule(fixture.front, opened.deps, opened.program, module);
  assert.equal(consumerCapture.kind, "ok");
  const consumer = consumerCapture.value;
  const variable = consumer.tree.statements.nodes.find(statement => statement.kind === "VariableStatement").declarationList.declarations.nodes[0];
  const rawStruct = variable.initializer;
  const rawObject = rawStruct.arguments.nodes[0];
  const rawFields = rawObject.properties.nodes.map(property => property.initializer);
  const fieldMarkers = rawObject.properties.nodes.map((property, index) => ({ name: property.name.text,
    typeNode: { module, node: rawFields[index].typeArguments.nodes[0].id }, readonly: false }));
  const markersAt = node => consumer.core.find(row => row.node.module === module && row.node.node === node.id).markers;
  const originalDeclaration = index => ({ module: provider, node: raw.value.tree.statements.nodes[index].id });
  const application = (role, index) => ({ kind: "available", value: { role, declaration: originalDeclaration(index) } });
  const absent = { kind: "available", value: null };
  const selectedStruct = { struct: { valueType: true, fields: { kind: "available", value: fieldMarkers } },
    field: null, defaultValue: null, jsString: false, application: application("struct", 0) };
  assert.deepEqual(markersAt(rawStruct), { kind: "available", value: selectedStruct });
  assert.deepEqual(markersAt(variable), { kind: "available", value: { ...selectedStruct, application: absent } });
  assert.equal(markersAt(rawObject).kind, "unavailable", "ordinary shape is not extension evidence");
  for (const [index, field] of rawFields.entries()) {
    const expected = { kind: "available", value: { struct: null, field: fieldMarkers[index], defaultValue: null, jsString: false,
      application: application("field", 1) } };
    assert.deepEqual(markersAt(field), expected);
    assert.deepEqual(markersAt(rawObject.properties.nodes[index]), { ...expected, value: { ...expected.value, application: absent } });
  }
  const originalParameter = index => ({ module: provider, node: parameterRows[index].node });

  const capturedCall = (call, index) => {
    const selection = consumer.calls.find(row => row.invocation.node === call.id);
    assert.equal(selection.kind, "applicable");
    assert.equal(selection.declarationOrder.kind, "available");
    const [declaredId] = selection.declarationOrder.value;
    const [candidate] = consumer.types.candidates[selection.candidates].candidates;
    const declared = consumer.types.signatures[declaredId];
    const applied = consumer.types.signatures[candidate.application.signature];
    assert.notEqual(applied.id, declared.id);
    assert.equal(applied.target, declared.id);
    assert.deepEqual([declared.declaration, applied.declaration], [originalDeclaration(index), originalDeclaration(index)]);
    assert.deepEqual(declared.typeParameters.value.map(id => consumer.types.types[id].form.value.parameter), [originalParameter(index)]);
    assert.deepEqual(applied.typeParameters.value, []);
    assert.deepEqual(applied.parameters.map(parameter => parameter.passing), index === 0 ? [{ kind: "available", value: "by-value" }] : []);
    const [binding] = candidate.application.signatureArguments;
    assert.deepEqual(binding.parameter, originalParameter(index));
    assert.equal(binding.argument.kind, "available");
    assert.equal(binding.defaultTypeNode, null);
    assert.equal(candidate.inferenceContributions.kind, "available");
    const result = signature => consumer.types.types[signature.result.value];
    assert.deepEqual(result(declared).form.value.parameter, originalParameter(index));
    return { binding, contributions: candidate.inferenceContributions.value, appliedResult: result(applied), declaredId };
  };
  const inferredCapture = capturedCall(rawStruct, 0);
  assert.equal(inferredCapture.binding.explicitTypeNode, null);
  const checkedBinding = consumer.types.types[inferredCapture.binding.argument.value];
  assert.equal(checkedBinding.form.value.kind, "structure");
  assert.equal(inferredCapture.appliedResult.form.value.kind, "structure");
  assert.equal(inferredCapture.contributions.length, 2);
  assert.deepEqual(inferredCapture.contributions.map(contribution => contribution.origin.kind),
    inferred.contributions.map(contribution => contribution.origin.kind));
  for (const contribution of inferredCapture.contributions) {
    assert.deepEqual(contribution.declaration, originalParameter(0));
    const sourceType = consumer.types.types[contribution.source];
    const formalType = consumer.types.types[contribution.formal];
    const source = consumer.types.components[sourceType.component];
    const formal = consumer.types.components[formalType.component];
    assert.deepEqual(formal.root, originalDeclaration(0));
    const descriptor = contribution.origin.kind === "argument" ? { kind: "parameter", signature: inferredCapture.declaredId, index: 0 }
      : { kind: "result", signature: inferredCapture.declaredId };
    assert.deepEqual(formal.path, { prefix: null, step: descriptor });
    assert.deepEqual(source.root, contribution.origin.subject);
    assert.equal(source.root.node, contribution.origin.kind === "argument" ? rawObject.id : rawStruct.id);
    assert.equal(sourceType.form.value.kind, "structure");
    assert.equal(formalType.form.value.kind, "parameter");
    assert.deepEqual(formalType.form.value.parameter, originalParameter(0));
  }
  for (const [index, rawField] of rawFields.entries()) {
    const captured = capturedCall(rawField, 1);
    assert.deepEqual(captured.binding.explicitTypeNode, { module, node: rawField.typeArguments.nodes[0].id });
    assert.deepEqual(captured.contributions, []);
    const form = { kind: "available", value: { kind: "scalar", scalar: index === 3 ? "string" : "boolean" } };
    const argument = consumer.types.types[captured.binding.argument.value];
    assert.deepEqual(argument.authoredTypeNode, captured.binding.explicitTypeNode);
    assert.deepEqual(argument.form, form);
    assert.deepEqual(captured.appliedResult.form, form);
  }

  const captureWith = (session, adapt, navigationCapture = session.deps.navigationCapture) => {
    const source = OpenedProgram.checked(session.program);
    const fileEntry = identity => OpenedProgram.file(session.program, identity);
    const selectedFile = fileEntry(module).file;
    const program = OpenedProgram.create({ ...source, getSourceFileQueries(sourceFile) {
      const queries = source.getSourceFileQueries(sourceFile);
      if (sourceFile !== selectedFile) return queries;
      return { ...queries, checker: { ...queries.checker,
        acquireResolvedCall(call, admit) {
          const result = queries.checker.acquireResolvedCall(call, admit);
          return result.kind === "complete" ? { kind: "complete", value: adapt(call, result.value) } : result;
        } } };
    } }, OpenedProgram.table(session.program), OpenedProgram.modules(session.program).modules.map(entry =>
      fileEntry(entry.kind === "snapshot" ? entry.module : entry.document.module)),
    OpenedProgram.libraryData(session.program), OpenedProgram.contributions(session.program), OpenedProgram.arrayIteration(session.program), OpenedProgram.stringIteration(session.program));
    return captureSingleModule(fixture.front, { ...session.deps, navigationCapture }, program, module);
  };
  const fieldCall = ast.as.AsPropertyAssignment(properties[1]).Initializer;
  for (const crossed of [{ declaration: inferred.binding.declaration }, { explicitTypeNode: explicit[2].typeNode }]) {
    assert.throws(() => captureWith(opened, (call, info) => {
      if (call !== fieldCall) return info;
      const { selection } = info;
      return { ...info, selection: { ...selection, application: { ...selection.application,
        signatureTypeArguments: [{ ...selection.application.signatureTypeArguments[0], ...crossed }],
      } } };
    }), /selected signature binding must retain its actual original parameter and argument/);
  }

  const readBindingsAt = (dimension, maximum, originalStop) => {
    const session = open();
    const { ast: syntax } = OpenedProgram.checked(session.program);
    const actualFile = OpenedProgram.file(session.program, module).file;
    const actualCall = syntax.as.AsVariableDeclaration(markedOwner(syntax, actualFile)).Initializer;
    assert.equal(captureSingleModule(fixture.front, session.deps, session.program, module).kind, "ok");
    let reads = 0;
    const capture = captureWith(session, (call, info) => {
      if (call !== actualCall) return info;
      const { selection } = info;
      const native = selection.application.signatureTypeArguments;
      return { ...info, selection: { ...selection, application: { ...selection.application,
        signatureTypeArguments: new Proxy(native, { get(target, key, receiver) {
          if (key === "0") {
            reads += 1;
            if (originalStop !== undefined) throw originalStop;
          }
          return Reflect.get(target, key, receiver);
        } }),
      } } };
    }, { ...session.deps.navigationCapture, [dimension]: maximum });
    return { reads, capture };
  };
  for (const [dimension, firstRead] of [["maximumCapturedFactsPerModule", 257], ["maximumCapturedEdgesPerModule", 250]]) {
    const originalStop = new Error("the first actual checked binding read");
    const unread = readBindingsAt(dimension, firstRead - 1, originalStop);
    assert.equal(unread.reads, 0);
    assert.equal(unread.capture.kind, "refused");
    assert.deepEqual(unread.capture.diagnostics[0].arguments, [
      { kind: "text", value: `front.${dimension}` }, { kind: "number", value: firstRead - 1 },
    ]);
    assert.throws(() => readBindingsAt(dimension, firstRead, originalStop), error => error === originalStop);
  }
});
