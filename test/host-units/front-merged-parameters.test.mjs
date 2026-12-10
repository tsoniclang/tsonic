import assert from "node:assert/strict";
import { test } from "node:test";
import { captureSingleModule, identifySingleModule, primeCaptureReader, propertyRows, loadFrontFixture, observeSourceType, rawComponentPath, topLevelCallableEndEdges } from "./fixtures/front/checked-module.mjs";
import { checkedNativeArrayRecipes } from "./fixtures/front/native-array-recipe.mjs";

test("a reached interface accessor earns the same neutral recipe from either access arm", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { readType } = await import("../../packages/host/dist/ir-types/index.js");
  const fixture = await loadFrontFixture();
  const declarations = "interface Box { get value():true; set value(next:boolean); } ";
  for (const source of [
    "export function run(box:Box):true { return box.value; }",
    "export function run(box:Box,next:boolean):void { box.value=next; }",
  ]) {
    const input = analysisInput(fixture, "sdk-minimal", declarations + source, ["run"]);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
    const { modules, interfaceDescriptionOf, types } = captured.value;
    const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
    const [owner] = module.tree.statements.nodes;
    const [getter, setter] = owner.members.nodes;
    const ready = interfaceDescriptionOf(owner.tsonic.definition);
    assert.ok(ready);
    assert.deepEqual(ready.group.definitions, [owner.tsonic.definition]);
    assert.equal(getter.tsonic.body, null);
    assert.equal(setter.tsonic.body, null);
    const inventory = ready.recipe.inventory({ query: "membersOf", key: "exact checked interface receiver" });
    assert.equal(inventory.kind, "ok");
    const [property] = inventory.value.members;
    assert.equal(property.kind, "accessor");
    assert.deepEqual(property.readOrigins, [{ kind: "declared", declaration: getter.tsonic.definition }]);
    assert.deepEqual(property.writeOrigins, [{ kind: "declared", declaration: setter.tsonic.definition }]);
    const read = ready.recipe.member({ query: "memberTypeOf", key: "exact getter" }, 0, "read");
    const write = ready.recipe.member({ query: "memberTypeOf", key: "exact setter" }, 0, "write");
    assert.equal(read.kind, "ok");
    assert.equal(write.kind, "ok");
    assert.equal(read.value.access, "read");
    assert.equal(write.value.access, "write");
    const sourceType = readType(types, read.value.read);
    assert.deepEqual([sourceType.kind, sourceType.value.kind, sourceType.value.value], ["literal", "boolean", true]);
    assert.deepEqual(readType(types, write.value.write), { kind: "primitive", primitive: "bool" });
  }
});

async function selectedInterfaceMember(member, declarations, shared = "", interfaceName = "Box") {
  const fixture = await loadFrontFixture();
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const snapshot = fixture.projectSnapshot({ sourceFiles: {
    "main.ts": `export function observe<K,V>(receiver:${interfaceName}<readonly [K,V]>):boolean { receiver.${member}; return true; }`,
  }, libraries: [{ name: "lib.es5.d.ts", text: `${fixture.sdk.barebonesLibContent} ${shared}
    type Identity<X> = X; interface ${interfaceName}<T> { ${declarations} } interface ${interfaceName}<T> { marker:boolean; }` }] });
  const { deps, program, set } = fixture.openAndCapture(snapshot);
  const module = snapshot.entryPoint;
  const checked = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, module).file;
  const { ast } = checked;
  const { checker, typeShape } = checked.getSourceFileQueries(file);
  const [owner] = ast.statements(file);
  const [formal] = ast.parameters(owner);
  const receiver = checker.getTypeFromTypeNode(ast.typeNode(formal)).type;
  const [selected] = typeShape.getCallSignatures(propertyRows(typeShape, receiver).find(row => row.name === member).type);
  const original = selected.target;
  const declaration = checker.getSignatureDeclaration(original);
  assert.equal(checker.getSignatureDeclaration(selected) === declaration, true);
  const capture = (query, limits = deps.navigationCapture, shape = {}) => {
    const observed = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
      const queries = checked.getSourceFileQueries(sourceFile);
      return sourceFile === file ? { ...queries, checker: { ...queries.checker, ...query }, typeShape: { ...queries.typeShape, ...shape } } : queries;
    } }, OpenedProgram.table(program), set.modules.map(entry =>
      OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
    OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
    return captureSingleModule(fixture.front, { ...deps, navigationCapture: limits }, observed, module);
  };
  return { ast, checker, typeShape, receiver, original, selected, declaration, capture, limits: deps.navigationCapture };
}

function assertSelectedResultStop({ checker, capture, limits }, original, selected, unread, facts, edges) {
  const stop = new Error("original signature result reader stopped");
  const reads = [];
  const overrides = { acquireSourceType: observeSourceType(checker, request => {
    if (request.kind === "signature-return") {
      if (request.signature === selected) reads.push("selected");
      if (request.signature === original) { reads.push("original"); throw stop; }
    } else if (request.kind === "annotation" && unread.includes(request.node)) reads.push("annotation");
  }) };
  for (const [limit, exact] of [["maximumCapturedFactsPerModule", facts], ["maximumCapturedEdgesPerModule", edges]]) {
    const run = cap => {
      reads.length = 0;
      return capture(overrides, { ...limits, [limit]: cap });
    };
    primeCaptureReader(run, limits[limit], stop);
    const refused = run(exact - 1);
    assert.equal(refused.kind, "refused");
    assert.equal(refused.diagnostics.at(-1).code.name, "TSONIC_COMPILER_RESOURCE_LIMIT");
    assert.deepEqual(refused.diagnostics.at(-1).arguments, [
      { kind: "text", value: "front." + limit }, { kind: "number", value: exact - 1 },
    ]);
    assert.deepEqual(reads, []);
    assert.throws(() => run(exact), error => error === stop);
    assert.deepEqual(reads, ["original"]);
  }
}

test("the checked source barrier preserves a recursive merged application", async tester => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { membersOf, memberTypeOf } = await import("../../packages/host/dist/decls/index.js");
  const { pipelineWiring } = await import("../../packages/host/dist/pipeline/wiring.js");
  const input = analysisInput(fixture, "sdk-minimal",
    "interface Chain<T>{ next():Chain<string> } interface Chain<T>{flag:boolean} export type Ready=Chain<boolean>;");
  let reject = false;
  let backedges = 0;
  const capture = pipelineWiring.front.captureModules;
  tester.mock.method(pipelineWiring.front, "captureModules", (...arguments_) => {
    const result = capture(...arguments_);
    if (result.kind !== "ok") return result;
    for (const raw of result.value) if (raw.module === input.snapshot.entryPoint) {
      for (const row of raw.types.types) if (row.form.kind === "available" && row.form.value.kind === "merged-interface-backedge") {
        const target = raw.types.types[row.form.value.application];
        assert.equal(target.id < row.id, true);
        assert.equal(target.form.value.kind, "merged-interface-dependency");
        assert.equal(row.component === target.component, false);
        backedges += 1;
        if (reject) row.form = { ...row.form, value: { ...row.form.value, application: row.id } };
      }
    }
    return result;
  });
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
  const source = checked.value.modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [first, second, ready] = source.module.tree.statements.nodes;
  const definitions = [first.tsonic.definition, second.tsonic.definition];
  const group = checked.value.nominalOf(definitions[0]);
  assert.equal(group.kind, "merged-interface");
  assert.equal(group === checked.value.nominalOf(definitions[1]), true);
  assert.deepEqual(group.definitions, definitions);
  assert.deepEqual(group.slots.map(slot => slot.parameters),
    [[first.typeParameters.nodes[0].tsonic.definition, second.typeParameters.nodes[0].tsonic.definition]]);
  const { modules, types, typeWork, interfaceDescriptionOf, classDescriptionOf } = checked.value;
  const deps = { modules, types, typeWork, interfaceDescriptionOf, classDescriptionOf, typeExpansion: input.limits.instantiation.typeExpansion };
  const receiver = ready.type.tsonic.type.value;
  const answer = membersOf(deps, receiver).value;
  assert.equal(answer.kind, "ok");
  const member = answer.value.members.findIndex(row => row.key.kind === "text" && row.key.value === "next");
  assert.ok(member >= 0);
  const selected = memberTypeOf(deps, { receiver, member, access: "read" }).value;
  assert.equal(selected.kind, "ok");
  const callable = fixture.types.readType(types, selected.value.read);
  assert.equal(callable.kind, "callable");
  assert.equal(callable.calls.length, 1);
  const signature = fixture.types.readSignature(types, callable.calls[0]);
  const recursive = fixture.types.readType(types, signature.result);
  assert.equal(recursive.kind, "merged-interface");
  assert.deepEqual(recursive.definitions, definitions);
  assert.deepEqual(recursive.arguments.map(argument => fixture.types.readType(types, argument)), [{ kind: "string" }]);
  const applied = fixture.types.readType(types, receiver);
  assert.deepEqual(applied.arguments.map(argument => fixture.types.readType(types, argument)), [{ kind: "primitive", primitive: "bool" }]);
  assert.ok(backedges > 0);
  const originalCount = backedges;
  reject = true;
  const crossed = captureSourceBarrier(input);
  assert.equal(crossed.kind, "ok");
  assert.equal(backedges, 2 * originalCount);
  const crossedSource = crossed.value.modules.find(row => row.module.module === input.snapshot.entryPoint);
  const crossedReceiver = crossedSource.module.tree.statements.nodes[2].type.tsonic.type.value;
  assert.throws(() => memberTypeOf({ ...deps, modules: crossed.value.modules, types: crossed.value.types, typeWork: crossed.value.typeWork,
    interfaceDescriptionOf: crossed.value.interfaceDescriptionOf, classDescriptionOf: crossed.value.classDescriptionOf }, { receiver: crossedReceiver, member, access: "read" }),
  /a merged interface backedge must name its actual earlier application/u);
});

test("a mapped index value retains the actual different merged parameter group", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    interface Matrix<Item> { [index: number]: Item; }
    interface Matrix<Item> { marker: boolean; }
    interface Holder<Value> { selected: Matrix<Value>; }
    interface Holder<Value> { observed: Matrix<Value>[number]; crossed: Matrix<Value>[number]; }
    export type Answer = Holder<boolean>["observed"];
  `);
  const { snapshot } = input;
  const { deps, program, set } = fixture.openAndCapture(snapshot);
  const captured = captureSingleModule(fixture.front, deps, program, snapshot.entryPoint);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { types, tree, module } = captured.value;
  const [matrix, otherMatrix, holder, otherHolder] = tree.statements.nodes;
  const qualify = node => ({ module, node: node.id });
  const own = [matrix, otherMatrix].map(node => qualify(node.typeParameters.nodes[0]));
  const expected = [holder, otherHolder].map(node => qualify(node.typeParameters.nodes[0]));
  const authored = otherHolder.members.nodes.map(member => member.type);
  for (const annotation of authored) {
    const position = captured.value.annotations.find(row => row.node === annotation.id);
    assert.ok(position);
    const row = types.types[position.type];
    assert.deepEqual(row.authoredTypeNode, qualify(annotation));
    assert.equal(row.form.value.kind, "merged-slot-parameter");
    assert.deepEqual(row.form.value.declarations, expected);
    assert.notDeepEqual(row.form.value.declarations, own);
    assert.deepEqual(types.components[row.component].root, qualify(annotation));
  }
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, module).file;
  const original = checked.getSourceFileQueries(file);
  const numbered = OpenedProgram.syntax(program).get("/project/src/main.ts").outcome.numbering.nodes;
  const [first, second] = authored.map(node => numbered[node.id]);
  const firstAnswer = original.checker.getTypeFromTypeNode(first);
  const secondAnswer = original.checker.getTypeFromTypeNode(second);
  assert.equal(firstAnswer.type === secondAnswer.type && firstAnswer.indexedRead !== secondAnswer.indexedRead, true);
  assert.equal(firstAnswer.indexedRead.kind, "declared-index-read");
  assert.equal(firstAnswer.indexedRead.declaration === numbered[matrix.members.nodes[0].id], true);
  const crossed = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
    const selected = checked.getSourceFileQueries(sourceFile);
    if (sourceFile !== file) return selected;
    return { ...selected, checker: { ...selected.checker, acquireSourceType: observeSourceType(selected.checker, (request, answer) =>
      request.kind === "annotation" && request.node === first ? { ...answer, indexedRead: secondAnswer.indexedRead } : undefined) } };
  } }, OpenedProgram.table(program), set.modules.map(entry =>
    OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
  OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
  assert.throws(() => captureSingleModule(fixture.front, deps, crossed, module), /actual checked index signature and annotation/u);
  const programResult = analyzeHostProgram(input);
  assert.equal(programResult.kind, "ok", JSON.stringify(programResult.diagnostics));
});

test("the checked symbolic slot verifies against its own declared group, not its receiving interface", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    interface Matrix<Item> { [index: number]: Item; }
    interface Matrix<Item> { marker: boolean; }
    interface Holder<Value> { selected: Matrix<Value>; }
    interface Holder<Value> { other: boolean; }
    export type Use = Holder<boolean>;
  `);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
  const source = checked.value.modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [matrix, otherMatrix, holder, otherHolder] = source.module.tree.statements.nodes;
  const parameters = fragments => fragments.map(fragment => fragment.typeParameters.nodes[0].tsonic.definition);
  const description = checked.value.interfaceDescriptionOf(holder.tsonic.definition);
  assert.ok(description);
  const unit = { query: "memberTypeOf", key: [holder.tsonic.definition, "selected", "read"] };
  const inventory = description.recipe.inventory(unit);
  assert.equal(inventory.kind, "ok");
  const member = inventory.value.members.findIndex(row => row.key.kind === "text" && row.key.value === "selected");
  assert.ok(member >= 0);
  const properties = description.recipe.member(unit, member, "read");
  assert.equal(properties.kind, "ok");
  const table = fixture.types.viewTypes(checked.value.types);
  const application = table.terms[properties.value.read];
  assert.equal(application.kind, "merged-interface");
  const [position] = application.arguments;
  assert.deepEqual(table.terms[position], { kind: "merged-parameter", parameters: parameters([holder, otherHolder]) });
  const sourceGroup = checked.value.nominalOf(holder.tsonic.definition);
  assert.equal(sourceGroup === checked.value.nominalOf(otherHolder.tsonic.definition), true);
  assert.equal(sourceGroup.kind, "merged-interface");
  assert.notDeepEqual(sourceGroup.definitions, [matrix, otherMatrix].map(fragment => fragment.tsonic.definition));
});

test("unchanged selected signature arguments retain their actual foreign lexical slots", async () => {
  const fixture = await loadFrontFixture();
  const collection = fixture.moduleOf(fixture.packageOf("/checker"), "lib.es5.d.ts");
  const library = fixture.moduleOf(fixture.packageOf("/checker"), "lib.es2023.array.d.ts");
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": "export type Bound = Batch<boolean, string>;"
    + " function observeValues(batch: Bound): unknown { return batch.values; }"
    + " function observeEntries(batch: Bound): unknown { return batch.entries; }" }, libraries: [
    { name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent
      + "\ninterface Batch<K,V> { inspect(callback: (map: Batch<K,V>) => void): void; }" },
    { name: "lib.es2023.array.d.ts", text:
      "interface PairResult<A,B> { staticTag: boolean } interface TupleResult<T> { flag: boolean } "
      + "interface Batch<K,V> { values(): PairResult<V,K>; entries(): TupleResult<[K,V]>; set(value: V, key: K): void; }" },
  ] });
  const { captured } = fixture.captureModulesOf(snapshot);
  const foreign = captured.find(entry => entry.module === library).raw;
  const [pair, , batch] = foreign.tree.statements.nodes;
  const [method, entries, set] = batch.members.nodes;
  const source = node => ({ module: library, node: node.id });
  const receivers = pair.typeParameters.nodes;
  const binders = [batch.typeParameters.nodes[1], batch.typeParameters.nodes[0]];
  const args = method.type.typeArguments.nodes;
  let originalCount = 0;
  let changedCount = 0;
  let tuples = 0;
  for (const { raw } of captured) for (const signature of raw.types.signatures) {
    if (signature.target === null || signature.declaration?.module !== library) continue;
    if (signature.declaration.node === entries.id) {
      const row = raw.types.types[signature.result.value];
      const argument = row.form.value.arguments[0];
      const tuple = raw.types.types[argument.argument.value].form.value;
      assert.equal(row.authoredTypeNode, null);
      assert.equal(tuple.kind, "tuple");
      const values = tuple.elements.map(item => raw.types.types[item.type].form.value);
      if (values.every(value => value.kind === "parameter")) {
        tuples += 1;
        assert.deepEqual(argument.explicitTypeNode, source(entries.type.typeArguments.nodes[0]));
        assert.deepEqual(values.map(value => value.parameter), [...binders].reverse().map(source));
      } else assert.equal(argument.explicitTypeNode, null);
      continue;
    }
    if (signature.declaration.node !== method.id) continue;
    assert.equal(signature.result.kind, "available");
    const row = raw.types.types[signature.result.value];
    assert.equal(row.authoredTypeNode, null);
    assert.equal(row.form.value.kind, "declared");
    const selected = row.form.value.arguments;
    assert.deepEqual(selected.map(item => item.parameter), receivers.map(source));
    const values = selected.map(item => raw.types.types[item.argument.value].form.value);
    if (values.every(value => value.kind === "parameter")) {
      originalCount += 1;
      assert.deepEqual(values.map(value => value.parameter), binders.map(source));
      assert.deepEqual(selected.map(item => item.explicitTypeNode), args.map(source));
    } else {
      changedCount += 1;
      assert.deepEqual(values.map(value => value.scalar), ["string", "boolean"]);
      assert.deepEqual(selected.map(item => item.explicitTypeNode), [null, null]);
    }
  }
  assert.equal(originalCount > 0, true, "actual foreign unchanged selected signature");
  assert.equal(changedCount > 0, true, "actual instantiated changed signature opposite");
  assert.equal(tuples > 0, true, "actual unchanged selected tuple slots");
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { membersOf, memberTypeOf } = await import("../../packages/host/dist/decls/index.js");
  const input = { ...analysisInput(fixture, "sdk-minimal"), snapshot };
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok");
  const { types, typeWork, interfaceDescriptionOf, classDescriptionOf, modules } = checked.value;
  const deps = { types, typeWork, interfaceDescriptionOf, classDescriptionOf, modules, typeExpansion: input.limits.instantiation.typeExpansion };
  const nodeIn = (module, node) => modules.find(entry => entry.module.module === module).nodes[node];
  const original = modules.find(entry => entry.module.module === collection).module.tree.statements.nodes.find(node => node.name?.text === "Batch");
  const lexical = original.members.nodes[0].parameters.nodes[0].type.parameters.nodes[0].type;
  const receiver = lexical.tsonic.type.value;
  const answer = membersOf(deps, receiver).value;
  assert.equal(answer.kind, "ok");
  const member = answer.value.members.findIndex(row => row.key.kind === "text" && row.key.value === "set");
  assert.ok(member >= 0);
  const selectedMember = memberTypeOf(deps, { receiver, member, access: "read" }).value;
  assert.equal(selectedMember.kind, "ok");
  const methodType = fixture.types.readType(types, selectedMember.value.read);
  assert.equal(methodType.kind, "callable");
  assert.equal(methodType.calls.length, 1);
  const signature = fixture.types.readSignature(types, methodType.calls[0]);
  assert.equal(signature.declaration, nodeIn(library, set.id).tsonic.definition);
  assert.deepEqual(signature.parameters.map(formal => fixture.types.readType(types, formal.type)),
    [1, 0].map(index => ({ kind: "param", parameter: original.typeParameters.nodes[index].tsonic.definition })));
});

test("a forwarded second slot retains its own declaration in the neutral receiver recipe", async () => {
  const fixture = await loadFrontFixture();
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    export type Identity<T> = T;
    export interface Pair<K,V> { set(value: V, key: K): void; direct: Pair<K,V>; checkpoint: boolean; }
    export interface Pair<K,V> { wrapped: Pair<K,Identity<V>>; }
  ` }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const { program, deps } = fixture.openAndCapture(snapshot);
  const module = snapshot.entryPoint;
  const file = OpenedProgram.file(program, module).file;
  const { ast, checker } = OpenedProgram.checked(program).getSourceFileQueries(file);
  const [first, second] = ast.children(file).filter(node => ast.kindName(node) === "KindInterfaceDeclaration");
  const [direct] = ast.children(first).filter(node => ast.kindName(node) === "KindPropertySignature");
  const [wrapped] = ast.children(second).filter(node => ast.kindName(node) === "KindPropertySignature");
  const original = checker.getTypeFromTypeNode(ast.typeNode(direct));
  const opposite = checker.getTypeFromTypeNode(ast.typeNode(wrapped));
  assert.equal(original !== undefined && original.type === opposite?.type, true, "the whole native receiver is genuinely shared");
  const captured = captureSingleModule(fixture.front, deps, program, module);
  assert.equal(captured.kind, "ok");
  const raw = captured.value;
  const numbering = OpenedProgram.syntax(program).get("/project/src/main.ts").outcome.numbering.ids;
  for (const [property, owner] of [[direct, first], [wrapped, second]]) {
    const type = raw.annotations.find(row => row.node === numbering.get(ast.typeNode(property))).type;
    const recipe = raw.types.types[type].form.value;
    assert.equal(recipe.kind, "merged-interface-dependency");
    assert.equal(recipe.arguments.length, 2);
    assert.deepEqual(recipe.arguments.map(id => raw.types.types[id].form.value), ast.typeParameters(owner).map(node => ({
      kind: "parameter", parameter: { module, node: numbering.get(node) }, constraint: null, default: null,
    })));
  }
});

test("a recursively re-entered merged interface retains its changed argument and complete owning group", async () => {
  const fixture = await loadFrontFixture();
  const source = "export interface Chain<Item> { next: Chain<string>; }"
    + " export interface Chain<Item> { status: boolean; }"
    + " export type Ready = Chain<boolean>; export type Independent = Chain<string>;";
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { deps, program } = fixture.openAndCapture(snapshot);
  const module = snapshot.entryPoint;
  const result = captureSingleModule(fixture.front, deps, program, module);
  assert.equal(result.kind, "ok");
  const raw = result.value;
  const [first, second, ready, independent] = raw.tree.statements.nodes;
  const qualified = node => ({ module, node: node.id });
  const [firstProperty] = first.members.nodes;
  const applicationOf = annotation => raw.types.types[raw.annotations.find(row => row.node === annotation.id).type];
  const group = applicationOf(ready.type).form.value.group;
  const descriptions = raw.types.interfaceDescriptions.filter(row => row.group === group);
  assert.equal(descriptions.length, 1);
  const shape = raw.types.types[descriptions[0].shape];
  assert.equal(shape.form.value.kind, "structure");
  const next = raw.types.members[shape.form.value.inventory].members.find(row => row.name === "next");
  const reached = raw.types.types[next.read.value];
  assert.equal(reached.form.value.kind === "merged-interface-dependency" || reached.form.value.kind === "merged-interface-backedge", true);
  const selected = reached.form.value.kind === "merged-interface-dependency" ? reached : raw.types.types[reached.form.value.application];
  for (const [row, scalar] of [[applicationOf(ready.type), "boolean"], [applicationOf(independent.type), "string"],
    [applicationOf(firstProperty.type), "string"], [selected, "string"]]) {
    const form = row.form.value;
    const position = raw.types.components[row.component];
    assert.equal(form.kind, "merged-interface-dependency");
    assert.equal(form.group === group, true);
    assert.equal(raw.types.interfaceGroups[form.group.ordinal] === form.group, true);
    assert.deepEqual(form.group.evidence.declarations, [qualified(first), qualified(second)]);
    assert.equal(form.arguments.length, 1);
    const [argument] = form.arguments;
    assert.equal(form.group.evidence.slots[0].scope, "local");
    assert.deepEqual(form.group.evidence.slots[0].parameters, [qualified(first.typeParameters.nodes[0]), qualified(second.typeParameters.nodes[0])]);
    const captured = raw.types.types[argument];
    assert.deepEqual(captured.form, { kind: "available", value: { kind: "scalar", scalar } });
    assert.deepEqual(raw.types.components[captured.component].path,
      { prefix: position.path === null ? null : position.id, step: { kind: "argument-place", index: 0 } });
  }
  assert.equal(applicationOf(ready.type).id !== applicationOf(independent.type).id, true);
});

test("nested native arguments retain the actual merged slot without assigning either authored parameter", async () => {
  const fixture = await loadFrontFixture();
  const library = "lib.es5.d.ts";
  const source = fixture.sdk.barebonesLibContent + "\ninterface Holder<Item> { readonly slot: Item; }"
    + " interface Chain<T> { turn(): Chain<Holder<T | number>>; } interface Chain<T> { readonly count: boolean; }";
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": "export type Root = Chain<string>;" },
    libraries: [{ name: library, text: source }] });
  const { deps, program } = fixture.openAndCapture(snapshot);
  const result = captureSingleModule(fixture.front, deps, program, snapshot.entryPoint);
  assert.equal(result.kind, "ok");
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const module = fixture.moduleOf(fixture.packageOf("/checker"), library);
  const file = OpenedProgram.file(program, module).file;
  const { ast } = OpenedProgram.checked(program);
  const numbering = OpenedProgram.syntax(program).get("/checker/" + library).outcome.numbering;
  const chain = ast.children(file).filter(node => ast.kindName(node) === "KindInterfaceDeclaration"
    && ast.text(ast.name(node)) === "Chain");
  const declarations = chain.map(node => ({ module, node: numbering.ids.get(ast.typeParameters(node)[0]) }));
  assert.equal(declarations.length, 2);
  assert.notEqual(declarations[0].node, declarations[1].node);
  const { types } = result.value;
  const rows = types.types.filter(row => row.form.value?.kind === "merged-slot-parameter");
  assert.ok(rows.length > 0);
  for (const row of rows) {
    assert.equal(row.authoredTypeNode, null);
    assert.deepEqual(row.form.value.declarations, declarations);
    assert.deepEqual(rawComponentPath(types.components, types.components[row.component]).map(step => step.kind),
      ["result", "argument-place", "argument-place", "union-member"]);
  }
});

test("a selected declared signature result retains its native tuple argument without claiming authored syntax", async () => {
  const fixture = await loadFrontFixture();
  const source = "export interface Result<Slot> { readonly slot: Slot; }"
    + " export interface Chain<Item> { entries(): Result<[number, Item]>; }"
    + " export interface Chain<Item> { status: boolean; } export type Ready = Chain<string>;"
    + " function observe(value: Ready): unknown { return value.entries; }";
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { deps, program } = fixture.openAndCapture(snapshot);
  const result = captureSingleModule(fixture.front, deps, program, snapshot.entryPoint);
  assert.equal(result.kind, "ok");
  const { types } = result.value;
  const methodUse = result.value.tree.statements.nodes.at(-1).body.statements.nodes[0].expression;
  const selected = types.types.find(row => row.form.value?.kind === "tuple" && row.authoredTypeNode === null
    && types.components[row.component].root.node === methodUse.id && types.components[row.component].root.module === snapshot.entryPoint
    && types.components[types.components[row.component].path?.prefix]?.path?.step.kind === "result"
    && types.components[row.component].path?.step.kind === "argument-place"
    && types.types[row.form.value.elements[1]?.type]?.form.value?.scalar === "string");
  assert.ok(selected);
  assert.equal(selected.form.value.readonly, false);
  assert.deepEqual(selected.form.value.elements.map(slot => [slot.kind, types.types[slot.type].form.value.scalar]),
    [["required", "number"], ["required", "string"]]);
  for (const [index, slot] of selected.form.value.elements.entries())
    assert.deepEqual(types.components[slot.component].path, { prefix: selected.component, step: { kind: "tuple-element", index } });
});

test("captured constraints retain each merged interface fragment's actual type parameter declaration", async () => {
  assert.equal(process.env.TSONIC_TEST_ADMISSION !== undefined, true);
  const fixture = await loadFrontFixture();
  const libraries = [
    { name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent +
      "\ninterface Array<T> { first<S extends T>(input: S): S; }\ndeclare var items: Array<boolean>;\n" },
    { name: "lib.es2023.array.d.ts", text: "interface Array<T> { second<S extends T>(input: S): S; }\n" },
  ];
  const snapshot = fixture.projectSnapshot({ sourceFiles: {
    "main.ts": "export type Selected = typeof items; function chooseFirst():unknown { return items.first; }"
      + " function chooseSecond():unknown { return items.second; }",
  }, libraries });
  const { captured, deps, opened } = fixture.captureModulesOf(snapshot);
  const { program } = opened;
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(program);
  const groups = [];
  const selected = [];
  for (const [index, library] of libraries.entries()) {
    const moduleId = fixture.moduleOf(fixture.packageOf("/checker"), library.name);
    const { module, raw, definitions } = captured.find(entry => entry.module === moduleId);
    const methodName = index === 0 ? "first" : "second";
    const syntax = raw.tree.statements.nodes.find(node => node.kind === "InterfaceDeclaration"
      && node.members.nodes.some(member => member.name?.text === methodName));
    const parameter = syntax.typeParameters.nodes[0];
    const constraint = syntax.members.nodes[0].typeParameters.nodes[0].constraint;
    const numbering = OpenedProgram.syntax(program).get("/checker/" + library.name).outcome.numbering;
    const checker = checked.getSourceFileQueries(OpenedProgram.file(program, module).file).checker;
    const source = numbering.nodes[constraint.id];
    const symbol = checker.getTypeSymbol(checker.getTypeFromTypeNode(source).type);
    const group = checker.getSymbolDeclarations(symbol);
    assert.equal(group.length, 3, "the test exercises a native merged parameter, not two independent symbols");
    assert.equal(group.includes(numbering.nodes[parameter.id]), true);
    groups.push(group);
    const rows = captured.flatMap(entry => entry.raw.types.types).filter(type =>
      type.authoredTypeNode?.module === module && type.authoredTypeNode.node === constraint.id);
    assert.ok(rows.length > 1, "the actual cross-module type graph captures the original constraint too");
    const definition = definitions.rows.find(row => row.node === parameter.id);
    assert.equal(definition?.kind, "TypeParameter");
    for (const row of rows) {
      assert.deepEqual(row.form, { kind: "available", value: { kind: "parameter",
        parameter: { module, node: parameter.id }, constraint: null, default: null } });
      assert.equal(deps.definitionOf(row.form.value.parameter), definition.definition);
    }
    selected.push(definition.definition);
  }
  assert.equal(groups[0].every(declaration => groups[1].includes(declaration)), true, "both checkers retain the same genuine merged group");
  assert.notEqual(selected[0], selected[1], "the checker merge must not collapse the authored F1 identities");
  const main = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const raw = captured.find(entry => entry.module === main).raw;
  const imported = raw.types.types.filter(row => row.authoredTypeNode !== null && row.authoredTypeNode.module !== main
    && row.form.kind === "available" && row.form.value.kind === "parameter"
    && selected.includes(deps.definitionOf(row.form.value.parameter)));
  assert.ok(imported.length >= 2, "the same capture needs the merged owner index for more than one use");
  const declarations = new Set(groups[0]);
  const reads = [];
  const observed = OpenedProgram.create({ ...checked, ast: { ...checked.ast, parent(node) {
    if (declarations.has(node)) reads.push(node);
    return checked.ast.parent(node);
  } } }, OpenedProgram.table(program), OpenedProgram.modules(program).modules.map(entry =>
    OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
  OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
  const repeated = captureSingleModule(fixture.front, opened.deps, observed, main);
  assert.equal(repeated.kind, "ok");
  assert.equal(reads.length, declarations.size, "one owner-index read per actual merged declaration, not per use");
  assert.equal(new Set(reads).size, declarations.size);
});

test("signature formals select the original merged interface fragment without turning the projection into an authored type view", async () => {
  assert.ok(process.env.TSONIC_TEST_ADMISSION);
  const fixture = await loadFrontFixture();
  const libraries = [
    { name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent
      + "\ninterface Array<T> { first(value: T): boolean; }\n" },
    { name: "lib.es2023.array.d.ts", text: "interface Array<T> { second(value: T): boolean; }\n" },
  ];
  const snapshot = fixture.projectSnapshot({ sourceFiles: {
    "main.ts": "export type Environment = typeof globalThis; export type Selected = Array<boolean>;"
      + " function chooseFirst(values:Array<boolean>):unknown { return values.first; }"
      + " function chooseSecond(values:Array<boolean>):unknown { return values.second; }",
  }, libraries });
  const { captured, opened } = fixture.captureModulesOf(snapshot);
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(opened.program);
  const selected = [];
  for (const [index, library] of libraries.entries()) {
    const owner = fixture.moduleOf(fixture.packageOf("/checker"), library.name);
    const raw = captured.find(entry => entry.module === owner).raw;
    const name = index === 0 ? "first" : "second";
    const fragment = raw.tree.statements.nodes.find(node => node.kind === "InterfaceDeclaration"
      && node.members.nodes.some(member => member.name?.text === name));
    const member = fragment.members.nodes.find(node => node.name?.text === name);
    const parameter = { module: owner, node: fragment.typeParameters.nodes[0].id };
    const declaration = { module: owner, node: member.id };
    const file = OpenedProgram.file(opened.program, owner).file;
    const checker = checked.getSourceFileQueries(file).checker;
    const typeShape = checked.getSourceFileQueries(file).typeShape;
    const numbered = OpenedProgram.syntax(opened.program).get("/checker/" + library.name).outcome.numbering;
    const method = numbered.nodes[member.id];
    const signature = checker.getSignatureFromDeclaration(method);
    const [formal] = typeShape.getSignatureParameterInfos(signature);
    const annotation = checked.ast.typeNode(formal.declaration);
    assert.equal(formal.declaration === numbered.nodes[member.parameters.nodes[0].id], true);
    assert.equal(checker.getTypeFromTypeNode(annotation).type === formal.type, true);
    const symbol = checker.getTypeSymbol(formal.type);
    assert.equal(checker.getSymbolAtLocation(checked.ast.as.AsTypeReferenceNode(annotation).TypeName) === symbol, true);
    assert.equal(checker.getSymbolDeclarations(symbol).length, 3);

    const slots = captured.flatMap(entry => entry.raw.types.signatures.flatMap(row =>
      row.declaration?.module === declaration.module && row.declaration.node === declaration.node
        ? [{ module: entry.module, signature: row, type: entry.raw.types.types[row.parameters[0].type], components: entry.raw.types.components }] : []));
    const originals = slots.filter(slot => slot.signature.target === null);
    assert.ok(originals.length > 0);
    for (const { type } of originals) {
      assert.equal(type.authoredTypeNode, null);
      assert.deepEqual(type.form, { kind: "available", value: { kind: "parameter", parameter, constraint: null, default: null } });
    }
    const project = captured.find(entry => entry.module === snapshot.entryPoint).raw;
    const methodUse = project.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration"
      && node.name.text === (index === 0 ? "chooseFirst" : "chooseSecond")).body.statements.nodes[0].expression;
    const applied = slots.filter(slot => slot.signature.target !== null && slot.module === project.module
      && slot.components[slot.type.component].root.node === methodUse.id && slot.components[slot.type.component].root.module === project.module);
    assert.ok(applied.length > 0);
    for (const { type } of applied) {
      assert.equal(type.authoredTypeNode, null);
      assert.deepEqual(type.form, { kind: "available", value: { kind: "scalar", scalar: "boolean" } });
    }
    selected.push(parameter);
  }
  assert.notDeepEqual(selected[0], selected[1]);
});

test("applied method formals follow the authored receiver argument even when native signatures are shared", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { membersOf, memberTypeOf } = await import("../../packages/host/dist/decls/index.js");
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    export interface Box<T> { first(value: T): boolean; loop(value: T): Box<T>; left: Box<T>; }
    export interface Box<T> { right: Box<T>; again: Box<T>; }
    export interface AliasHost<T> {}
    export interface AliasHost<T> { aliased: Alias<T>; }
    export interface AliasTarget<V> { first(value: V): boolean; }
    export interface AliasTarget<V> {}
    export type Alias<U> = AliasTarget<U>;
  ` }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { captured, opened } = fixture.captureModulesOf(snapshot);
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const { raw } = captured.find(entry => entry.module === module);
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(opened.program);
  const { checker, typeShape } = checked.getSourceFileQueries(OpenedProgram.file(opened.program, module).file);
  const numbered = OpenedProgram.syntax(opened.program).get("/project/src/main.ts").outcome.numbering;
  const [left, right, , aliasHost, aliasTarget] = raw.tree.statements.nodes;
  const original = checker.getSignatureFromDeclaration(numbered.nodes[left.members.nodes[0].id]);
  const aliasOriginal = checker.getSignatureFromDeclaration(numbered.nodes[aliasTarget.members.nodes[0].id]);
  const input = { ...analysisInput(fixture, "sdk-minimal"), snapshot };
  const result = captureSourceBarrier(input);
  assert.equal(result.kind, "ok");
  const { modules, types, typeWork, interfaceDescriptionOf, classDescriptionOf } = result.value;
  const nodes = modules.find(entry => entry.module.module === module).nodes;
  const deps = { modules, types, typeWork, interfaceDescriptionOf, classDescriptionOf, typeExpansion: input.limits.instantiation.typeExpansion };
  const typeOf = type => fixture.types.readType(types, type);
  const signatureOf = signature => fixture.types.readSignature(types, signature);
  const readMember = (receiver, name) => {
    const inventory = membersOf(deps, receiver).value;
    assert.equal(inventory.kind, "ok");
    const member = inventory.value.members.findIndex(row => row.key.kind === "text" && row.key.value === name);
    assert.ok(member >= 0);
    const selected = memberTypeOf(deps, { receiver, member, access: "read-write" }).value;
    assert.equal(selected.kind, "ok");
    return selected.value;
  };
  const methodOf = (receiver, name) => {
    const method = typeOf(readMember(receiver, name).read);
    assert.equal(method.kind, "callable");
    assert.equal(method.calls.length, 1);
    return signatureOf(method.calls[0]);
  };
  const capturedRows = [];
  const native = [];
  for (const [fragment, name] of [[left, "left"], [right, "right"], [right, "again"], [aliasHost, "aliased"]]) {
    const property = fragment.members.nodes.find(member => member.name.text === name);
    const syntax = checked.ast.typeNode(numbered.nodes[property.id]);
    const argument = checked.ast.as.AsTypeReferenceNode(syntax).TypeArguments.Nodes[0];
    const receiver = checker.getTypeFromTypeNode(syntax).type;
    const selected = propertyRows(typeShape, receiver).find(entry => entry.name === "first");
    const [signature] = typeShape.getCallSignatures(selected.type);
    assert.equal(signature.target === (fragment === aliasHost ? aliasOriginal : original), true);
    assert.equal(typeShape.getSignatureParameterInfos(signature)[0].type === checker.getTypeFromTypeNode(argument).type, true);
    native.push({ receiver, signature });
    const checkedType = nodes[property.type.id].tsonic;
    const checkedReceiver = checkedType.type.value;
    const parameter = nodes[fragment.typeParameters.nodes[0].id].tsonic.definition;
    if (fragment === aliasHost) {
      const applied = typeOf(checkedReceiver);
      const alias = nodes[raw.tree.statements.nodes.at(-1).id];
      assert.deepEqual(checkedType.referencedDefinitions, [alias.tsonic.definition]);
      assert.equal(applied.kind, "merged-interface");
      assert.equal(applied.definitions[0], nodes[aliasTarget.id].tsonic.definition);
      assert.deepEqual(applied.arguments.map(typeOf), [{ kind: "param", parameter }]);
    }
    const row = methodOf(checkedReceiver, "first");
    assert.deepEqual(typeOf(row.parameters[0].type), { kind: "param", parameter });
    capturedRows.push(row);
    if (fragment !== aliasHost) {
      assert.equal(propertyRows(typeShape, receiver).find(entry => entry.name === "left").type === receiver, true);
      assert.deepEqual(readMember(checkedReceiver, "left"), { access: "read-write", read: checkedReceiver, write: checkedReceiver });

      const [nativeLoop] = typeShape.getCallSignatures(propertyRows(typeShape, receiver).find(entry => entry.name === "loop").type);
      assert.equal(checker.getReturnTypeOfSignature(nativeLoop)?.type === receiver, true);
      const loopSignature = methodOf(checkedReceiver, "loop");
      assert.deepEqual(typeOf(loopSignature.parameters[0].type), { kind: "param", parameter });
      assert.equal(loopSignature.result, checkedReceiver);
      assert.equal(methodOf(loopSignature.result, "loop").id, loopSignature.id);
    }
  }
  assert.equal(native[0].receiver === native[1].receiver, true);
  assert.equal(native[0].signature === native[1].signature, true);
  assert.equal(native[1].signature === native[2].signature, true);
  assert.notEqual(capturedRows[0].id, capturedRows[1].id);
  assert.equal(capturedRows[1].id, capturedRows[2].id);
  assert.equal(capturedRows[0].declaration, capturedRows[1].declaration);
  assert.notEqual(capturedRows[1].declaration, capturedRows[3].declaration);
});

test("an unproved alias chain cannot borrow another applied formal's declaration", async () => {
  const fixture = await loadFrontFixture();
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    export interface Box<T> { first(value: T): boolean; }
    export interface Box<T> {}
    export type Direct<U> = Box<U>;
    export type Indirect<U> = Direct<U>;
    export interface Inputs<T> {}
    export interface Inputs<T> { direct: Direct<T>; unproved: Indirect<T>; }
  ` }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { captured } = fixture.captureModulesOf(snapshot);
  const { raw } = captured.find(entry => entry.module === snapshot.entryPoint);
  const [first, second] = raw.tree.statements.nodes.filter(node => node.kind === "InterfaceDeclaration" && node.name.text === "Inputs");
  const [direct, unproved] = second.members.nodes;
  const argumentOf = property => {
    const row = raw.types.types[raw.annotations.find(annotation => annotation.node === property.type.id).type];
    assert.equal(row.form.value.kind, "merged-interface-dependency");
    assert.equal(row.form.value.arguments.length, 1);
    return raw.types.types[row.form.value.arguments[0]];
  };
  const parameter = fragment => ({ module: raw.module, node: fragment.typeParameters.nodes[0].id });
  assert.deepEqual(argumentOf(direct).form, { kind: "available", value: {
    kind: "parameter", parameter: parameter(second), constraint: null, default: null,
  } });
  const deferred = argumentOf(unproved);
  assert.equal(deferred.authoredTypeNode, null);
  assert.deepEqual(deferred.form, { kind: "available", value: {
    kind: "merged-slot-parameter", declarations: [parameter(first), parameter(second)],
  } });
});

for (const nested of ["(Box<T>)", "Identity<Box<T>>", "Box<Identity<T>>"]) {
  test(`same-pointer ${nested} cannot borrow a qualified recursive receiver`, async () => {
    const fixture = await loadFrontFixture();
    const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
    const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
      export type Identity<X> = X;
      export interface Box<T> { first(value: T): boolean; direct: Box<T>; checkpoint: boolean; }
      export interface Box<T> { unproved: ${nested}; tail: boolean; }
    ` }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
    const { deps, program, set } = fixture.openAndCapture(snapshot);
    const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
    const file = OpenedProgram.file(program, module).file;
    const checked = OpenedProgram.checked(program);
    const { ast } = checked;
    const { checker, typeShape } = checked.getSourceFileQueries(file);
    const [first, second] = ast.children(file).filter(node => ast.kindName(node) === "KindInterfaceDeclaration");
    const firstProperties = ast.children(first).filter(node => ast.kindName(node) === "KindPropertySignature");
    const [direct] = firstProperties.map(node => ast.typeNode(node));
    const [unproved, tail] = ast.children(second).filter(node => ast.kindName(node) === "KindPropertySignature")
      .map(node => ast.typeNode(node));
    const receiver = checker.getTypeFromTypeNode(direct).type;
    assert.equal(checker.getTypeFromTypeNode(unproved).type === receiver, true, nested);
    const actual = propertyRows(typeShape, receiver);
    assert.equal(actual.find(entry => entry.name === "direct").type === receiver, true, nested);
    assert.equal(actual.find(entry => entry.name === "unproved").type === receiver, true, nested);
    let reachedLater = false;
    const observed = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
      const views = checked.getSourceFileQueries(sourceFile);
      if (sourceFile !== file) return views;
      return { ...views, checker: { ...checker, acquireSourceType(request, admit) {
        if (request.kind === "annotation" && request.node === tail) reachedLater = true;
        return checker.acquireSourceType(request, admit);
      } } };
    } }, OpenedProgram.table(program), set.modules.map(entry =>
      OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
    OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
    const run = () => captureSingleModule(fixture.front, deps, observed, module);
    const result = run();
    assert.equal(result.kind, "ok");
    const raw = result.value;
    const numbering = OpenedProgram.syntax(observed).get("/project/src/main.ts").outcome.numbering;
    const typeOf = syntax => raw.types.types[raw.annotations.find(row => row.node === numbering.ids.get(syntax)).type].form.value;
    const proved = typeOf(direct);
    const wrapped = typeOf(unproved);
    assert.equal(proved.kind, "merged-interface-dependency");
    assert.equal(wrapped.kind, "merged-interface-dependency");
    assert.strictEqual(proved.group, wrapped.group);
    const parameters = [first, second].map(fragment => ({ module, node: numbering.ids.get(ast.typeParameters(fragment)[0]) }));
    assert.deepEqual(raw.types.types[proved.arguments[0]].form.value,
      { kind: "parameter", parameter: parameters[0], constraint: null, default: null });
    const retained = raw.types.types[wrapped.arguments[0]];
    if (nested === "Box<Identity<T>>" || nested === "(Box<T>)") {
      assert.deepEqual(retained.form.value, { kind: "parameter", parameter: parameters[1], constraint: null, default: null });
    } else {
      assert.equal(retained.authoredTypeNode, null);
      assert.deepEqual(retained.form.value, { kind: "merged-slot-parameter", declarations: parameters });
    }
    assert.equal(reachedLater, true);
  });
}

test("recursive receiver admission preserves the actual source-reader stop before later syntax", async () => {
  const fixture = await loadFrontFixture();
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    export interface Box<T> { first(value: T): boolean; direct: Box<T>; checkpoint: boolean; }
    export interface Box<T> { recursive: Box<T>; tail: boolean; }
  ` }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { deps, program, set } = fixture.openAndCapture(snapshot);
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const file = OpenedProgram.file(program, module).file;
  const checked = OpenedProgram.checked(program);
  const { ast } = checked;
  const { checker, typeShape } = checked.getSourceFileQueries(file);
  const [left, right] = ast.children(file).filter(node => ast.kindName(node) === "KindInterfaceDeclaration");
  const direct = ast.typeNode(ast.children(left).find(node => ast.kindName(node) === "KindPropertySignature"));
  const [recursive, tail] = ast.children(right).filter(node => ast.kindName(node) === "KindPropertySignature").map(node => ast.typeNode(node));
  const receiver = checker.getTypeFromTypeNode(direct).type;
  assert.equal(checker.getTypeFromTypeNode(recursive).type === receiver, true);
  assert.equal(propertyRows(typeShape, receiver).find(entry => entry.name === "recursive").type === receiver, true);
  const stop = new Error("actual recursive source reader stopped");
  let stopAtRecursive = true;
  let reachedLater = false;
  let attempts = 0;
  let acquired = 0;
  const observed = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
    const views = checked.getSourceFileQueries(sourceFile);
    if (sourceFile !== file) return views;
    return { ...views, typeShape: { ...typeShape, acquireInterfaceApplication(type, target, admit) {
      const result = typeShape.acquireInterfaceApplication(type, target, admit);
      if (type === receiver && result.kind === "complete") {
        assert.equal(result.value.nativeArrayReadonly, null);
        acquired += 1;
      }
      return result;
    }, acquireNativeArrayType(type, admit) {
      assert.equal(type === receiver, false, "the completed negative application is not reopened");
      return typeShape.acquireNativeArrayType(type, admit);
    } }, checker: { ...checker, acquireSourceType(request, admit) {
      if (request.kind === "annotation" && request.node === tail) reachedLater = true;
      const acquired = checker.acquireSourceType(request, admit);
      if (request.kind === "annotation" && request.node === recursive && acquired.kind === "complete") {
        assert.equal(acquired.value.type === receiver, true);
        attempts += 1;
        if (stopAtRecursive) throw stop;
      }
      return acquired;
    } } };
  } }, OpenedProgram.table(program), set.modules.map(entry =>
    OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
  OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
  for (const [limit, exact] of [["maximumCapturedFactsPerModule", 173], ["maximumCapturedEdgesPerModule", 233]]) {
    const captureAt = maximum => captureSingleModule(fixture.front, { ...deps,
      navigationCapture: { ...deps.navigationCapture, [limit]: maximum } }, observed, module);
    primeCaptureReader(captureAt, deps.navigationCapture[limit], stop);
    attempts = 0;
    const refused = captureAt(exact - 1);
    assert.equal(refused.kind, "refused");
    assert.equal(refused.diagnostics.at(-1).code.name, "TSONIC_COMPILER_RESOURCE_LIMIT");
    assert.deepEqual(refused.diagnostics.at(-1).arguments, [
      { kind: "text", value: "front." + limit }, { kind: "number", value: exact - 1 },
    ]);
    assert.equal(attempts, 0);
    assert.throws(() => captureAt(exact), error => error === stop);
    assert.equal(attempts, 1);
    assert.equal(reachedLater, false);
  }
  stopAtRecursive = false;
  acquired = 0;
  const full = captureSingleModule(fixture.front, deps, observed, module);
  assert.equal(full.kind, "ok");
  assert.equal(acquired, 1);
  assert.equal(reachedLater, true);
});

test("a direct optional callback keeps the selected receiver binder in each qualified applied signature", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { membersOf, memberTypeOf } = await import("../../packages/host/dist/decls/index.js");
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    export interface Box<T> { sort(compareFn?: (a: T, b: T) => boolean): boolean; left: Box<T>; }
    export interface Box<T> { right: Box<T>; }
  ` }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { captured, opened } = fixture.captureModulesOf(snapshot);
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const { raw } = captured.find(entry => entry.module === module);
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const { ast, getSourceFileQueries } = OpenedProgram.checked(opened.program);
  const { checker, typeShape } = getSourceFileQueries(OpenedProgram.file(opened.program, module).file);
  const numbered = OpenedProgram.syntax(opened.program).get("/project/src/main.ts").outcome.numbering;
  const [left, right] = raw.tree.statements.nodes;
  const originalMethod = checker.getSignatureFromDeclaration(numbered.nodes[left.members.nodes[0].id]);
  const formal = typeShape.getSignatureParameterInfos(originalMethod)[0];
  const originalSyntax = ast.typeNode(formal.declaration);
  const originalCallback = checker.getSignatureFromDeclaration(originalSyntax);
  const originalType = checker.getTypeFromTypeNode(originalSyntax).type;
  assert.equal(typeShape.getUnionOrIntersectionTypes(formal.type).includes(originalType), true);
  const input = { ...analysisInput(fixture, "sdk-minimal"), snapshot };
  const capturedSource = captureSourceBarrier(input);
  assert.equal(capturedSource.kind, "ok", JSON.stringify(capturedSource.diagnostics));
  const { modules, types, typeWork, interfaceDescriptionOf, classDescriptionOf } = capturedSource.value;
  const { nodes } = modules.find(row => row.module.module === module);
  const deps = { modules, types, typeWork, interfaceDescriptionOf, classDescriptionOf, typeExpansion: input.limits.instantiation.typeExpansion };
  const typeOf = type => fixture.types.readType(types, type);
  const signatureOf = signature => fixture.types.readSignature(types, signature);
  const callbackOf = selected => {
    assert.equal(selected.parameters.length, 1);
    assert.equal(selected.parameters[0].acceptsOmission, true);
    const optional = typeOf(selected.parameters[0].type);
    assert.equal(optional.kind, "optional");
    const callable = typeOf(optional.value);
    assert.equal(callable.kind, "callable");
    assert.equal(callable.calls.length, 1);
    return signatureOf(callable.calls[0]);
  };
  const original = signatureOf(nodes[left.members.nodes[0].id].tsonic.signatures[0].signature);
  const originalRow = callbackOf(original);
  const originalBinder = nodes[left.typeParameters.nodes[0].id].tsonic.definition;
  const native = [];
  const checkedRows = [];
  for (const [fragment, name] of [[left, "left"], [right, "right"]]) {
    const property = fragment.members.nodes.find(member => member.name.text === name);
    const syntax = ast.typeNode(numbered.nodes[property.id]);
    const receiver = checker.getTypeFromTypeNode(syntax).type;
    const methodType = propertyRows(typeShape, receiver).find(entry => entry.name === "sort").type;
    const [method] = typeShape.getCallSignatures(methodType);
    const selected = typeShape.getSignatureParameterInfos(method)[0];
    const selectedType = typeShape.getUnionOrIntersectionTypes(selected.type).find(arm => !typeShape.isNullish(arm));
    const [callback] = typeShape.getCallSignatures(selectedType);
    assert.equal(method.target === originalMethod && selected.declaration === formal.declaration, true);
    assert.equal(selectedType === originalType, false);
    assert.equal(typeShape.getTypeReferenceTarget(selectedType) === originalType && callback.target === originalCallback, true);
    assert.equal(callback.derivation.kind === "member" && callback.derivation.owner === selectedType, true);
    native.push({ receiver, callback });

    const checkedReceiver = nodes[property.type.id].tsonic.type.value;
    const inventory = membersOf(deps, checkedReceiver).value;
    assert.equal(inventory.kind, "ok");
    const member = inventory.value.members.findIndex(row => row.key.kind === "text" && row.key.value === "sort");
    assert.ok(member >= 0);
    const value = memberTypeOf(deps, { receiver: checkedReceiver, member, access: "read" }).value;
    assert.equal(value.kind, "ok");
    const callable = typeOf(value.value.read);
    assert.equal(callable.kind, "callable");
    assert.equal(callable.calls.length, 1);
    const selectedMethod = signatureOf(callable.calls[0]);
    assert.equal(selectedMethod.declaration, original.declaration);
    const selectedRow = callbackOf(selectedMethod);
    assert.deepEqual(selectedRow.owner, originalRow.owner);
    const expected = nodes[fragment.typeParameters.nodes[0].id].tsonic.definition;
    for (const [signature, binder] of [[selectedRow, expected], [originalRow, originalBinder]]) {
      assert.equal(signature.parameters.length, 2);
      for (const parameter of signature.parameters)
        assert.deepEqual(typeOf(parameter.type), { kind: "param", parameter: binder });
    }
    checkedRows.push(selectedRow);
  }
  assert.equal(native[0].receiver === native[1].receiver && native[0].callback === native[1].callback, true);
  assert.notEqual(checkedRows[0].id, checkedRows[1].id);
  assert.deepEqual(checkedRows[0].owner, checkedRows[1].owner);
});

test("an alias-wrapped callback cannot borrow its inner FunctionType by native pointer", async () => {
  const { ast, checker, typeShape, original, selected, declaration, capture } = await selectedInterfaceMember("sort",
    "sort(compareFn?: Identity<(a: T, b: T) => boolean>): boolean;");
  const [parameter] = typeShape.getSignatureParameterInfos(original);
  const wrapped = ast.typeNode(parameter.declaration);
  const inner = ast.as.AsTypeReferenceNode(wrapped).TypeArguments.Nodes[0];
  assert.equal(original === checker.getSignatureFromDeclaration(declaration), true);
  assert.equal(ast.kindName(wrapped), "KindTypeReference");
  assert.equal(ast.kindName(inner), "KindFunctionType");
  assert.equal(checker.getTypeFromTypeNode(wrapped).type === checker.getTypeFromTypeNode(inner).type, true);
  const selectedType = typeShape.getUnionOrIntersectionTypes(typeShape.getSignatureParameterInfos(selected)[0].type).find(arm => !typeShape.isNullish(arm));
  assert.equal(typeShape.getCallSignatures(selectedType)[0].target === checker.getSignatureFromDeclaration(inner), true);
  let innerRead = false;
  assert.throws(() => capture({ acquireSourceType: observeSourceType(checker, request => {
    if (request.kind === "annotation" && request.node === inner) innerRead = true;
  }) }), /a tuple requires its actual authored, projected or inferred destructuring association/u);
  assert.equal(innerRead, false);
});

test("the exact callback evidence limits preserve the actual annotation reader stop", async () => {
  const { ast, checker, typeShape, selected: signature, declaration: method, capture, limits } = await selectedInterfaceMember("sort",
    "sort(compareFn?: (a: T, b: T) => boolean): boolean;");
  const syntax = ast.typeNode(ast.parameters(method)[0]);
  const later = ast.typeNode(ast.parameters(syntax)[1]);
  const originalAnnotation = checker.getTypeFromTypeNode(syntax).type;
  const optional = typeShape.getSignatureParameterInfos(signature)[0].type;
  const selected = typeShape.getUnionOrIntersectionTypes(optional).find(arm => !typeShape.isNullish(arm));
  assert.equal(typeShape.getCallSignatures(selected)[0].target === checker.getSignatureFromDeclaration(syntax), true);
  const stop = new Error("actual callback annotation reader stop");
  let reads = 0;
  let readAfter = false;
  const observe = { acquireSourceType(request, admit) {
      if (request.kind === "annotation" && request.node === later) readAfter = true;
      const acquired = checker.acquireSourceType(request, admit);
      if (request.kind === "annotation" && request.node === syntax && acquired.kind === "complete") {
        assert.equal(acquired.value.type === originalAnnotation, true);
        reads += 1;
        throw stop;
      }
      return acquired;
  } };
  for (const [limit, maximum] of [["maximumCapturedFactsPerModule", 243], ["maximumCapturedEdgesPerModule", 320 + topLevelCallableEndEdges]]) {
    const run = cap => capture(observe, { ...limits, [limit]: cap });
    primeCaptureReader(run, limits[limit], stop);
    reads = 0;
    const refused = run(maximum - 1);
    assert.equal(refused.kind, "refused");
    assert.equal(refused.diagnostics.at(-1).code.name, "TSONIC_COMPILER_RESOURCE_LIMIT");
    assert.deepEqual(refused.diagnostics.at(-1).arguments, [
      { kind: "text", value: "front." + limit }, { kind: "number", value: maximum - 1 },
    ]);
    assert.equal(reads, 0);
    assert.throws(() => run(maximum), error => error === stop);
    assert.equal(reads, 1);
    assert.equal(readAfter, false);
  }
});

async function checkedSelectedMethods(fixture, snapshot, module = snapshot.entryPoint) {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { membersOf, memberTypeOf } = await import("../../packages/host/dist/decls/index.js");
  const input = { ...analysisInput(fixture, "sdk-minimal"), snapshot };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { modules, types, typeWork, interfaceDescriptionOf, classDescriptionOf } = captured.value;
  const { module: source } = modules.find(row => row.module.module === module);
  const checked = { modules, types, typeWork, interfaceDescriptionOf, classDescriptionOf, typeExpansion: input.limits.instantiation.typeExpansion };
  const typeOf = type => fixture.types.readType(types, type);
  const signatureOf = signature => fixture.types.readSignature(types, signature);
  const methodOf = (receiver, name) => {
    assert.notEqual(typeOf(receiver).kind, "array");
    const inventory = membersOf(checked, receiver).value;
    assert.equal(inventory.kind, "ok");
    const member = inventory.value.members.findIndex(row => row.key.kind === "text" && row.key.value === name);
    assert.ok(member >= 0);
    const offered = memberTypeOf(checked, { receiver, member, access: "read" }).value;
    assert.equal(offered.kind, "ok");
    const callable = typeOf(offered.value.read);
    assert.equal(callable.kind, "callable");
    assert.equal(callable.calls.length, 1);
    return signatureOf(callable.calls[0]);
  };
  const arrayRecipes = (program, queryModule = module) =>
    checkedNativeArrayRecipes(fixture, program, captured.value, input.limits.instantiation.typeExpansion, queryModule);
  return { source, typeOf, signatureOf, methodOf, arrayRecipes };
}

for (const [scenario, annotation, optional, wrapper] of [
  ["direct required", "(value: T, index: number) => boolean", "", "callable"],
  ["direct optional", "(value: T, index: number) => boolean", "?", "optional"],
  ["required union", "((value: T, index: number) => boolean) | undefined", "", "optional"],
  ["required alias", "Identity<(value: T, index: number) => boolean>", "", "callable"],
  ["required overloads", "{ (value: T): boolean; (value: T, index: number): boolean; }", "", "callable"],
]) {
  test(`changed-shape ${scenario} callback keeps only its proved authored input`, async () => {
    const fixture = await loadFrontFixture();
    const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
      export type Identity<X> = X;
      export interface Box<T> { find(predicate${optional}: ${annotation}): boolean; }
      export interface Box<T> {}
      export interface Holder<U> { alternate: Box<U>; }
      export interface Holder<U> { chosen: Box<U>; }
    ` }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
    const { program } = fixture.openAndCapture(snapshot);
    const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
    const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
    const file = OpenedProgram.file(program, module).file;
    const { ast, getSourceFileQueries } = OpenedProgram.checked(program);
    const { checker, typeShape } = getSourceFileQueries(file);
    const interfaces = ast.children(file).filter(node => ast.kindName(node) === "KindInterfaceDeclaration");
    const chosen = ast.children(interfaces[3]).find(node => ast.kindName(node) === "KindPropertySignature");
    const use = ast.typeNode(chosen);
    const receiver = checker.getTypeFromTypeNode(use).type;
    const [mapping] = typeShape.getTypeReferenceArgumentInfos(receiver);
    const [method] = typeShape.getCallSignatures(propertyRows(typeShape, receiver).find(entry => entry.name === "find").type);
    const [original] = typeShape.getSignatureParameterInfos(method.target);
    const [applied] = typeShape.getSignatureParameterInfos(method);
    const payload = type => typeShape.isUnion(type)
      ? typeShape.getUnionOrIntersectionTypes(type).find(arm => !typeShape.isNullish(arm)) : type;
    const originals = typeShape.getCallSignatures(payload(original.type));
    const selected = typeShape.getCallSignatures(payload(applied.type));
    assert.equal(applied.parameterKind, optional ? "optional" : "required");
    assert.equal(applied.acceptsOmission, optional === "?");
    assert.equal(originals.length, scenario === "required overloads" ? 2 : 1);
    assert.equal(selected.length, originals.length);
    assert.equal(selected.every((signature, index) => signature.target === originals[index] &&
      signature.derivation?.owner === payload(applied.type) && signature.derivation?.index === index), true);
    assert.equal(mapping.parameter === mapping.argument, false);
    assert.equal(typeShape.getSignatureParameterInfos(originals[0])[0].type === mapping.parameter, true);
    assert.equal(typeShape.getSignatureParameterInfos(selected[0])[0].type === mapping.argument, true);
    const syntax = ast.typeNode(original.declaration);
    if (scenario === "required alias") {
      const inner = ast.as.AsTypeReferenceNode(syntax).TypeArguments.Nodes[0];
      assert.equal(checker.getTypeFromTypeNode(syntax).type === checker.getTypeFromTypeNode(inner).type, true);
    }
    if (scenario === "required union") assert.equal(typeShape.isUnion(applied.type), true);

    const { source, typeOf, signatureOf, methodOf } = await checkedSelectedMethods(fixture, snapshot);
    const [, originalBox, , firstHolder, secondHolder] = source.tree.statements.nodes;
    const signedMethod = originalBox.members.nodes[0].tsonic.definition;
    const instances = [];
    for (const holder of [firstHolder, secondHolder]) {
      const receiver = holder.members.nodes[0].type.tsonic.type.value;
      const bound = holder.typeParameters.nodes[0].tsonic.definition;
      const signature = methodOf(receiver, "find");
      assert.equal(signature.declaration, signedMethod);
      assert.equal(signature.parameters[0].kind, optional ? "optional" : "required");
      const parameter = typeOf(signature.parameters[0].type);
      assert.equal(parameter.kind, wrapper);
      const callback = parameter.kind === "optional" ? typeOf(parameter.value)
        : parameter.kind === "union" ? parameter.members.map(typeOf).find(row => row.kind === "callable") : parameter;
      assert.equal(callback.kind, "callable");
      assert.equal(callback.calls.length, originals.length);
      const rows = callback.calls.map(signatureOf);
      for (const [index, row] of rows.entries()) {
        assert.equal(row.parameters.length, typeShape.getSignatureParameterInfos(originals[index]).length);
        assert.deepEqual(typeOf(row.parameters[0].type), { kind: "param", parameter: bound });
        if (row.parameters.length === 2) assert.deepEqual(typeOf(row.parameters[1].type), { kind: "primitive", primitive: "float64" });
      }
      instances.push(rows);
    }
    assert.equal(instances[0].some((row, position) => row.id === instances[1][position].id), false);
    assert.deepEqual(instances[0].map(row => row.declaration), instances[1].map(row => row.declaration));
  });
}

test("a directly declared callback receiver retains its selected interface application", async () => {
  const fixture = await loadFrontFixture();
  const library = fixture.sdk.barebonesLibContent.replace(" [n: number]: T;", "");
  assert.notEqual(library, fixture.sdk.barebonesLibContent);
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": "export type Mode = boolean;" }, libraries: [
    { name: "lib.es5.d.ts", text: library },
    { name: "lib.es2023.array.d.ts", text: `
      type Identity<X> = X;
      interface Array<T> {
        exact: T[];
        checkpoint: boolean;
        find(predicate: (value: T, index: number, array: T[]) => boolean): boolean;
      }
    ` },
  ] });
  const { deps, program } = fixture.openAndCapture(snapshot);
  const module = fixture.moduleOf(fixture.packageOf("/checker"), "lib.es2023.array.d.ts");
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const file = OpenedProgram.file(program, module).file;
  const checked = OpenedProgram.checked(program);
  const { ast } = checked;
  const { checker, typeShape } = checked.getSourceFileQueries(file);
  const declaration = ast.children(file).find(node => ast.kindName(node) === "KindInterfaceDeclaration");
  const [use] = ast.children(declaration).filter(node => ast.kindName(node) === "KindPropertySignature").map(node => ast.typeNode(node));
  const receiver = checker.getTypeFromTypeNode(use).type;
  const [method] = typeShape.getCallSignatures(propertyRows(typeShape, receiver).find(row => row.name === "find").type);
  const [callback] = typeShape.getCallSignatures(typeShape.getSignatureParameterInfos(method)[0].type);
  const original = typeShape.getSignatureParameterInfos(callback.target)[2];
  const selected = typeShape.getSignatureParameterInfos(callback)[2];
  assert.equal(checker.getTypeFromTypeNode(ast.typeNode(original.declaration)).type === original.type, true);
  assert.equal(original.type === receiver && selected.type === receiver, true);
  assert.equal(checker.getRootSymbols(selected.sourceSymbol)[0] === original.sourceSymbol, true);
  const captured = captureSingleModule(fixture.front, deps, program, module);
  assert.equal(captured.kind, "ok");
  const raw = captured.value;
  const ids = OpenedProgram.syntax(program).get("/checker/lib.es2023.array.d.ts").outcome.numbering.ids;
  const authored = raw.types.types.find(type => type.authoredTypeNode?.node === ids.get(use));
  assert.equal(authored.form.value.kind, "merged-interface-dependency");
  const { source: checkedSource, typeOf, signatureOf, arrayRecipes } =
    await checkedSelectedMethods(fixture, snapshot, module);
  const owner = checkedSource.tree.statements.nodes.find(node => node.id === ids.get(declaration));
  const property = owner.members.nodes.find(node => node.type?.id === ids.get(use));
  const applied = property.type.tsonic.type.value;
  const recipes = await arrayRecipes(program);
  const element = property.type.elementType.tsonic.type.value;
  const application = recipes.application(receiver, applied, element);
  assert.deepEqual(application.description.group.definitions, property.type.tsonic.referencedDefinitions);
  const found = owner.members.nodes.find(node => node.name.text === "find");
  const chosen = recipes.method(application, "find", found);
  assert.equal(chosen.native === method, true);
  const signature = chosen.signature;
  const checkedCallback = typeOf(signature.parameters[0].type);
  assert.equal(checkedCallback.kind, "callable");
  assert.equal(checkedCallback.calls.length, 1);
  const predicate = signatureOf(checkedCallback.calls[0]);
  assert.deepEqual(typeOf(predicate.parameters[0].type), { kind: "param", parameter: owner.typeParameters.nodes[0].tsonic.definition });
  assert.equal(predicate.parameters[2].type, applied);
  const callbackReceiver = recipes.application(selected.type, predicate.parameters[2].type, application.element);
  assert.equal(callbackReceiver.target === application.target && callbackReceiver.slot.argument === application.slot.argument, true);
  assert.equal(recipes.method(callbackReceiver, "find", found).signature.id, signature.id);
});

test("an alias of the same selected callback receiver cannot borrow its array operand", async () => {
  const { ast, checker, typeShape, receiver, selected, declaration, capture } = await selectedInterfaceMember("find",
    "find(predicate: (index: number, array: Identity<T[]>) => boolean):boolean;", "", "Array");
  const callback = ast.typeNode(ast.parameters(declaration)[0]);
  const alias = ast.typeNode(ast.parameters(callback)[1]);
  const [inner] = ast.as.AsTypeReferenceNode(alias).TypeArguments.Nodes;
  const [call] = typeShape.getCallSignatures(typeShape.getSignatureParameterInfos(selected)[0].type);
  const [, applied] = typeShape.getSignatureParameterInfos(call);
  assert.equal(applied.type === receiver, true);
  assert.equal(checker.getTypeFromTypeNode(alias).type === checker.getTypeFromTypeNode(inner).type, true);
  assert.throws(() => capture({}), /a tuple requires its actual authored, projected or inferred destructuring association/u);
});

test("an applied callback return retains the original callable and the selected receiver binder", async () => {
  const fixture = await loadFrontFixture();
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    export interface Box<T> { left: Box<T>; fold(combine: (previous: T, current: T) => T): boolean; }
    export interface Box<T> { right: Box<T>; }
    export interface Holder<U> {}
    export interface Holder<U> { chosen: Box<U>; }
  ` }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { captured, opened } = fixture.captureModulesOf(snapshot);
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const { raw } = captured.find(entry => entry.module === module);
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(opened.program);
  const { ast } = checked;
  const { checker, typeShape } = checked.getSourceFileQueries(OpenedProgram.file(opened.program, module).file);
  const numbering = OpenedProgram.syntax(opened.program).get("/project/src/main.ts").outcome.numbering;
  const [left, right, , holder] = raw.tree.statements.nodes;
  const method = numbering.nodes[left.members.nodes.find(member => member.name.text === "fold").id];
  const annotation = ast.typeNode(ast.parameters(method)[0]);
  const original = checker.getSignatureFromDeclaration(annotation);
  const authored = checker.getTypeFromTypeNode(ast.typeNode(annotation)).type;
  assert.equal(checker.getReturnTypeOfSignature(original)?.type === authored, true);
  const { source, typeOf, signatureOf, methodOf } = await checkedSelectedMethods(fixture, snapshot);
  const [checkedLeft, checkedRight, , checkedHolder] = source.tree.statements.nodes;
  const declared = checkedLeft.members.nodes.find(member => member.name.text === "fold");
  const originalType = declared.parameters.nodes[0].type;
  const native = [];
  const capturedCallbacks = [];
  function verifyResult(signature, owner) {
    assert.equal(signature.declaration, originalType.tsonic.definition);
    const parameter = owner.typeParameters.nodes[0].tsonic.definition;
    assert.deepEqual(typeOf(signature.result), { kind: "param", parameter });
    assert.deepEqual(signature.parameters.map(formal => typeOf(formal.type)),
      [{ kind: "param", parameter }, { kind: "param", parameter }]);
    return parameter;
  }
  const actualOriginal = signatureOf(typeOf(originalType.tsonic.type.value).calls[0]);
  assert.equal(actualOriginal.result, originalType.type.tsonic.type.value);
  const expected = verifyResult(actualOriginal, checkedLeft);
  for (const [owner, checkedOwner, property] of [[left, checkedLeft, "left"], [right, checkedRight, "right"], [holder, checkedHolder, "chosen"]]) {
    const node = numbering.nodes[owner.members.nodes.find(member => member.name.text === property).id];
    const syntax = ast.typeNode(node);
    const receiver = checker.getTypeFromTypeNode(syntax).type;
    const [argument] = typeShape.getTypeReferenceArgumentInfos(receiver);
    const [selected] = typeShape.getCallSignatures(propertyRows(typeShape, receiver).find(member => member.name === "fold").type);
    const callbackType = typeShape.getSignatureParameterInfos(selected)[0].type;
    const [callback] = typeShape.getCallSignatures(callbackType);
    assert.equal(callback.target === original && callback.mapper !== undefined, true);
    assert.equal(callback.derivation.kind === "member" && callback.derivation.owner === callbackType, true);
    assert.equal(argument.parameter === authored && checker.getReturnTypeOfSignature(callback)?.type === argument.argument, true);
    assert.equal(argument.argument === authored, owner !== holder);
    native.push(callback);
    const checkedReceiver = checkedOwner.members.nodes.find(member => member.name.text === property).type.tsonic.type.value;
    const outer = methodOf(checkedReceiver, "fold");
    assert.equal(outer.declaration, declared.tsonic.definition);
    const receiverCallback = typeOf(outer.parameters[0].type);
    assert.equal(receiverCallback.kind, "callable");
    assert.equal(receiverCallback.calls.length, 1);
    const selectedCallback = signatureOf(receiverCallback.calls[0]);
    capturedCallbacks.push(selectedCallback);
    assert.equal(verifyResult(selectedCallback, checkedOwner) === expected, owner === left);
  }
  assert.equal(native[0] === native[1], true);
  assert.notEqual(capturedCallbacks[0].id, capturedCallbacks[1].id);
  assert.equal(capturedCallbacks[0].declaration, capturedCallbacks[1].declaration);
});

for (const wrapped of [false, true]) test(wrapped ? "an alias-wrapped callback return cannot borrow the same native binder" :
  "the applied callback return preserves the original signature reader stop", async () => {
  const probe = await selectedInterfaceMember("fold", `fold(combine: (previous: number, current: boolean) => ${wrapped ? "Identity<T>" : "T"}): boolean;`);
  const { ast, checker, typeShape, receiver, selected: fold, declaration: method, capture } = probe;
  const annotation = ast.typeNode(ast.parameters(method)[0]);
  const result = ast.typeNode(annotation);
  const inner = wrapped ? ast.as.AsTypeReferenceNode(result).TypeArguments.Nodes[0] : result;
  const [argument] = typeShape.getTypeReferenceArgumentInfos(receiver);
  const [selected] = typeShape.getCallSignatures(typeShape.getSignatureParameterInfos(fold)[0].type);
  const original = checker.getSignatureFromDeclaration(annotation);
  assert.equal(selected.target === original, true);
  assert.equal(checker.getTypeFromTypeNode(result).type === argument.parameter && checker.getTypeFromTypeNode(inner).type === argument.parameter, true);
  assert.equal(checker.getReturnTypeOfSignature(original)?.type === argument.parameter && checker.getReturnTypeOfSignature(selected)?.type === argument.argument, true);
  if (wrapped) {
    const reads = [];
    assert.throws(() => capture({ acquireSourceType: observeSourceType(checker, request => {
      if (request.kind === "signature-return" && request.signature === selected) reads.push("selected");
      if (request.kind === "signature-return" && request.signature === original) reads.push("original");
      if (request.kind === "annotation" && request.node === result) reads.push("annotation");
      if (request.kind === "annotation" && request.node === inner) reads.push("inner");
    }) }), /a tuple requires its actual authored, projected or inferred destructuring association/u);
    assert.deepEqual(reads, ["original", "annotation", "selected"]);
    return;
  }
  assertSelectedResultStop(probe, original, selected, [result], 129, 136);
});

test("a direct undefined union retains the original result binder and each applied arm's qualified source", async () => {
  const fixture = await loadFrontFixture();
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    export interface Box<T> { at(index: number): T | undefined; left: Box<T>; }
    export interface Box<T> { right: Box<T>; }
    export interface Holder<U> {}
    export interface Holder<U> { chosen: Box<U>; }
  ` }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { captured, opened } = fixture.captureModulesOf(snapshot);
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const { raw } = captured.find(entry => entry.module === module);
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const { ast, getSourceFileQueries } = OpenedProgram.checked(opened.program);
  const { checker, typeShape } = getSourceFileQueries(OpenedProgram.file(opened.program, module).file);
  const numbered = OpenedProgram.syntax(opened.program).get("/project/src/main.ts").outcome.numbering;
  const [left, right, , holder] = raw.tree.statements.nodes;
  const declaration = numbered.nodes[left.members.nodes[0].id];
  const original = checker.getSignatureFromDeclaration(declaration);
  const source = checker.getTypeFromTypeNode(ast.typeNode(declaration)).type;
  assert.equal(checker.getReturnTypeOfSignature(original)?.type === source, true);
  const sourceArms = typeShape.getUnionOrIntersectionTypes(source);
  const authored = ast.as.AsUnionTypeNode(ast.typeNode(declaration)).Types.Nodes;
  assert.equal(checker.getTypeFromTypeNode(authored[0]).type === sourceArms[1], true);
  assert.equal(checker.getTypeFromTypeNode(authored[1]).type === sourceArms[0], true);
  const { source: checked, typeOf, signatureOf, methodOf } = await checkedSelectedMethods(fixture, snapshot);
  const [checkedLeft, checkedRight, , checkedHolder] = checked.tree.statements.nodes;
  const originalMethod = checkedLeft.members.nodes[0];
  const nat = [];
  const rows = [];
  function verifyResult(signature, owner) {
    assert.equal(signature.declaration, originalMethod.tsonic.definition);
    const result = typeOf(signature.result);
    assert.equal(result.kind, "optional");
    const binder = owner.typeParameters.nodes[0].tsonic.definition;
    assert.deepEqual(typeOf(result.value), { kind: "param", parameter: binder });
    return binder;
  }
  const declared = signatureOf(originalMethod.tsonic.signatures[0].signature);
  assert.equal(declared.result, originalMethod.type.tsonic.type.value);
  const originalBinder = verifyResult(declared, checkedLeft);
  for (const [owner, checkedOwner, name] of [[left, checkedLeft, "left"], [right, checkedRight, "right"], [holder, checkedHolder, "chosen"]]) {
    const member = owner.members.nodes.find(row => row.name.text === name);
    const syntax = ast.typeNode(numbered.nodes[member.id]);
    const receiver = checker.getTypeFromTypeNode(syntax).type;
    const [mapping] = typeShape.getTypeReferenceArgumentInfos(receiver);
    const [signature] = typeShape.getCallSignatures(propertyRows(typeShape, receiver).find(row => row.name === "at").type);
    assert.equal(signature.target === original, true);
    const returned = checker.getReturnTypeOfSignature(signature)?.type;
    const selected = typeShape.getUnionOrIntersectionTypes(returned);
    assert.equal(selected.includes(mapping.argument) && selected.includes(sourceArms[0]), true);
    assert.equal(returned === source, owner !== holder);
    nat.push(signature);
    const selectedType = checkedOwner.members.nodes.find(node => node.name.text === name).type.tsonic.type.value;
    const selectedRow = methodOf(selectedType, "at");
    rows.push(selectedRow);
    assert.equal(originalBinder === verifyResult(selectedRow, checkedOwner), owner === left);
  }
  assert.equal(nat[0] === nat[1], true);
  assert.notEqual(rows[0].id, rows[1].id);
  assert.equal(rows[0].declaration, rows[1].declaration);
});

test("a declared result keeps the original authored argument and each selected receiver binder", async () => {
  const fixture = await loadFrontFixture();
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    export interface Endpoint<V> {}
    export interface Box<T> { values(): Endpoint<T>; left: Box<T>; }
    export interface Box<T> { right: Box<T>; }
    export interface Holder<U> {}
    export interface Holder<U> { chosen: Box<U>; }
  ` }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { captured, opened } = fixture.captureModulesOf(snapshot);
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const { raw } = captured.find(entry => entry.module === module);
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const { ast, getSourceFileQueries } = OpenedProgram.checked(opened.program);
  const { checker, typeShape } = getSourceFileQueries(OpenedProgram.file(opened.program, module).file);
  const numbered = OpenedProgram.syntax(opened.program).get("/project/src/main.ts").outcome.numbering;
  const [, left, right, , holder] = raw.tree.statements.nodes;
  const method = numbered.nodes[left.members.nodes[0].id];
  const original = checker.getSignatureFromDeclaration(method);
  const syntax = ast.as.AsTypeReferenceNode(ast.typeNode(method));
  const source = checker.getTypeFromTypeNode(syntax.TypeArguments.Nodes[0]).type;
  const oldResult = checker.getReturnTypeOfSignature(original)?.type;
  const [oldArgument] = typeShape.getTypeReferenceArgumentInfos(oldResult);
  const authored = { module, node: numbered.ids.get(syntax.TypeArguments.Nodes[0]) };
  assert.equal(oldArgument.argument === source, true);
  assert.equal(checker.getTypeFromTypeNode(ast.typeNode(method)).type === oldResult, true);
  const { source: checked, typeOf, signatureOf, methodOf } = await checkedSelectedMethods(fixture, snapshot);
  const [endpoint, checkedLeft, checkedRight, , checkedHolder] = checked.tree.statements.nodes;
  const originalMethod = checkedLeft.members.nodes[0];
  const native = [];
  const rows = [];
  function verifyResult(signature, owner) {
    assert.equal(signature.declaration, originalMethod.tsonic.definition);
    const retained = typeOf(signature.result);
    assert.equal(retained.kind, "declared");
    assert.equal(retained.definition, endpoint.tsonic.definition);
    assert.equal(retained.arguments.length, 1);
    const binder = owner.typeParameters.nodes[0].tsonic.definition;
    assert.deepEqual(typeOf(retained.arguments[0]), { kind: "param", parameter: binder });
    return binder;
  }
  const declared = signatureOf(originalMethod.tsonic.signatures[0].signature);
  assert.equal(declared.result, originalMethod.type.tsonic.type.value);
  const argumentNode = originalMethod.type.typeArguments.nodes[0];
  assert.deepEqual({ module: argumentNode.origin.module, node: argumentNode.id }, authored);
  assert.equal(typeOf(declared.result).arguments[0], argumentNode.tsonic.type.value);
  const originalBinder = verifyResult(declared, checkedLeft);
  for (const [owner, checkedOwner, name] of [[left, checkedLeft, "left"], [right, checkedRight, "right"], [holder, checkedHolder, "chosen"]]) {
    const member = owner.members.nodes.find(row => row.name.text === name);
    const annotation = ast.typeNode(numbered.nodes[member.id]);
    const receiver = checker.getTypeFromTypeNode(annotation).type;
    const [mapping] = typeShape.getTypeReferenceArgumentInfos(receiver);
    const [signature] = typeShape.getCallSignatures(propertyRows(typeShape, receiver).find(row => row.name === "values").type);
    const returned = checker.getReturnTypeOfSignature(signature)?.type;
    const [argument] = typeShape.getTypeReferenceArgumentInfos(returned);
    assert.equal(signature.target === original && signature.mapper !== undefined, true);
    assert.equal(typeShape.getTypeReferenceTarget(returned) === typeShape.getTypeReferenceTarget(oldResult), true);
    assert.equal(argument.parameter === oldArgument.parameter && argument.argument === mapping.argument, true);
    assert.equal(returned === oldResult, owner !== holder);
    native.push(signature);
    const selectedType = checkedOwner.members.nodes.find(node => node.name.text === name).type.tsonic.type.value;
    const applied = methodOf(selectedType, "values");
    rows.push(applied);
    assert.equal(originalBinder === verifyResult(applied, checkedOwner), owner === left);
  }
  assert.equal(native[0] === native[1], true);
  assert.notEqual(rows[0].id, rows[1].id);
  assert.equal(rows[0].declaration, rows[1].declaration);
});

for (const wrapped of [false, true]) test(wrapped ? "an alias-wrapped self result cannot borrow the native receiver" :
  "an authored self result preserves the exact receiver and its downstream applied formal", async () => {
  const fixture = await loadFrontFixture();
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    export interface Box<T> { left: Box<T>; revisit(): ${wrapped ? "Identity<this>" : "this"}; change(index: number, value: T): Box<T>; }
    export interface Box<T> { right: Box<T>; }
    export interface Holder<U> {}
    export interface Holder<U> { chosen: Box<U>; }
    type Identity<X> = X;
  ` }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const opened = fixture.openAndCapture(snapshot);
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(opened.program);
  const file = OpenedProgram.file(opened.program, module).file;
  const { ast } = checked;
  const { checker, typeShape } = checked.getSourceFileQueries(file);
  const fragments = ast.children(file).filter(node => ast.kindName(node) === "KindInterfaceDeclaration");
  const owner = fragments[0];
  const method = ast.children(owner).find(node => ast.kindName(node) === "KindMethodSignature");
  const annotation = ast.typeNode(method);
  const selfNode = wrapped ? ast.as.AsTypeReferenceNode(annotation).TypeArguments.Nodes[0] : annotation;
  const original = checker.getSignatureFromDeclaration(method);
  const self = checker.getTypeFromTypeNode(selfNode).type;
  const ownerSymbol = checker.getSymbolAtLocation(ast.name(owner));
  assert.equal(ast.kindName(selfNode), "KindThisType");
  assert.equal(checker.getTypeFromTypeNode(annotation).type === self && checker.getReturnTypeOfSignature(original)?.type === self, true);
  assert.equal(checker.getTypeSymbol(self) === ownerSymbol && self === checker.getDeclaredTypeOfSymbol(ownerSymbol).data.AsInterfaceType().thisType, true);
  const natives = [];
  for (const fragment of [fragments[0], fragments[1], fragments[3]]) {
    const property = ast.children(fragment).find(node => ast.kindName(node) === "KindPropertySignature");
    const receiverNode = ast.typeNode(property);
    const receiver = checker.getTypeFromTypeNode(receiverNode).type;
    const [argument] = typeShape.getTypeReferenceArgumentInfos(receiver);
    const properties = propertyRows(typeShape, receiver);
    const [selected] = typeShape.getCallSignatures(properties.find(value => value.name === "revisit").type);
    const [change] = typeShape.getCallSignatures(properties.find(value => value.name === "change").type);
    assert.equal(selected.target === original && selected.mapper !== undefined, true);
    assert.equal(checker.getReturnTypeOfSignature(selected)?.type === receiver && receiver !== self, true);
    assert.equal(typeShape.getSignatureParameterInfos(change)[1].type === argument.argument, true);
    natives.push({ selected, receiverNode, binder: ast.typeParameters(fragment)[0] });
  }
  assert.equal(natives[0].selected === natives[1].selected, true);
  assert.equal(natives[0].selected === natives[2].selected, false);
  if (wrapped) {
    let sourceReads = 0;
    let selectedReads = 0;
    const program = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
      const queries = checked.getSourceFileQueries(sourceFile);
      if (sourceFile !== file) return queries;
      return { ...queries, checker: { ...checker, acquireSourceType: observeSourceType(checker, request => {
        if (request.kind === "signature-return" && request.signature === original) sourceReads += 1;
        if (request.kind === "signature-return" && request.signature === natives[0].selected) selectedReads += 1;
      }) } };
    } }, OpenedProgram.table(opened.program), opened.set.modules.map(entry =>
      OpenedProgram.file(opened.program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
    OpenedProgram.libraryData(opened.program), OpenedProgram.contributions(opened.program), OpenedProgram.arrayIteration(opened.program), OpenedProgram.stringIteration(opened.program));
    const result = captureSingleModule(fixture.front, opened.deps, program, module);
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    assert.equal(sourceReads, 1);
    assert.equal(selectedReads, 1);
    const raw = result.value;
    const position = OpenedProgram.syntax(program).get("/project/src/main.ts").outcome.numbering.ids;
    const signature = raw.types.signatures.find(row => row.target === null && row.declaration?.node === position.get(method));
    assert.deepEqual(raw.types.types[signature.result.value].form.value, { kind: "self", owner: { module, node: position.get(owner) } });
    return;
  }
  assert.equal(captureSingleModule(fixture.front, opened.deps, opened.program, module).kind, "ok");
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { membersOf, memberTypeOf } = await import("../../packages/host/dist/decls/index.js");
  const input = { ...analysisInput(fixture, "sdk-minimal"), snapshot };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { modules, types, typeWork, interfaceDescriptionOf, classDescriptionOf } = captured.value;
  const { nodes } = modules.find(row => row.module.module === module);
  const numbered = OpenedProgram.syntax(opened.program).get("/project/src/main.ts").outcome.numbering;
  const deps = { modules, types, typeWork, interfaceDescriptionOf, classDescriptionOf, typeExpansion: input.limits.instantiation.typeExpansion };
  const typeOf = type => fixture.types.readType(types, type);
  const signatureOf = signature => fixture.types.readSignature(types, signature);
  const originalNode = nodes[numbered.ids.get(method)];
  const originalSignature = signatureOf(originalNode.tsonic.signatures[0].signature);
  assert.deepEqual(typeOf(originalSignature.result), { kind: "self", owner: nodes[numbered.ids.get(owner)].tsonic.definition });
  function memberSignature(receiver, name) {
    const inventory = membersOf(deps, receiver).value;
    assert.equal(inventory.kind, "ok");
    const member = inventory.value.members.findIndex(row => row.key.kind === "text" && row.key.value === name);
    assert.ok(member >= 0);
    const selected = memberTypeOf(deps, { receiver, member, access: "read" }).value;
    assert.equal(selected.kind, "ok");
    const callable = typeOf(selected.value.read);
    assert.equal(callable.kind, "callable");
    assert.equal(callable.calls.length, 1);
    return signatureOf(callable.calls[0]);
  }
  const receivers = [];
  for (const { receiverNode, binder } of natives) {
    const receiver = nodes[numbered.ids.get(receiverNode)].tsonic.type.value;
    receivers.push(receiver);
    const selected = memberSignature(receiver, "revisit");
    assert.equal(selected.declaration, originalSignature.declaration);
    assert.equal(selected.result, receiver);
    assert.equal(memberSignature(selected.result, "revisit").id, selected.id);
    const formal = memberSignature(selected.result, "change").parameters[1];
    assert.deepEqual(typeOf(formal.type), { kind: "param", parameter: nodes[numbered.ids.get(binder)].tsonic.definition });
  }
  assert.equal(new Set(receivers).size, receivers.length);
});

test("a nested callback annotation keeps the self owner of its actual interface", async () => {
  const fixture = await loadFrontFixture();
  const source = "export interface Left { use(callback: (items: this) => boolean): boolean; }"
    + " export interface Right { use(callback: (items: this) => boolean): boolean; }";
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { deps, program } = fixture.openAndCapture(snapshot);
  const module = snapshot.entryPoint;
  const result = captureSingleModule(fixture.front, deps, program, module);
  assert.equal(result.kind, "ok");
  const { tree, types } = result.value;
  const owners = tree.statements.nodes.map(declaration => {
    const method = declaration.members.nodes[0];
    const callback = method.parameters.nodes[0].type;
    return { authored: { module, node: callback.parameters.nodes[0].type.id },
      owner: { module, node: declaration.id } };
  });
  assert.notEqual(owners[0].owner.node, owners[1].owner.node);
  for (const { authored, owner } of owners) {
    const rows = types.types.filter(row => row.form.value?.kind === "self"
      && row.form.value.owner.module === module && row.form.value.owner.node === owner.node);
    assert.equal(rows.length, 2);
    assert.ok(rows.some(row => row.authoredTypeNode?.node === authored.node
      && row.authoredTypeNode.module === module));
    assert.ok(rows.some(row => row.authoredTypeNode === null
      && types.components[row.component].path?.step.kind === "parameter"));
  }
});

test("a checked interface method keeps its actual self result owner", async () => {
  const fixture = await loadFrontFixture();
  const actual = fixture.checkedModuleOf("export interface Handle { revisit(): this; }");
  const [owner] = actual.checked.tree.statements.nodes;
  const result = owner.members.nodes[0].type;
  assert.equal(result.kind, "ThisType");
  assert.deepEqual(fixture.types.readType(actual.interner, result.tsonic.type.value), { kind: "self", owner: owner.tsonic.definition });
});

test("a transparent self alias follows its actual forwarded formal before reading an equal sibling", async () => {
  const fixture = await loadFrontFixture();
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    type Pick<Unused, Selected> = Selected;
    type Forward<Value> = Value;
    export interface Box<T> { revisit(): Pick<this, Forward<this>>; }
    export interface Box<T> { tag: T; }
  `);
  const { deps, program, set } = fixture.openAndCapture(input.snapshot);
  const module = input.snapshot.entryPoint;
  const checked = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, module).file;
  const { ast, getSourceFileQueries } = checked;
  const owner = ast.statements(file)[2];
  const method = ast.members(owner)[0];
  const [other, forwarded] = ast.as.AsTypeReferenceNode(ast.typeNode(method)).TypeArguments.Nodes;
  const actual = ast.as.AsTypeReferenceNode(forwarded).TypeArguments.Nodes[0];
  const original = getSourceFileQueries(file).checker;
  assert.equal(original.getTypeFromTypeNode(other).type === original.getTypeFromTypeNode(actual).type, true);
  const stop = new Error("the actual forwarded self operand was reached");
  const reads = [];
  const observed = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
    const queries = getSourceFileQueries(sourceFile);
    if (sourceFile !== file) return queries;
    return { ...queries, checker: { ...queries.checker, acquireSourceType: observeSourceType(queries.checker, request => {
      if (request.kind !== "annotation") return;
      if (request.node === other) reads.push("other");
      if (request.node === actual) { reads.push("actual"); throw stop; }
    }) } };
  } }, OpenedProgram.table(program), set.modules.map(entry =>
    OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
  OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
  assert.throws(() => captureSingleModule(fixture.front, deps, observed, module), error => error === stop);
  assert.deepEqual(reads, ["actual"]);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
});

test("an actual whole rest array preserves the qualified receiver through its members", async () => {
  const fixture = await loadFrontFixture();
  const source = `
    interface Array<T> {
      anchor: T[];
      patch(index: number, ...items: T[]): T[];
      with(index: number, value: T): T[];
    }
    type Identity<X> = X;
  `;
  const library = "lib.es2023.array.d.ts";
  const foundation = fixture.sdk.barebonesLibContent.replace(" [n: number]: T;", "");
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": "export type Ready = boolean;" },
    libraries: [{ name: "lib.es5.d.ts", text: foundation }, { name: library, text: source }] });
  const { deps, program } = fixture.openAndCapture(snapshot);
  const module = fixture.moduleOf(fixture.packageOf("/checker"), library);
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, module).file;
  const { ast } = checked;
  const { checker, typeShape } = checked.getSourceFileQueries(file);
  const owner = ast.children(file).find(node => ast.kindName(node) === "KindInterfaceDeclaration");
  const members = ast.children(owner);
  const anchor = ast.typeNode(members.find(node => ast.kindName(node) === "KindPropertySignature"));
  const method = members.find(node => ast.kindName(node) === "KindMethodSignature");
  const original = checker.getSignatureFromDeclaration(method);
  const receiver = checker.getTypeFromTypeNode(anchor).type;
  const [selected] = typeShape.getCallSignatures(propertyRows(typeShape, receiver).find(property => property.name === "patch").type);
  const originalRest = typeShape.getSignatureParameterInfos(original)[1];
  const appliedRest = typeShape.getSignatureParameterInfos(selected)[1];
  const annotation = ast.typeNode(originalRest.declaration);
  assert.equal(selected.target === original && selected.mapper !== undefined, true);
  assert.deepEqual([originalRest.parameterKind, appliedRest.parameterKind], ["rest", "rest"]);
  assert.equal(originalRest.declaration === appliedRest.declaration && ast.parent(originalRest.declaration) === method, true);
  assert.equal(typeShape.isTuple(appliedRest.type), false);
  assert.equal(checker.getTypeFromTypeNode(annotation).type === receiver && appliedRest.type === receiver && originalRest.type === receiver, true);
  assert.equal(ast.kindName(annotation), "KindArrayType");
  assert.equal(ast.as.AsParameterDeclaration(originalRest.declaration).DotDotDotToken !== undefined, true);
  const captured = captureSingleModule(fixture.front, deps, program, module);
  assert.equal(captured.kind, "ok");
  const raw = captured.value;
  const numbered = OpenedProgram.syntax(program).get("/checker/" + library).outcome.numbering;
  const { source: checkedSource, typeOf, arrayRecipes } =
    await checkedSelectedMethods(fixture, snapshot, module);
  const declaration = checkedSource.tree.statements.nodes.find(node => node.id === numbered.ids.get(owner));
  const property = declaration.members.nodes.find(member => member.name.text === "anchor");
  const actualReceiver = property.type.tsonic.type.value;
  const root = raw.types.types.find(row => row.authoredTypeNode?.node === numbered.ids.get(anchor));
  assert.equal(root.form.value.kind, "merged-interface-dependency");
  const recipes = await arrayRecipes(program);
  const element = property.type.elementType.tsonic.type.value;
  const application = recipes.application(receiver, actualReceiver, element);
  assert.deepEqual(application.description.group.definitions, property.type.tsonic.referencedDefinitions);
  const patch = declaration.members.nodes.find(member => member.name.text === "patch");
  const chosen = recipes.method(application, "patch", patch);
  assert.equal(chosen.native === selected, true);
  const applied = chosen.signature;
  const parameter = applied.parameters[1];
  assert.equal(parameter.kind, "rest");
  assert.equal(applied.parameters.length, 2);
  const formal = patch.parameters.nodes[1].tsonic.declaration;
  assert.equal(formal.kind, "definition");
  assert.equal(parameter.declaration, formal.definition);
  assert.equal(parameter.type, actualReceiver);
  const restReceiver = recipes.application(appliedRest.type, parameter.type, application.element);
  assert.equal(restReceiver.target === application.target && restReceiver.slot.argument === application.slot.argument, true);
  assert.equal(recipes.method(restReceiver, "patch", patch).signature.id, applied.id);
  const withMethod = declaration.members.nodes.find(member => member.name.text === "with");
  const later = recipes.method(restReceiver, "with", withMethod).signature.parameters[1];
  assert.deepEqual(typeOf(later.type), { kind: "param", parameter: declaration.typeParameters.nodes[0].tsonic.definition });
});

test("a same-pointer wrapped rest array cannot borrow the selected receiver operand", async () => {
  const { ast, checker, typeShape, receiver, selected, declaration, capture } = await selectedInterfaceMember("patch",
    "patch(index:number, ...items: Identity<T[]>):boolean;", "", "Array");
  const alias = ast.typeNode(ast.parameters(declaration)[1]);
  const [inner] = ast.as.AsTypeReferenceNode(alias).TypeArguments.Nodes;
  const [, rest] = typeShape.getSignatureParameterInfos(selected);
  assert.equal(rest.parameterKind, "rest");
  assert.equal(rest.type === receiver, true);
  assert.equal(checker.getTypeFromTypeNode(alias).type === checker.getTypeFromTypeNode(inner).type, true);
  assert.throws(() => capture({}), /a tuple requires its actual authored, projected or inferred destructuring association/u);
});

test("a composed rest preserves original and applied native arm orders and their distinct authored arguments", async () => {
  const fixture = await loadFrontFixture();
  const foundation = fixture.sdk.barebonesLibContent.replace(" [n: number]: T;", "");
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    export interface Wrapped<V> {}
    export interface Box<T> {
      left: Box<T>;
      first(...items: (Wrapped<T> | T)[]): boolean;
      second(...items: (T | Wrapped<T>)[]): boolean;
    }
    export interface Box<T> { right: Box<T>; }
    export interface Holder<U> {}
    export interface Holder<U> { chosen: Box<U>; }
  ` }, libraries: [{ name: "lib.es5.d.ts", text: foundation },
    { name: "lib.es2023.array.d.ts", text: "interface Array<T> { with(index: number, value: T): boolean; }" }] });
  const { captured, deps, opened } = fixture.captureModulesOf(snapshot);
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const { raw } = captured.find(entry => entry.module === module);
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(opened.program);
  const { ast } = checked;
  const { checker, typeShape } = checked.getSourceFileQueries(OpenedProgram.file(opened.program, module).file);
  const numbered = OpenedProgram.syntax(opened.program).get("/project/src/main.ts").outcome.numbering;
  const [wrapper, left, right, , holder] = raw.tree.statements.nodes;
  function recordedUnion(row, type, bare, argumentNode, expectedOwner) {
    assert.equal(row.form.value.kind, "union");
    const native = typeShape.getUnionOrIntersectionTypes(type);
    assert.equal(row.form.value.members.length, native.length);
    for (const [index, arm] of native.entries()) {
      const branch = raw.types.types[row.form.value.members[index]];
      assert.deepEqual(raw.types.components[branch.component].path?.step, { kind: "union-member", index });
      const parameter = { module, node: expectedOwner.typeParameters.nodes[0].id };
      if (arm === bare) {
        assert.deepEqual(branch.form.value.parameter, parameter);
      } else {
        assert.equal(branch.form.value.kind, "declared");
        assert.deepEqual(branch.form.value.declaration, { module, node: wrapper.id });
        const [binding] = branch.form.value.arguments;
        assert.deepEqual(binding.parameter, { module, node: wrapper.typeParameters.nodes[0].id });
        assert.deepEqual(binding.explicitTypeNode, { module, node: numbered.ids.get(argumentNode) });
        assert.deepEqual(raw.types.types[binding.argument.value].form.value.parameter, parameter);
        const [actual] = typeShape.getTypeReferenceArgumentInfos(arm);
        assert.equal(actual.argument === bare && actual.scope === "local", true);
      }
    }
    assert.equal(deps.definitionOf({ module, node: expectedOwner.typeParameters.nodes[0].id }) !== undefined, true);
  }
  const { source, typeOf, methodOf, arrayRecipes } = await checkedSelectedMethods(fixture, snapshot);
  const [checkedWrapper, checkedLeft, checkedRight, , checkedHolder] = source.tree.statements.nodes;
  const recipes = await arrayRecipes(opened.program);
  const nativeWith = [];
  const boundVectors = [];
  for (const [owner, checkedOwner, property] of [[left, checkedLeft, "left"], [right, checkedRight, "right"], [holder, checkedHolder, "chosen"]]) {
    const receiverNode = ast.typeNode(numbered.nodes[owner.members.nodes.find(row => row.name.text === property).id]);
    const receiver = checker.getTypeFromTypeNode(receiverNode).type;
    const [argument] = typeShape.getTypeReferenceArgumentInfos(receiver);
    const actualReceiver = checkedOwner.members.nodes.find(row => row.name.text === property).type.tsonic.type.value;
    const nativeMembers = propertyRows(typeShape, receiver);
    for (const name of ["first", "second"]) {
      const method = numbered.nodes[left.members.nodes.find(row => row.name.text === name).id];
      const original = checker.getSignatureFromDeclaration(method);
      const [selected] = typeShape.getCallSignatures(nativeMembers.find(property => property.name === name).type);
      assert.equal(selected.target === original, true);
      const [oldFormal] = typeShape.getSignatureParameterInfos(original);
      const [selectedFormal] = typeShape.getSignatureParameterInfos(selected);
      const syntax = ast.typeNode(oldFormal.declaration);
      const grouping = ast.as.AsArrayTypeNode(syntax).ElementType;
      const union = ast.as.AsParenthesizedTypeNode(grouping).Type;
      const arms = ast.as.AsUnionTypeNode(union).Types.Nodes;
      const reference = ast.as.AsTypeReferenceNode(arms[name === "first" ? 0 : 1]);
      const argumentNode = reference.TypeArguments.Nodes[0];
      const originalUnion = typeShape.getTypeReferenceArgumentInfos(oldFormal.type)[0].argument;
      const selectedUnion = typeShape.getTypeReferenceArgumentInfos(selectedFormal.type)[0].argument;
      assert.equal(checker.getTypeFromTypeNode(union).type === originalUnion, true);
      const branchTypes = typeShape.getUnionOrIntersectionTypes(originalUnion);
      assert.equal(checker.getTypeFromTypeNode(arms[0]).type === branchTypes[0], name !== "first");
      assert.equal(originalUnion === selectedUnion, owner !== holder);
      const rawOriginal = raw.types.signatures.find(row => row.target === null && row.declaration?.node === numbered.ids.get(method));
      const originalRest = raw.types.types[rawOriginal.parameters[0].type];
      assert.equal(originalRest.form.value.kind, "merged-interface-dependency");
      recordedUnion(raw.types.types[originalRest.form.value.arguments[0]], originalUnion, argument.parameter, argumentNode, left);
      const signature = methodOf(actualReceiver, name);
      assert.equal(signature.declaration, checkedLeft.members.nodes.find(row => row.name.text === name).tsonic.definition);
      assert.equal(signature.parameters[0].kind, "rest");
      const restType = signature.parameters[0].type;
      const appliedRest = recipes.application(selectedFormal.type, restType, typeOf(restType).element);
      const boundUnion = typeOf(appliedRest.element);
      assert.equal(boundUnion.kind, "union");
      assert.equal(boundUnion.members.length, 2);
      const bare = boundUnion.members.find(arm => typeOf(arm).kind === "param");
      assert.deepEqual(typeOf(bare), { kind: "param", parameter: checkedOwner.typeParameters.nodes[0].tsonic.definition });
      assert.deepEqual(typeOf(boundUnion.members.find(arm => arm !== bare)), {
        kind: "declared", definition: checkedWrapper.tsonic.definition, facet: "instance", extent: null, arguments: [bare],
      });
      const selectedWith = recipes.method(appliedRest, "with");
      assert.equal(selectedWith.signature.parameters[1].type, appliedRest.element);
      boundVectors.push(selectedWith.signature.parameters[1].type);
      if (owner === left) nativeWith.push(selectedWith.native);
    }
  }
  assert.equal(nativeWith[0] === nativeWith[1], true);
  assert.equal(boundVectors[0], boundVectors[1]);
  assert.notEqual(boundVectors[0], boundVectors[2]);
  assert.notEqual(boundVectors[2], boundVectors[4]);
});

test("a crossed rest arm cannot borrow the same native declared reference through an alias", async () => {
  const fixture = await loadFrontFixture();
  const foundation = fixture.sdk.barebonesLibContent.replace(" [n: number]: T;", "");
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    export interface Wrapped<V> {}
    type Identity<V> = V;
    export interface Box<T> {
      anchor: Box<T>; direct: Wrapped<T>;
      crossed(...items: (Identity<Wrapped<T>> | T)[]): boolean;
    }
    export interface Box<T> {}
  ` }, libraries: [{ name: "lib.es5.d.ts", text: foundation },
    { name: "lib.es2023.array.d.ts", text: "interface Array<T> { with(index: number, value: T): boolean; }" }] });
  const { deps, program } = fixture.openAndCapture(snapshot);
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, module).file;
  const { ast } = checked;
  const { checker, typeShape } = checked.getSourceFileQueries(file);
  const owner = ast.children(file).filter(node => ast.kindName(node) === "KindInterfaceDeclaration")[1];
  const members = ast.children(owner);
  const [anchor, direct] = members.filter(node => ast.kindName(node) === "KindPropertySignature").map(node => ast.typeNode(node));
  const method = members.find(node => ast.kindName(node) === "KindMethodSignature");
  const original = checker.getSignatureFromDeclaration(method);
  const receiver = checker.getTypeFromTypeNode(anchor).type;
  const [selected] = typeShape.getCallSignatures(propertyRows(typeShape, receiver).find(row => row.name === "crossed").type);
  const [old] = typeShape.getSignatureParameterInfos(original);
  const [applied] = typeShape.getSignatureParameterInfos(selected);
  const wrapped = ast.as.AsArrayTypeNode(ast.typeNode(old.declaration)).ElementType;
  const syntax = ast.as.AsParenthesizedTypeNode(wrapped).Type;
  const [crossed] = ast.as.AsUnionTypeNode(syntax).Types.Nodes;
  const fromOtherUse = checker.getTypeFromTypeNode(direct).type;
  assert.equal(selected.target === original && old.type === applied.type, true);
  assert.equal(checker.getTypeFromTypeNode(crossed).type === fromOtherUse, true);
  const [element] = typeShape.getTypeReferenceArgumentInfos(applied.type);
  assert.equal(typeShape.getUnionOrIntersectionTypes(element.argument).includes(fromOtherUse), true);
  assert.equal(checker.getSymbolAtLocation(ast.as.AsTypeReferenceNode(crossed).TypeName) === checker.getTypeSymbol(fromOtherUse), false);
  assert.throws(() => captureSingleModule(fixture.front, deps, program, module), /a merged type parameter requires its actual selected declaration association/u);
});

test("the composed rest preserves the original authored argument reader stop", async () => {
  const fixture = await loadFrontFixture();
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    export interface Wrapped<V> {}
    export interface Box<T> {
      anchor: Box<T>;
      join(...items: (T | Wrapped<T>)[]): boolean;
      later: boolean;
    }
    export interface Box<T> {}
  ` }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent.replace(" [n: number]: T;", "") }] });
  const { deps, program, set } = fixture.openAndCapture(snapshot);
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const { ast, getSourceFileQueries } = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, module).file;
  const [, owner] = ast.children(file).filter(node => ast.kindName(node) === "KindInterfaceDeclaration");
  const members = ast.children(owner);
  const method = members.find(node => ast.kindName(node) === "KindMethodSignature");
  const { checker } = getSourceFileQueries(file);
  const [formal] = getSourceFileQueries(file).typeShape.getSignatureParameterInfos(checker.getSignatureFromDeclaration(method));
  const grouping = ast.as.AsArrayTypeNode(ast.typeNode(formal.declaration)).ElementType;
  const union = ast.as.AsParenthesizedTypeNode(grouping).Type;
  const [bare, reference] = ast.as.AsUnionTypeNode(union).Types.Nodes;
  const argument = ast.as.AsTypeReferenceNode(reference).TypeArguments.Nodes[0];
  const checkpoint = ast.typeNode(members.filter(node => ast.kindName(node) === "KindPropertySignature")[1]);
  const stop = new Error("original composed rest argument reader stop");
  const reads = [];
  const observed = OpenedProgram.create({ ...OpenedProgram.checked(program), getSourceFileQueries(sourceFile) {
    const queries = getSourceFileQueries(sourceFile);
    if (sourceFile !== file) return queries;
    return { ...queries, checker: { ...checker, acquireSourceType: observeSourceType(checker, request => {
      if (request.kind !== "annotation") return;
      const { node } = request;
      if (node === bare || node === argument || node === reference || node === checkpoint) reads.push(node);
      if (node === argument) throw stop;
    }) } };
  } }, OpenedProgram.table(program), set.modules.map(entry =>
    OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
  OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
  assert.throws(() => captureSingleModule(fixture.front, deps, observed, module), error => error === stop);
  assert.equal(reads.length === 2 && reads[0] === bare && reads[1] === argument, true);
});

for (const scenario of ["direct", "crossed", "stop"]) test("a composed receiver uses its own neutral result and selected binding: " + scenario, async () => {
  const fixture = await loadFrontFixture();
  const library = "lib.es2023.array.d.ts";
  const opposite = scenario === "crossed" ? "crossed(): Identity<T | undefined>;" : "";
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    export interface Wrapped<V> {}
    export interface Box<T> { anchor: Box<T>; collect(...items: (Wrapped<T> | T)[]): boolean; }
    export interface Box<T> {}
  ` }, libraries: [
    { name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent.replace(" [n: number]: T;", "") },
    { name: library, text: `type Identity<X> = X; interface Array<T> { last(): T | undefined; ${opposite} }` },
  ] });
  const { deps, program, set } = fixture.openAndCapture(snapshot);
  const module = snapshot.entryPoint;
  const libraryModule = fixture.moduleOf(fixture.packageOf("/checker"), library);
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const file = OpenedProgram.file(program, module).file;
  const libraryFile = OpenedProgram.file(program, libraryModule).file;
  const checked = OpenedProgram.checked(program);
  const { ast } = checked;
  const { checker, typeShape } = checked.getSourceFileQueries(file);
  const [, box] = ast.children(file).filter(node => ast.kindName(node) === "KindInterfaceDeclaration");
  const [anchor, collect] = ast.children(box).filter(node => ["KindPropertySignature", "KindMethodSignature"].includes(ast.kindName(node)));
  const annotation = ast.typeNode(anchor);
  const receiver = checker.getTypeFromTypeNode(annotation).type;
  const [appliedCollect] = typeShape.getCallSignatures(propertyRows(typeShape, receiver).find(row => row.name === "collect").type);
  assert.equal(appliedCollect.target === checker.getSignatureFromDeclaration(collect), true);
  const [rest] = typeShape.getSignatureParameterInfos(appliedCollect);
  const [actualElement] = typeShape.getTypeReferenceArgumentInfos(rest.type);
  const [bare, reference] = typeShape.getUnionOrIntersectionTypes(actualElement.argument);
  const array = ast.children(libraryFile).find(node => ast.kindName(node) === "KindInterfaceDeclaration");
  const [method, counter] = ast.children(array).filter(node => ast.kindName(node) === "KindMethodSignature");
  const methodSignature = name => typeShape.getCallSignatures(propertyRows(typeShape, rest.type).find(row => row.name === name).type)[0];
  const selected = methodSignature("last");
  const original = checker.getSignatureFromDeclaration(method);
  const authored = ast.typeNode(method);
  const oldResult = checker.getReturnTypeOfSignature(original)?.type;
  const selectedResult = checker.getReturnTypeOfSignature(selected)?.type;
  const oldArms = typeShape.getUnionOrIntersectionTypes(oldResult);
  const selectedArms = typeShape.getUnionOrIntersectionTypes(selectedResult);
  const [undefinedType] = oldArms.filter(type => typeShape.intrinsicNullishFlags(type).undefined);
  const [originalBinder] = oldArms.filter(type => type !== undefinedType);
  assert.equal(selected.target === original && selected.mapper !== undefined, true);
  assert.equal(checker.getTypeFromTypeNode(authored).type === oldResult, true);
  assert.equal(oldArms.length === 2 && selectedArms.length === 3 && bare !== originalBinder, true);
  assert.equal(selectedArms.includes(undefinedType) && selectedArms.includes(bare) && selectedArms.includes(reference), true);
  const stop = new Error("original composed receiver result reader stop");
  if (scenario === "stop") {
    const reads = [];
    const observed = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
      const queries = checked.getSourceFileQueries(sourceFile);
      if (sourceFile !== libraryFile) return queries;
      return { ...queries, checker: { ...checker, acquireSourceType: observeSourceType(checker, request => {
        if (request.kind === "signature-return") {
          const { signature } = request;
          if (signature === selected || signature === original) reads.push(signature === selected ? "selected" : "original");
          if (signature === original) throw stop;
        } else if (request.kind === "annotation" && request.node === authored) reads.push("annotation");
      }) }, typeShape: { ...typeShape, getUnionOrIntersectionTypes(type) {
        if (type === selectedResult) reads.push("applied union");
        return typeShape.getUnionOrIntersectionTypes(type);
      } } };
    } }, OpenedProgram.table(program), set.modules.map(entry =>
      OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
    OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
    assert.throws(() => captureSingleModule(fixture.front, deps, observed, libraryModule), error => error === stop);
    assert.deepEqual(reads, ["original"]);
    return;
  }
  const captured = captureSingleModule(fixture.front, deps, program, libraryModule);
  assert.equal(captured.kind, "ok");
  const raw = captured.value;
  const libNumbered = OpenedProgram.syntax(program).get("/checker/" + library).outcome.numbering;
  const rawOriginal = raw.types.signatures.find(row => row.target === null && row.declaration?.node === libNumbered.ids.get(method));
  const form = raw.types.types[rawOriginal.result.value].form.value;
  assert.equal(form.kind, "union");
  assert.equal(form.members.length, oldArms.length);
  for (const [index, arm] of oldArms.entries()) {
    const row = raw.types.types[form.members[index]];
    assert.deepEqual(rawComponentPath(raw.types.components, raw.types.components[row.component]), [
      { kind: "result", signature: rawOriginal.id }, { kind: "union-member", index },
    ]);
    if (arm === undefinedType) assert.deepEqual(row.form.value, { kind: "scalar", scalar: "undefined" });
    else assert.deepEqual(row.form.value.parameter, { module: libraryModule, node: libNumbered.ids.get(ast.typeParameters(array)[0]) });
  }
  const { source, typeOf, methodOf, arrayRecipes } = await checkedSelectedMethods(fixture, snapshot, module);
  const [wrapper, owner] = source.tree.statements.nodes;
  const actual = owner.members.nodes.find(member => member.name.text === "anchor").type.tsonic.type.value;
  const applied = methodOf(actual, "collect").parameters[0].type;
  const recipes = await arrayRecipes(program);
  const restType = recipes.application(rest.type, applied, typeOf(applied).element);
  assert.equal(restType.slot.argument === actualElement.argument, true);
  const reached = recipes.method(restType, "last");
  assert.equal(reached.native === selected, true);
  const last = reached.signature;
  const resultType = typeOf(last.result);
  assert.equal(resultType.kind, "optional");
  assert.equal(resultType.value, restType.element);
  const resultUnion = typeOf(resultType.value);
  assert.equal(resultUnion.kind, "union");
  const exposed = resultUnion.members.find(arm => typeOf(arm).kind === "param");
  assert.deepEqual(typeOf(exposed), { kind: "param", parameter: owner.typeParameters.nodes[0].tsonic.definition });
  const wrapped = resultUnion.members.find(arm => arm !== exposed);
  assert.deepEqual(typeOf(wrapped), { kind: "declared", definition: wrapper.tsonic.definition, facet: "instance", extent: null, arguments: [exposed] });
  if (scenario !== "crossed") return;
  const oppositeSignature = methodSignature("crossed");
  assert.equal(oppositeSignature.target === checker.getSignatureFromDeclaration(counter) && oppositeSignature.target !== original, true);
  assert.equal(checker.getReturnTypeOfSignature(oppositeSignature)?.type === selectedResult, true);
  const crossedMember = recipes.method(restType, "crossed");
  assert.equal(crossedMember.native === oppositeSignature, true);
  const crossed = crossedMember.signature;
  assert.notEqual(crossed.declaration, last.declaration);
  assert.notEqual(crossed.id, last.id);
  assert.equal(crossed.result, last.result);
});

test("a selected generic return captures tuple slots, not numeric-looking properties", async () => {
  const fixture = await loadFrontFixture();
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    export interface Endpoint<V> {}
    export interface Box<T> { entries(): Endpoint<[number, T]>; left: Box<T>; }
    export interface Box<T> { right: Box<T>; }
    export interface Holder<U> {}
    export interface Holder<U> { chosen: Box<U>; }
    export type Pair = [number, boolean];
    export type ReadonlyPair = readonly [number, boolean];
    export type Lookalike = { "0": number; "1": boolean; length: number };
    export type Nested = [[number, boolean], [number, boolean]];
  ` }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { captured, deps, interner, opened } = fixture.captureModulesOf(snapshot);
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const { raw, definitions, text: source } = captured.find(entry => entry.module === module);
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const { ast, getSourceFileQueries } = OpenedProgram.checked(opened.program);
  const { checker, typeShape } = getSourceFileQueries(OpenedProgram.file(opened.program, module).file);
  const numbered = OpenedProgram.syntax(opened.program).get("/project/src/main.ts").outcome.numbering;
  const [, left, right, , holder, pair, readonly, lookalike, nested] = raw.tree.statements.nodes;
  const method = numbered.nodes[left.members.nodes[0].id];
  const original = checker.getSignatureFromDeclaration(method);
  const syntax = ast.as.AsTypeReferenceNode(ast.typeNode(method)).TypeArguments.Nodes[0];
  const authored = ast.as.AsTupleTypeNode(syntax).Elements.Nodes;
  const [originalArgument] = typeShape.getTypeReferenceArgumentInfos(checker.getReturnTypeOfSignature(original)?.type);
  const originalTuple = checker.getTypeFromTypeNode(syntax).type;
  assert.equal(originalTuple === originalArgument.argument && typeShape.isTuple(originalTuple), true);
  const oldSlots = typeShape.getTupleInfo(originalTuple).elements;
  for (const [index, slot] of oldSlots.entries()) {
    assert.equal(slot.type === checker.getTypeFromTypeNode(authored[index]).type, true);
    assert.equal(slot.declaration, undefined);
  }

  const { createTypeConversion, convertRawType } = await import("../../packages/host/dist/front/type-conversion.js");
  const conversion = createTypeConversion(deps, raw);
  const authoredRow = node => raw.types.types.find(row => row.authoredTypeNode?.module === module && row.authoredTypeNode.node === node);
  function verifyTuple(signature, owner) {
    const result = raw.types.types[signature.result.value];
    const [argument] = result.form.value.arguments;
    assert.deepEqual(argument.explicitTypeNode, { module, node: numbered.ids.get(syntax) });
    const tuple = raw.types.types[argument.argument.value];
    assert.equal(tuple.authoredTypeNode, null);
    assert.equal(tuple.form.value.kind, "tuple");
    assert.equal(tuple.form.value.readonly, false);
    assert.equal(tuple.form.value.elements.length, 2);
    const slots = tuple.form.value.elements.map((slot, index) => {
      assert.equal(slot.kind, "required");
      assert.equal(slot.declaration, null);
      const row = raw.types.types[slot.type];
      assert.equal(row.component, slot.component);
      assert.deepEqual(rawComponentPath(raw.types.components, raw.types.components[row.component]), [
        { kind: "result", signature: signature.id }, { kind: "argument-place", index: 0 }, { kind: "tuple-element", index },
      ]);
      return row.form.value;
    });
    const parameter = { module, node: owner.typeParameters.nodes[0].id };
    assert.deepEqual(slots, [{ kind: "scalar", scalar: "number" }, { kind: "parameter", parameter, constraint: null, default: null }]);
    const converted = convertRawType(conversion, result.id);
    assert.equal(converted.kind, "complete");
    const { terms } = fixture.types.viewTypes(interner);
    const term = terms[terms[converted.value.type].arguments[0]];
    assert.equal(term.kind, "tuple");
    assert.equal(term.readonly, false);
    assert.deepEqual(term.elements.map(slot => [slot.kind, slot.declaration, terms[slot.type]]), [
      ["required", null, { kind: "primitive", primitive: "float64" }],
      ["required", null, { kind: "param", parameter: deps.definitionOf(parameter) }],
    ]);
    return tuple;
  }
  const signatures = [];
  const selectedTuples = [];
  const originalRow = raw.types.signatures.find(row => row.target === null && row.declaration?.node === left.members.nodes[0].id);
  const originalRawTuple = verifyTuple(originalRow, left);
  const { source: checkedSource, typeOf, methodOf } = await checkedSelectedMethods(fixture, snapshot);
  const [endpoint, checkedLeft, checkedRight, , checkedHolder] = checkedSource.tree.statements.nodes;
  const originalDefinition = checkedLeft.members.nodes[0].tsonic.definition;
  for (const [owner, checkedOwner, name] of [[left, checkedLeft, "left"], [right, checkedRight, "right"], [holder, checkedHolder, "chosen"]]) {
    const member = owner.members.nodes.find(row => row.name.text === name);
    const annotation = ast.typeNode(numbered.nodes[member.id]);
    const receiver = checker.getTypeFromTypeNode(annotation).type;
    const [binding] = typeShape.getTypeReferenceArgumentInfos(receiver);
    const [signature] = typeShape.getCallSignatures(propertyRows(typeShape, receiver).find(row => row.name === "entries").type);
    const [argument] = typeShape.getTypeReferenceArgumentInfos(checker.getReturnTypeOfSignature(signature)?.type);
    const slots = typeShape.getTupleInfo(argument.argument).elements;
    assert.equal(signature.target === original && signature.mapper !== undefined, true);
    assert.equal(typeShape.getTypeReferenceTarget(argument.argument) === typeShape.getTypeReferenceTarget(originalTuple), true);
    assert.equal(slots[0].type === oldSlots[0].type && slots[1].type === binding.argument, true);
    assert.equal(argument.argument === originalTuple, owner !== holder);
    signatures.push(signature);
    const checkedReceiver = checkedOwner.members.nodes.find(row => row.name.text === name).type.tsonic.type.value;
    const applied = methodOf(checkedReceiver, "entries");
    assert.equal(applied.declaration, originalDefinition);
    const result = typeOf(applied.result);
    assert.equal(result.kind, "declared");
    assert.equal(result.definition, endpoint.tsonic.definition);
    assert.equal(result.arguments.length, 1);
    const [identity] = result.arguments;
    const tuple = typeOf(identity);
    assert.equal(tuple.kind, "tuple");
    assert.equal(tuple.readonly, false);
    assert.deepEqual(tuple.elements.map(slot => [slot.kind, slot.declaration, typeOf(slot.type)]), [
      ["required", null, { kind: "primitive", primitive: "float64" }],
      ["required", null, { kind: "param", parameter: checkedOwner.typeParameters.nodes[0].tsonic.definition }],
    ]);
    selectedTuples.push(identity);
  }
  assert.equal(signatures[0] === signatures[1], true);
  assert.equal(new Set(selectedTuples).size, selectedTuples.length);
  const pairType = checker.getTypeFromTypeNode(numbered.nodes[pair.type.id]).type;
  const readonlyType = checker.getTypeFromTypeNode(numbered.nodes[readonly.type.id]).type;
  const objectType = checker.getTypeFromTypeNode(numbered.nodes[lookalike.type.id]).type;
  assert.equal(typeShape.getTypeReferenceTarget(readonlyType) !== typeShape.getTypeReferenceTarget(pairType), true);
  assert.equal(typeShape.isTuple(objectType), false);
  const objectFields = propertyRows(typeShape, objectType);
  for (const [index, slot] of typeShape.getTupleInfo(pairType).elements.entries())
    assert.equal(objectFields.find(field => field.name === String(index)).type === slot.type, true);
  assert.equal(authoredRow(pair.type.id).form.value.kind, "tuple");
  assert.equal(authoredRow(pair.type.id).form.value.readonly, false);
  assert.equal(authoredRow(readonly.type.id).form.value.readonly, true);
  assert.equal(authoredRow(lookalike.type.id).form.value.kind, "structure");
  const object = convertRawType(conversion, authoredRow(lookalike.type.id).id);
  assert.equal(object.kind, "complete");
  assert.equal(fixture.types.viewTypes(interner).terms[object.value.type].kind, "shape");

  const tuple = authoredRow(pair.type.id);
  const [first, second] = tuple.form.value.elements;
  const arenaSizes = () => {
    const { terms, signatures } = fixture.types.viewTypes(interner);
    return [terms.length, signatures.length];
  };
  const before = arenaSizes();
  const foreign = authoredRow(readonly.type.id);
  const [nestedLeft, nestedRight] = authoredRow(nested.type.id).form.value.elements.map(slot => raw.types.types[slot.type]);
  const originalComponent = raw.types.components[nestedLeft.component];
  const appliedComponent = raw.types.components[nestedRight.component];
  assert.deepEqual(originalComponent.root, appliedComponent.root);
  assert.notDeepEqual(originalComponent.path, appliedComponent.path);
  assert.notDeepEqual(raw.types.components[foreign.component].root, raw.types.components[tuple.component].root);
  for (const [owner, elements, error] of [
    [tuple, [undefined, second], /a captured tuple requires its actual ordered unlabelled slots/u],
    [tuple, [{ ...first, kind: "optional" }, second], /a captured tuple requires its actual ordered unlabelled slots/u],
    [tuple, [{ ...first, acceptsOmission: true }, second], /a captured tuple requires its actual ordered unlabelled slots/u],
    [tuple, [{ ...first, type: second.type }, second], /actual type component/u],
    [tuple, [second, first], /actual type component/u],
    [tuple, foreign.form.value.elements, /actual type component/u],
    [nestedRight, nestedLeft.form.value.elements, /actual type component/u],
  ]) {
    const rows = [...raw.types.types];
    rows[owner.id] = { ...owner, form: { kind: "available", value: { ...owner.form.value, elements } } };
    const corrupted = createTypeConversion(deps, { ...raw, types: { ...raw.types, types: rows } });
    assert.throws(() => convertRawType(corrupted, owner.id), error);
    assert.deepEqual(arenaSizes(), before);
    assert.equal(corrupted.convertedTypes.size, 0);
    assert.equal(corrupted.convertedSignatures.size, 0);
  }
  const displaced = [...raw.types.components];
  const firstPosition = displaced[first.component];
  displaced[first.component] = { ...firstPosition,
    path: { ...firstPosition.path, step: { kind: "tuple-element", index: -0 } } };
  const noncanonical = createTypeConversion(deps, { ...raw, types: { ...raw.types, components: displaced } });
  assert.throws(() => convertRawType(noncanonical, tuple.id), /actual type component/u);
  assert.deepEqual(arenaSizes(), before);
  const crossed = [...raw.types.components];
  crossed[nestedRight.component] = { ...appliedComponent, id: originalComponent.id };
  const crossedTypes = [...raw.types.types];
  crossedTypes[nestedRight.id] = { ...nestedRight, form: { kind: "available",
    value: { ...nestedRight.form.value, elements: nestedLeft.form.value.elements } } };
  const crossedConversion = createTypeConversion(deps, { ...raw,
    types: { ...raw.types, components: crossed, types: crossedTypes } });
  assert.throws(() => convertRawType(crossedConversion, nestedRight.id), /actual captured type and component/u);
  assert.deepEqual(arenaSizes(), before);
  assert.equal(crossedConversion.convertedTypes.size + crossedConversion.convertedSignatures.size, 0);
  const clonedComponents = createTypeConversion(deps, { ...raw,
    types: { ...raw.types, components: raw.types.components.map(component => structuredClone(component)) } });
  assert.equal(convertRawType(clonedComponents, originalRawTuple.id).kind, "complete");

  const [firstNested] = nestedLeft.form.value.elements;
  const originalPosition = raw.types.components[firstNested.component];
  let slotReads = 0;
  let prefixReads = 0;
  const path = { ...originalPosition.path, get prefix() { prefixReads += 1; return originalPosition.path.prefix; } };
  const components = [...raw.types.components];
  components[firstNested.component] = { ...originalPosition, path };
  const slots = [...nestedLeft.form.value.elements];
  slots[0] = { ...firstNested, get type() { slotReads += 1; return firstNested.type; } };
  const rows = [...raw.types.types];
  rows[nestedLeft.id] = { ...nestedLeft, form: { kind: "available", value: { ...nestedLeft.form.value, elements: slots } } };
  const subject = { ...raw, types: { ...raw.types, types: rows, components } };
  const baseline = arenaSizes();
  for (const [maximumWork, observed] of [[0, [0, 0]], [1, [1, 0]], [2, [1, 1]]]) {
    slotReads = 0;
    prefixReads = 0;
    const limited = createTypeConversion({ ...deps, typeWork: fixture.lowerDepsFor(definitions, interner, source, { maximumWork }).typeWork }, subject);
    const stop = convertRawType(limited, nestedLeft.id);
    assert.deepEqual(stop, { kind: "resource-limit", dimension: "work", maximum: maximumWork });
    assert.deepEqual([slotReads, prefixReads], observed);
    assert.equal(convertRawType(limited, nestedLeft.id), stop);
    assert.deepEqual([slotReads, prefixReads], observed);
    assert.deepEqual(arenaSizes(), baseline);
    assert.equal(limited.convertedTypes.size + limited.convertedSignatures.size, 0);
  }
});

for (const wrapped of [false, true]) test(wrapped ? "a same-pointer alias cannot authorize a projected tuple binder" :
  "tuple slot admissions stop before the original authored slot reader", async () => {
  const { ast, checker, typeShape, receiver, original, selected, declaration: method, capture, limits } = await selectedInterfaceMember("entries",
    `entries(): Endpoint<[number, ${wrapped ? "Identity<T>" : "T"}, boolean]>;`, "interface Endpoint<V> {}");
  const syntax = ast.as.AsTypeReferenceNode(ast.typeNode(method)).TypeArguments.Nodes[0];
  const [first, binder, later] = ast.as.AsTupleTypeNode(syntax).Elements.Nodes;
  const [receiverBinding] = typeShape.getTypeReferenceArgumentInfos(receiver);
  const returned = checker.getReturnTypeOfSignature(selected)?.type;
  const originalReturn = checker.getReturnTypeOfSignature(original)?.type;
  assert.equal(selected.target === original && returned !== originalReturn, true);
  const tuple = typeShape.getTypeReferenceArgumentInfos(originalReturn)[0].argument;
  const selectedTuple = typeShape.getTypeReferenceArgumentInfos(returned)[0].argument;
  assert.equal(checker.getTypeFromTypeNode(syntax).type === tuple, true);
  assert.equal(typeShape.getTupleInfo(tuple).elements[1].type === receiverBinding.parameter, true);
  assert.equal(typeShape.getTupleInfo(selectedTuple).elements[1].type === receiverBinding.argument, true);
  assert.equal(checker.getTypeFromTypeNode(binder).type === receiverBinding.parameter, true);
  const stop = new Error("original tuple slot reader stop");
  let tupleReads = 0;
  let propertyReads = 0;
  const read = [];
  const shape = { getTupleInfo(type) {
      if (type === tuple) tupleReads += 1;
      return typeShape.getTupleInfo(type);
    }, getStructuredInventory(type, admit) {
      if (type === tuple || type === selectedTuple) propertyReads += 1;
      return typeShape.getStructuredInventory(type, admit);
  } };
  const query = { acquireSourceType: observeSourceType(checker, request => {
      if (request.kind !== "annotation") return;
      const { node } = request;
      if (node === first || node === binder || node === later) read.push(node);
      if (node === binder && !wrapped) throw stop;
  }) };
  const run = (limit, maximum) => capture(query, limit === undefined ? limits : { ...limits, [limit]: maximum }, shape);
  if (wrapped) {
    assert.throws(() => run(), /projected tuple slot requires its actual authored binder/u);
    assert.equal(propertyReads, 0);
    assert.equal(read.filter(node => node === later).length, 1);
    assert.equal(read.indexOf(binder) > read.indexOf(first), true);
    return;
  }
  for (const [limit, maximum] of [["maximumCapturedFactsPerModule", 117], ["maximumCapturedEdgesPerModule", 181]]) {
    primeCaptureReader(cap => run(limit, cap), limits[limit], stop);
    tupleReads = 0;
    propertyReads = 0;
    read.length = 0;
    const refused = run(limit, maximum - 1);
    assert.equal(refused.kind, "refused");
    assert.equal(refused.diagnostics.at(-1).code.name, "TSONIC_COMPILER_RESOURCE_LIMIT");
    assert.deepEqual(refused.diagnostics.at(-1).arguments, [
      { kind: "text", value: "front." + limit }, { kind: "number", value: maximum - 1 },
    ]);
    assert.equal(tupleReads, 3);
    assert.equal(propertyReads, 0);
    assert.equal(read.length === 1 && read[0] === first, true);
    tupleReads = 0;
    propertyReads = 0;
    read.length = 0;
    assert.throws(() => run(limit, maximum), error => error === stop);
    assert.equal(tupleReads, 3);
    assert.equal(propertyReads, 0);
    assert.equal(read.length === 2 && read[0] === first && read[1] === binder, true);
  }
});

test("checked declarations retain mutable and readonly authored tuples", async () => {
  const fixture = await loadFrontFixture();
  const actual = fixture.checkedModuleOf("export type Pair = [number, boolean]; export type ReadonlyPair = readonly [number, boolean];");
  const [plain, frozen] = actual.checked.tree.statements.nodes;
  assert.equal(plain.type.kind, "TupleType");
  assert.equal(frozen.type.kind, "TypeOperator");
  assert.equal(frozen.type.operator, "ReadonlyKeyword");
  assert.equal(frozen.type.type.kind, "TupleType");
  for (const [annotation, isReadonly] of [[plain.type, false], [frozen.type, true]]) {
    const tuple = fixture.types.readType(actual.interner, annotation.tsonic.type.value);
    assert.equal(tuple.kind, "tuple");
    assert.equal(tuple.readonly, isReadonly);
    assert.deepEqual(tuple.elements.map(slot => fixture.types.readType(actual.interner, slot.type)), [
      { kind: "primitive", primitive: "float64" }, { kind: "primitive", primitive: "bool" },
    ]);
  }
});

test("a natively flattened tuple cannot stand in for the authored slot vector", async () => {
  const fixture = await loadFrontFixture();
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": "export type Flattened = [number, ...[boolean, string]];" },
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { deps, program } = fixture.openAndCapture(snapshot);
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, module).file;
  const { ast } = checked;
  const { checker, typeShape } = checked.getSourceFileQueries(file);
  const declaration = ast.children(file).find(node => ast.kindName(node) === "KindTypeAliasDeclaration");
  const syntax = ast.typeNode(declaration);
  const tuple = checker.getTypeFromTypeNode(syntax).type;
  assert.equal(typeShape.isTuple(tuple), true);
  assert.equal(ast.as.AsTupleTypeNode(syntax).Elements.Nodes.length, 2);
  assert.equal(typeShape.getTupleInfo(tuple).elements.length, 3);
  assert.throws(() => captureSingleModule(fixture.front, deps, program, module), /actual unflattened authored slots/u);
});

for (const forged of [false, true]) test(forged ? "an alias result cannot borrow the same native declared result" :
  "a declared result stops at the exact original signature reader", async () => {
  const syntax = forged ? "Alias<T>" : "Endpoint<T>";
  const probe = await selectedInterfaceMember("values", `values(): ${syntax};`, "interface Endpoint<V> {} type Alias<V> = Endpoint<V>;");
  const { ast, checker, typeShape, selected, original, declaration: method, capture } = probe;
  const result = ast.typeNode(method);
  const authored = ast.as.AsTypeReferenceNode(result);
  const returned = checker.getReturnTypeOfSignature(selected)?.type;
  const originalReturn = checker.getReturnTypeOfSignature(original)?.type;
  assert.equal(selected.target === original && returned !== originalReturn, true);
  assert.equal(originalReturn === checker.getTypeFromTypeNode(result).type, true);
  const [argument] = typeShape.getTypeReferenceArgumentInfos(originalReturn);
  const [applied] = typeShape.getTypeReferenceArgumentInfos(returned);
  const [binder] = authored.TypeArguments.Nodes;
  assert.equal(argument.argument === checker.getTypeFromTypeNode(binder).type, true);
  assert.equal(typeShape.isTuple(applied.argument), true);
  assert.equal(checker.getSymbolAtLocation(authored.TypeName) === checker.getTypeSymbol(typeShape.getTypeReferenceTarget(returned)), !forged);
  if (forged) {
    const reads = [];
    const captured = capture({ acquireSourceType: observeSourceType(checker, request => {
      if (request.kind === "signature-return" && request.signature === selected) reads.push("selected");
      if (request.kind === "signature-return" && request.signature === original) reads.push("original");
      if (request.kind === "annotation" && request.node === result) reads.push("annotation");
      if (request.kind === "annotation" && request.node === binder) reads.push("binder");
    }) });
    assert.equal(captured.kind, "ok");
    assert.deepEqual(reads, ["original", "binder", "selected"]);
    const raw = captured.value;
    const [use] = raw.memberUses;
    const callable = raw.types.types[use.read].form.value;
    const [method] = raw.types.members[callable.inventory].calls;
    const answer = raw.types.types[raw.types.signatures[method].result.value].form.value;
    assert.equal(answer.kind, "declared");
    assert.equal(answer.arguments[0].explicitTypeNode, null);
    assert.equal(raw.types.types[answer.arguments[0].argument.value].form.value.kind, "tuple");
    return;
  }
  assertSelectedResultStop(probe, original, selected, [result, binder], 88, 108);
});

test("an alias-wrapped result cannot borrow a matching inner union by native pointer", async () => {
  const { ast, checker, typeShape, receiver, selected, original, declaration, capture } = await selectedInterfaceMember("at",
    "at(index: number): PickSecond<T | undefined,T | undefined>;", "type PickSecond<Ignored,Chosen> = Chosen;");
  const syntax = ast.typeNode(declaration);
  const [unrelated, inner] = ast.as.AsTypeReferenceNode(syntax).TypeArguments.Nodes;
  const old = checker.getTypeFromTypeNode(inner).type;
  assert.equal(ast.kindName(inner), "KindUnionType");
  assert.equal(checker.getTypeFromTypeNode(unrelated).type === old, true);
  assert.equal(checker.getTypeFromTypeNode(syntax).type === old, true);
  assert.equal(selected.target === original, true);
  assert.equal(checker.getReturnTypeOfSignature(original)?.type === old, true);
  const [slot] = typeShape.getTypeReferenceArgumentInfos(receiver);
  const applied = checker.getReturnTypeOfSignature(selected)?.type;
  assert.equal(typeShape.getUnionOrIntersectionTypes(applied).includes(slot.argument), true);
  const reads = [];
  assert.throws(() => capture({ acquireSourceType: observeSourceType(checker, request => {
    if (request.kind === "signature-return" && request.signature === selected) reads.push("selected");
    if (request.kind === "signature-return" && request.signature === original) reads.push("original");
    if (request.kind === "annotation" && request.node === inner) reads.push("inner");
    if (request.kind === "annotation" && request.node === unrelated) reads.push("unrelated");
  }) }), /a tuple requires its actual authored, projected or inferred destructuring association/u);
  assert.deepEqual(reads, ["original", "inner", "selected"]);
});

test("the exact union result limits preserve the original signature reader stop", async () => {
  const probe = await selectedInterfaceMember("at", "at(index: number): T | undefined;");
  const { ast, checker, typeShape, receiver, original, selected, declaration: method } = probe;
  const syntax = ast.typeNode(method);
  const [parameter, absent] = ast.as.AsUnionTypeNode(syntax).Types.Nodes;
  const [slot] = typeShape.getTypeReferenceArgumentInfos(receiver);
  assert.equal(checker.getReturnTypeOfSignature(original)?.type === checker.getTypeFromTypeNode(syntax).type, true);
  assert.equal(typeShape.getUnionOrIntersectionTypes(checker.getReturnTypeOfSignature(selected)?.type).includes(slot.argument), true);
  assertSelectedResultStop(probe, original, selected, [syntax, parameter, absent], 109, 124);
});

test("a method's type parameter and same-named value formal remain different declarations", async () => {
  const fixture = await loadFrontFixture();
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    export class Box<T> {
      value<U,V>(U:U):U{return U;}
      other<U>(U:boolean, item:U):U{return item;}
    }
  ` }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { deps, program, set } = fixture.openAndCapture(snapshot);
  const captured = captureSingleModule(fixture.front, deps, program, snapshot.entryPoint);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const raw = captured.value;
  const [value, other] = raw.tree.statements.nodes[0].members.nodes;
  const form = node => raw.types.types[raw.annotations.find(row => row.node === node.id).type].form.value;
  for (const method of [value, other]) {
    const typeParameter = method.typeParameters.nodes[0];
    for (const type of [method.type, method.parameters.nodes.at(-1).type]) {
      assert.equal(form(type).kind, "parameter");
      assert.deepEqual(form(type).parameter, { module: raw.module, node: typeParameter.id });
    }
  }
  assert.deepEqual(form(other.parameters.nodes[0].type), { kind: "scalar", scalar: "boolean" });
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, snapshot.entryPoint).file;
  const { ast } = checked;
  const { checker } = checked.getSourceFileQueries(file);
  const klass = ast.children(file).find(node => ast.kindName(node) === "KindClassDeclaration");
  const [first, second] = ast.children(klass).filter(node => ast.kindName(node) === "KindMethodDeclaration");
  const [firstBinder, peerBinder] = ast.typeParameters(first);
  const symbol = checker.getSymbolAtLocation(ast.name(firstBinder));
  const valueFormal = checker.getSymbolValueDeclaration(symbol);
  assert.equal(ast.kindName(valueFormal), "KindParameter");
  assert.equal(ast.parent(valueFormal) === first, true);
  for (const [crossedBinder, diagnostic] of [[peerBinder, /original checker symbol/u],
    [ast.typeParameters(second)[0], /same callable/u]]) {
    const crossed = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
      const views = checked.getSourceFileQueries(sourceFile);
      if (sourceFile !== file) return views;
      return { ...views, checker: { ...views.checker, getSymbolDeclarations(requested) {
        return requested === symbol ? [crossedBinder, valueFormal] : views.checker.getSymbolDeclarations(requested);
      } } };
    } }, OpenedProgram.table(program), set.modules.map(entry =>
      OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
    OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
    assert.throws(() => captureSingleModule(fixture.front, deps, crossed, snapshot.entryPoint), diagnostic);
  }
});

test("a generic method's type binder is not its local value declaration", async () => {
  const fixture = await loadFrontFixture();
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    export class Box {
      value<U>(arg:U):U{const U=arg;return U;}
      peer<U>(arg:U):U{const U=true;return arg;}
    }
  ` }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { deps, program } = fixture.openAndCapture(snapshot);
  const captured = captureSingleModule(fixture.front, deps, program, snapshot.entryPoint);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const raw = captured.value;
  for (const method of raw.tree.statements.nodes[0].members.nodes) {
    const binder = method.typeParameters.nodes[0];
    const local = method.body.statements.nodes[0].declarationList.declarations.nodes[0];
    for (const annotation of [method.type, method.parameters.nodes[0].type]) {
      const form = raw.types.types[raw.annotations.find(row => row.node === annotation.id).type].form.value;
      assert.equal(form.kind, "parameter");
      assert.deepEqual(form.parameter, { module: raw.module, node: binder.id });
      assert.notEqual(form.parameter.node, local.id);
    }
  }
});

test("a union arm cannot classify a mixed declaration inventory from its first native row", async () => {
  const fixture = await loadFrontFixture();
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    export interface Box<T> { at(index: number): T | undefined; }
    export interface Box<T> {}
  ` }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { deps, program, set } = fixture.openAndCapture(snapshot);
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const file = OpenedProgram.file(program, module).file;
  const checked = OpenedProgram.checked(program);
  const { ast } = checked;
  const { checker } = checked.getSourceFileQueries(file);
  const owner = ast.children(file).find(node => ast.kindName(node) === "KindInterfaceDeclaration");
  const method = ast.children(owner).find(node => ast.kindName(node) === "KindMethodSignature");
  const [parameter] = ast.as.AsUnionTypeNode(ast.typeNode(method)).Types.Nodes;
  const symbol = checker.getTypeSymbol(checker.getTypeFromTypeNode(parameter).type);
  const declarations = checker.getSymbolDeclarations(symbol);
  assert.equal(declarations.length, 2);
  assert.equal(ast.kindName(declarations[0]), "KindTypeParameter");
  assert.equal(ast.kindName(method), "KindMethodSignature");
  let checkedSecond = 0;
  let readArm = 0;
  const mixed = [declarations[0], method];
  Object.defineProperty(mixed, 1, { get() { checkedSecond += 1; return method; } });
  const observed = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
    const views = checked.getSourceFileQueries(sourceFile);
    if (sourceFile !== file) return views;
    return { ...views, checker: { ...checker, getSymbolDeclarations(candidate) {
      return candidate === symbol ? mixed : checker.getSymbolDeclarations(candidate);
    }, acquireSourceType: observeSourceType(checker, request => {
      if (request.kind === "annotation" && request.node === parameter) readArm += 1;
    }) } };
  } }, OpenedProgram.table(program), set.modules.map(entry =>
    OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
  OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
  assert.throws(() => captureSingleModule(fixture.front, deps, observed, module), /a merged type parameter requires its actual selected declaration association/);
  assert.equal(checkedSecond, 1);
  assert.equal(readArm, 0);
});
