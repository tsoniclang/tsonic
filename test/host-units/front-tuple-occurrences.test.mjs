import assert from "node:assert/strict";
import { test } from "node:test";
import { captureSingleModule, primeCaptureReader, propertyRows, loadFrontFixture, observeSourceType, rawComponentPath, topLevelCallableEndEdges } from "./fixtures/front/checked-module.mjs";
import { checkedNativeArrayRecipes } from "./fixtures/front/native-array-recipe.mjs";

function traceFirstCaptureStop(run, maximum, stop, label) {
  let lower = 0;
  let upper = maximum;
  while (lower < upper) {
    const cap = Math.floor((lower + upper) / 2);
    try { run(cap); lower = cap + 1; }
    catch (error) { if (error !== stop) throw error; upper = cap; }
  }
  process.stdout.write(`first actual reader ${label}: ${lower}\n`);
}

async function opened(source, includeArrayIndex = true, foreignSource) {
  const fixture = await loadFrontFixture();
  const library = includeArrayIndex ? fixture.sdk.barebonesLibContent
    : fixture.sdk.barebonesLibContent.replace("[n: number]: T;", "");
  const snapshot = fixture.projectSnapshot({
    sourceFiles: { "main.ts": "export const flag: boolean = true;" },
    libraries: [{ name: "lib.es5.d.ts", text: library + source },
      ...(foreignSource === undefined ? [] : [{ name: "lib.es2023.array.d.ts", text: foreignSource }])],
  });
  const { program, deps, set } = fixture.openAndCapture(snapshot);
  const module = fixture.moduleOf(fixture.packageOf("/checker"), "lib.es5.d.ts");
  return { fixture, program, deps, set, module, snapshot };
}

async function capture(source, inspect) {
  const { fixture, program, deps, module } = await opened(source);
  if (inspect !== undefined) {
    const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
    const checked = OpenedProgram.checked(program);
    const file = OpenedProgram.file(program, module).file;
    inspect(checked.ast, checked.getSourceFileQueries(file), file);
  }
  return captureSingleModule(fixture.front, deps, program, module);
}

test("a checked interface application admits its native mode and actual argument slot together", async () => {
  const { program, module } = await opened(`
    interface ReadonlyArray<Item> { readonly length: number; }
    interface Box<Item> { value: Item; }
    interface Box<Item> { other: Item; }
    interface Single<Item> { value: Item; }
    interface Probe {
      mutable: boolean[];
      readonlyArray: readonly number[];
      merged: Box<boolean>;
      single: Single<number>;
    }
  `);
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, module).file;
  const { ast } = checked;
  const { checker, typeShape } = checked.getSourceFileQueries(file);
  assert.equal("acquireInterfaceArguments" in typeShape, false);
  const probe = ast.statements(file).find(node => ast.text(ast.name(node)) === "Probe");
  const inputs = ast.members(probe).map(node => checker.getTypeFromTypeNode(ast.typeNode(node)).type);
  const targets = inputs.map(type => typeShape.getTypeReferenceTarget(type));
  for (const [index, mode] of [false, true, null, null].entries()) {
    const type = inputs[index];
    const target = targets[index];
    const [expected] = typeShape.getTypeReferenceArgumentInfos(type);
    const vector = type.data.AsTypeReference().resolvedTypeArguments;
    const descriptor = Object.getOwnPropertyDescriptor(vector, "0");
    const actual = descriptor.value;
    assert.equal(actual === expected.argument, true);
    let reads = 0;
    Object.defineProperty(vector, "0", { configurable: true, get() {
      reads += 1;
      assert.equal(reads, 1, "the actual native slot cannot be repulled");
      return actual;
    } });
    try {
      const stop = { dimension: "capture" };
      for (const [dimension, maximum, expectedReads] of [
        ["work", 0, 0], ["work", 1, 0], ["work", 2, 0],
        ["retained", 0, 0], ["retained", 1, 1], ["retained", 2, 1], ["retained", 3, 1],
      ]) {
        reads = 0;
        let spent = 0;
        const refused = typeShape.acquireInterfaceApplication(type, target, (cost, units) => {
          if (cost !== dimension) return null;
          spent += units;
          return spent > maximum ? stop : null;
        });
        assert.equal(refused.kind === "refused" && refused.stop === stop, true, `${index} ${dimension} ${maximum}`);
        assert.equal(reads, expectedReads, `${index} ${dimension} ${maximum}`);
      }
      reads = 0;
      assert.equal(typeShape.acquireInterfaceApplication(type, targets[(index + 1) % targets.length], () => null).kind, "unavailable");
      assert.equal(reads, 0, "crossed target never reaches the native argument");
      const admitted = typeShape.acquireInterfaceApplication(type, target, () => null);
      assert.equal(admitted.kind, "complete");
      assert.equal(admitted.value.source === type && admitted.value.target === target, true);
      assert.equal(admitted.value.nativeArrayReadonly, mode);
      assert.equal(admitted.value.arguments.length, 1);
      const [slot] = admitted.value.arguments;
      assert.equal(slot.scope === "local" && slot.parameter === expected.parameter && slot.argument === actual, true);
      assert.equal(reads, 1);
    } finally {
      Object.defineProperty(vector, "0", descriptor);
    }
  }
});

const receiver = "interface ReadonlyArray<T> { select(value: T): boolean; } interface ReadonlyArray<T> { flag: boolean; }";
const direct = "readonly (readonly [K,V])[]";
const bracketed = (result = "T[]", other = "") =>
  `interface Build { new<K,V>(first?: ${direct} | null, second?: null | ${direct}): boolean; }
   interface Array<T> { take(value: T): boolean; }
   interface ReadonlyArray<T> { produce(): ${result}; select(value: T): boolean; ${other} }
   interface ReadonlyArray<T> { flag: boolean; }`;

test("the checked signature of an ordinary function retains its written tuple result", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    export function mutable(flag: boolean): [boolean, number] { throw flag; }
    export function wrapped(flag: boolean): (readonly [boolean, number]) { throw flag; }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { modules, types } = captured.value;
  const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
  assert.equal(module.tree.statements.nodes.length, 2);
  for (const [index, declaration] of module.tree.statements.nodes.entries()) {
    const [endpoint] = declaration.tsonic.signatures;
    const signature = fixture.types.readSignature(types, endpoint.signature);
    assert.equal(signature.declaration, declaration.tsonic.definition);
    assert.equal(signature.result, declaration.type.tsonic.type.value);
    const tuple = fixture.types.readType(types, signature.result);
    assert.equal(tuple.kind, "tuple");
    assert.equal(tuple.readonly, index === 1);
    assert.deepEqual(tuple.elements.map(element => [element.kind, fixture.types.readType(types, element.type)]),
      [["required", { kind: "primitive", primitive: "bool" }], ["required", { kind: "primitive", primitive: "float64" }]]);
  }
});

test("actual optional formal arms and separate equal native tuple occurrences preserve their own selected formals", async () => {
  const result = await capture(receiver +
    `interface Build { new<K,V>(first?: ${direct} | null, second?: null | ${direct}): boolean; }`, (ast, queries, file) => {
    const build = ast.statements(file).find(node => ast.kindName(node) === "KindInterfaceDeclaration" && ast.text(ast.name(node)) === "Build");
    const original = queries.checker.getSignatureFromDeclaration(ast.members(build)[0]);
    const [first, second] = queries.typeShape.getSignatureParameterInfos(original);
    assert.equal(first.type === second.type, true, "both actual formals share the same native optional union");
    assert.equal(ast.typeNode(first.declaration) !== ast.typeNode(second.declaration), true, "the written annotations are distinct");
  });
  assert.equal(result.kind, "ok");
  const raw = result.value;
  const build = raw.tree.statements.nodes.find(node => node.name?.text === "Build").members.nodes[0];
  const original = raw.types.signatures.find(signature => signature.target === null && signature.declaration?.node === build.id);
  const form = id => {
    const fact = raw.types.types[id].form;
    assert.equal(fact.kind, "available");
    return fact.value;
  };
  const selected = original.parameters.map((formal, position) => {
    assert.equal(formal.acceptsOmission, true);
    const union = form(formal.type);
    assert.equal(union.kind, "union");
    assert.deepEqual(union.members.map(form).filter(arm => arm.kind === "scalar").map(arm => arm.scalar).sort(), ["null", "undefined"]);
    const arms = union.members.filter(type => form(type).kind === "merged-interface-dependency");
    assert.equal(arms.length, 1);
    const [receiver] = arms;
    const application = form(receiver);
    assert.equal(application.arguments.length, 1);
    const [argument] = application.arguments;
    const component = raw.types.components[raw.types.types[argument].component];
    assert.equal(component.root.node, build.id);
    assert.deepEqual(component.path.step, { kind: "argument-place", index: 0 });
    const parent = raw.types.components[component.path.prefix];
    assert.equal(parent.id, raw.types.types[receiver].component);
    const tuple = form(argument);
    assert.equal(tuple.kind, "tuple");
    assert.equal(tuple.readonly, true);
    assert.deepEqual(tuple.elements.map(element => form(element.type).parameter),
      build.typeParameters.nodes.map(node => ({ module: raw.module, node: node.id })));
    assert.deepEqual(rawComponentPath(raw.types.components, component)[0],
      { kind: "parameter", signature: original.id, index: position });
    return { receiver, argument, group: application.group };
  });
  assert.notEqual(selected[0].receiver, selected[1].receiver);
  assert.notEqual(selected[0].argument, selected[1].argument);
  assert.strictEqual(selected[0].group, selected[1].group);
  assert.equal(raw.types.interfaceDescriptions.filter(row => row.group === selected[0].group).length, 1);
});

test("the actual optional arm reader stops before the next written source arm", async () => {
  const { fixture, program, deps, set, module } = await opened(receiver +
    `interface Build { new<K,V>(value?: ${direct} | null): boolean; }`);
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, module).file;
  const { ast } = checked;
  const build = ast.statements(file).find(node => ast.kindName(node) === "KindInterfaceDeclaration" && ast.text(ast.name(node)) === "Build");
  const signature = ast.members(build)[0];
  const annotation = ast.typeNode(ast.parameters(signature)[0]);
  const [array, absent] = ast.as.AsUnionTypeNode(annotation).Types.Nodes;
  const stop = new Error("actual original array-arm read stopped");
  let arrayReads = 0;
  let absenceReads = 0;
  const observed = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
    const queries = checked.getSourceFileQueries(sourceFile);
    if (sourceFile !== file) return queries;
    return { ...queries, checker: { ...queries.checker, acquireSourceType: observeSourceType(queries.checker, request => {
      if (request.kind === "annotation" && request.node === absent) absenceReads += 1;
      if (request.kind === "annotation" && request.node === array) { arrayReads += 1; throw stop; }
    }) } };
  } }, OpenedProgram.table(program), set.modules.map(entry =>
    OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
  OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
  const captureAt = maximumCapturedEdgesPerModule => captureSingleModule(fixture.front, { ...deps,
    navigationCapture: { ...deps.navigationCapture, maximumCapturedEdgesPerModule } }, observed, module);
  assert.equal(captureAt(0).kind, "refused");
  assert.equal(arrayReads, 0);
  assert.throws(() => captureAt(deps.navigationCapture.maximumCapturedEdgesPerModule), error => error === stop);
  assert.equal(arrayReads, 1);
  assert.equal(absenceReads, 0);
});

test("an aliased element or a collapsed written arm cannot borrow the direct tuple association", async () => {
  for (const [declarations, union] of [
    ["", `${direct} | null | null`],
    ["type Pair<A,B> = readonly [A,B];", "readonly Pair<K,V>[] | null"],
  ]) {
    await assert.rejects(capture(receiver + declarations + `interface Build { new<K,V>(value?: ${union}): boolean; }`),
      /a tuple requires its actual authored, projected or inferred destructuring association/u);
  }
});

async function checkedTupleReceivers(text) {
  const { fixture, module, snapshot, program, deps, ast, checker, arrays } = await resultProbe(text, null);
  const raw = captureSingleModule(fixture.front, deps, program, module);
  assert.equal(raw.kind, "ok");
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const file = OpenedProgram.file(program, module).file;
  const numbered = OpenedProgram.syntax(program).get(ast.getFileName(file)).outcome.numbering;
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = { ...analysisInput(fixture, "sdk-minimal"), snapshot };
  const result = captureSourceBarrier(input);
  assert.equal(result.kind, "ok");
  const { modules, types } = result.value;
  const recipes = await checkedNativeArrayRecipes(fixture, program, result.value, input.limits.instantiation.typeExpansion, module);
  const statements = modules.find(row => row.module.module === module).module.tree.statements.nodes;
  const build = statements.find(node => node.name?.text === "Build").members.nodes[0];
  const declaration = (owner, name) => statements.find(node => node.name?.text === owner
    && node.members.nodes.some(member => member.name?.text === name)).members.nodes.find(member => member.name?.text === name);
  const form = id => fixture.types.readType(types, id);
  const signatureOf = id => fixture.types.readSignature(types, id);
  const construct = signatureOf(build.tsonic.signatures[0].signature);
  assert.equal(construct.parameters.length, 2);
  assert.notEqual(build.parameters.nodes[0].type.id, build.parameters.nodes[1].type.id);
  const receivers = construct.parameters.map(({ type }, position) => {
    const optional = form(type);
    assert.equal(optional.kind, "optional");
    const formal = build.parameters.nodes[position];
    assert.equal(formal.type.kind, "UnionType");
    assert.equal(formal.type.tsonic.type.value, type);
    const anchors = formal.type.types.nodes.filter(node => node.kind === "ArrayType" || node.kind === "TypeOperator");
    assert.equal(anchors.length, 1);
    const [authored] = anchors;
    assert.equal(checker.getTypeFromTypeNode(numbered.nodes[authored.id]).type === arrays[position], true);
    assert.equal(authored.tsonic.type.value, optional.value);
    const array = authored.kind === "ArrayType" ? authored : authored.type;
    const selected = recipes.application(arrays[position], optional.value, array.elementType.tsonic.type.value);
    assert.deepEqual(selected.description.group.definitions, authored.tsonic.referencedDefinitions);
    return selected;
  });
  return { build, form, signatureOf, declaration, recipes, receivers };
}

test("an indexed tuple retains the written slot of the actually selected declared index", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "es5", `
    interface Matrix<Key, Value> { [index: number]: Value; }
    interface Matrix<Key, Value> { marker: Key; }
    export type Equal<A, B> = Matrix<readonly [A, B], readonly [A, B]>[number];
    export type Distinct<A, B> = Matrix<readonly [B, A], readonly [A, B]>[number];
    export type Bracketed<A, B> = (readonly [A, B])[][number];
    export type ReadonlyBracketed<A, B> = (readonly (readonly [A, B])[])[number];
  `);
  const { deps, program, set } = fixture.openAndCapture(input.snapshot);
  const module = input.snapshot.entryPoint;
  const captured = captureSingleModule(fixture.front, deps, program, module);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const raw = captured.value;
  const headers = raw.tree.statements.nodes;
  for (const declaration of headers.slice(2)) {
    const annotation = declaration.type;
    let object = annotation.objectType;
    while (object.kind === "ParenthesizedType" || object.kind === "TypeOperator") object = object.type;
    const selected = object.kind === "TypeReference" ? object.typeArguments.nodes[1] : object.elementType;
    const written = selected.kind === "ParenthesizedType" ? selected.type.type : selected.type;
    assert.equal(written.kind, "TupleType");
    const root = raw.annotations.find(row => row.node === annotation.id);
    const result = raw.types.types[root.type];
    assert.equal(result.form.value.kind, "tuple");
    assert.equal(result.form.value.readonly, true);
    assert.deepEqual(result.authoredTypeNode, { module, node: annotation.id });
    for (const [index, slot] of result.form.value.elements.entries()) {
      const child = raw.types.types[slot.type];
      assert.equal(written.elements.nodes[index].kind, "TypeReference");
      assert.deepEqual(child.form.value.parameter, { module, node: declaration.typeParameters.nodes[index].id });
      const position = raw.types.components[child.component];
      assert.deepEqual(position.root, { module, node: annotation.id });
      assert.deepEqual(rawComponentPath(raw.types.components, position), [{ kind: "tuple-element", index }]);
    }
  }
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const firstType = headers[2].type.objectType;
  const file = OpenedProgram.file(program, module).file;
  const checked = OpenedProgram.checked(program);
  const numbered = OpenedProgram.syntax(program).get("/project/src/main.ts").outcome.numbering.nodes;
  const [unrelated, actual] = firstType.typeArguments.nodes.map(node => numbered[node.id]);
  const original = checked.getSourceFileQueries(file).checker;
  assert.equal(original.getTypeFromTypeNode(unrelated).type === original.getTypeFromTypeNode(actual).type, true);
  const stop = new Error("the actual indexed argument source is reached first");
  const reads = [];
  const observed = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
    const queries = checked.getSourceFileQueries(sourceFile);
    if (sourceFile !== file) return queries;
    return { ...queries, checker: { ...queries.checker, acquireSourceType: observeSourceType(queries.checker, request => {
      if (request.kind !== "annotation") return;
      if (request.node === unrelated) reads.push("unrelated");
      if (request.node === actual) { reads.push("actual"); throw stop; }
    }) } };
  } }, OpenedProgram.table(program), set.modules.map(entry =>
    OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
  OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
  assert.throws(() => captureSingleModule(fixture.front, deps, observed, module), error => error === stop);
  assert.deepEqual(reads, ["actual"]);
  const composed = analyzeHostProgram(input);
  assert.equal(composed.kind, "ok", JSON.stringify(composed.diagnostics));
});

test("a tuple value read and its written return context keep independent qualified components", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "es5", `
    export function retained<Key, Value>(value: readonly [Key, Value]): (readonly [Key, Value]) {
      return value;
    }
    export function array<Key, Value>(values: readonly (readonly [Key, Value])[]): boolean {
      values;
      return true;
    }
  `);
  const { deps, program } = fixture.openAndCapture(input.snapshot);
  const module = input.snapshot.entryPoint;
  const capture = captureSingleModule(fixture.front, deps, program, module);
  assert.equal(capture.kind, "ok", JSON.stringify(capture.diagnostics));
  const raw = capture.value;
  const [fn] = raw.tree.statements.nodes;
  const occurrence = fn.body.statements.nodes[0].expression;
  const views = raw.checkerViews.find(row => row.node.node === occurrence.id);
  const [read, context] = [views.read, views.contextual].map(view => raw.types.types[view.value]);
  assert.notEqual(read.component, context.component);
  for (const type of [read, context]) {
    assert.equal(type.authoredTypeNode, null);
    assert.equal(type.form.value.kind, "tuple");
    assert.equal(type.form.value.readonly, true);
    assert.deepEqual(raw.types.components[type.component].root, { module, node: occurrence.id });
    assert.deepEqual(type.form.value.elements.map(element => raw.types.types[element.type].form.value.parameter),
      fn.typeParameters.nodes.map(parameter => ({ module, node: parameter.id })));
  }
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
});

test("a first-class selected method consumes one occurrence and only its proved tuple source", async () => {
  const fixture = await loadFrontFixture();
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  for (const receiver of ["readonly (readonly [K, V])[]", "ReadonlyArray<readonly [K, V]>"]) {
    for (const authored of [true, false]) {
      const source = `export function inspect<K,V>(values: ${receiver}):boolean { values.produce; return true; }`;
      const library = fixture.sdk.barebonesLibContent + " type Alias<T> = T[]; "
        + `interface ReadonlyArray<T> { produce(): ${authored ? "T[]" : "Alias<T>"}; }`
        + " interface ReadonlyArray<T> { marker:boolean; }";
      const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source }, libraries: [{ name: "lib.es5.d.ts", text: library }] });
      const { deps, program, set } = fixture.openAndCapture(snapshot);
      const module = snapshot.entryPoint;
      const checked = OpenedProgram.checked(program);
      const file = OpenedProgram.file(program, module).file;
      const [declaration] = checked.ast.statements(file);
      const [statement] = checked.ast.statements(checked.ast.body(declaration));
      const occurrence = checked.ast.as.AsExpressionStatement(statement).Expression;
      assert.equal(checked.ast.kindName(occurrence), "KindPropertyAccessExpression");
      let selected = 0;
      const observed = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
        const queries = checked.getSourceFileQueries(sourceFile);
        if (sourceFile !== file) return queries;
        return { ...queries, checker: { ...queries.checker, acquireResolvedPropertyAccess(node, admit) {
          assert.equal(node === occurrence, true);
          ++selected;
          return queries.checker.acquireResolvedPropertyAccess(node, admit);
        } } };
      } }, OpenedProgram.table(program), set.modules.map(entry =>
        OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
      OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
      const capture = captureSingleModule(fixture.front, deps, observed, module);
      assert.equal(capture.kind, "ok", JSON.stringify(capture.diagnostics));
      assert.equal(selected, 1);
      const raw = capture.value;
      const [fn] = raw.tree.statements.nodes;
      const [use] = raw.memberUses;
      const read = raw.checkerViews.find(row => row.node.node === use.occurrence.node);
      assert.equal(read.read.value, use.read);
      const callable = raw.types.types[use.read];
      const [method] = raw.types.members[callable.form.value.inventory].calls.map(identity => raw.types.signatures[identity]);
      assert.deepEqual(method.declaration, use.selectedDeclaration);
      assert.notEqual(method.target, null);
      const result = raw.types.types[method.result.value];
      assert.equal(result.form.value.kind, "declared");
      const [argument] = result.form.value.arguments;
      if (authored) {
        const annotation = fn.parameters.nodes[0].type;
        let tuple = annotation.kind === "TypeReference" ? annotation.typeArguments.nodes[0] : annotation.type.elementType;
        while (tuple.kind === "ParenthesizedType") tuple = tuple.type;
        assert.deepEqual(argument.explicitTypeNode, { module, node: tuple.id });
      } else assert.equal(argument.explicitTypeNode, null);
      const tuple = raw.types.types[argument.argument.value];
      assert.equal(tuple.form.value.kind, "tuple");
      assert.equal(tuple.form.value.readonly, true);
      assert.deepEqual(tuple.form.value.elements.map(element => raw.types.types[element.type].form.value.parameter),
        fn.typeParameters.nodes.map(node => ({ module, node: node.id })));
    }
  }
});

async function openedMethodCalls(inherited, other = "", bracketedCall = false, genericMethod = false, result = "array",
  firstBaseArgument = "T") {
  const fixture = await loadFrontFixture();
  const base = inherited ? fixture.sdk.barebonesLibContent + " interface Array<T> { take(value: T): boolean; } "
    : fixture.sdk.barebonesLibContent.replace("interface Array<T> {", "interface Array<T> { take(value: T): boolean; ");
  const formals = genericMethod ? "<Ignored>(unused: Ignored)" : "()";
  const written = result === "array" ? "T[]" : "T";
  const library = base +
    (inherited ? `interface Maker<First, Result> { produce${formals}: ${result === "array" ? "Result[]" : "Result"}; } interface ReadonlyArray<T> extends Maker<${firstBaseArgument}, readonly [T, T]> {}`
      : `interface ReadonlyArray<T> { produce${formals}: ${written}; } interface ReadonlyArray<T> { marker: boolean; }`);
  const parameter = inherited ? "readonly K[]" : "readonly (readonly [K, V])[]";
  const call = (bracketedCall ? '["produce"]' : ".produce") + (genericMethod ? "(true)" : "()");
  const source = `export function inspect<K, V>(first: ${parameter}, second: ${parameter}): boolean {
    first${call};
    second${call}${result === "array" ? ".take" : ""};
    ${other}
    return true;
  }`;
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source }, libraries: [{ name: "lib.es5.d.ts", text: library }] });
  const { deps, program, set } = fixture.openAndCapture(snapshot);
  const module = snapshot.entryPoint;
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, module).file;
  const { ast, checker, typeShape } = checked.getSourceFileQueries(file);
  const [fn] = ast.statements(file);
  const [direct, chained] = ast.statements(ast.body(fn)).map(statement => ast.as.AsExpressionStatement(statement)?.Expression);
  const calls = [direct, result === "array" ? ast.as.AsPropertyAccessExpression(chained).Expression : chained];
  function capture(patch, limits = deps.navigationCapture) {
    const observed = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
      const queries = checked.getSourceFileQueries(sourceFile);
      return sourceFile === file ? { ...queries, checker: { ...queries.checker, ...patch } } : queries;
    } }, OpenedProgram.table(program), set.modules.map(entry =>
      OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
    OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
    return captureSingleModule(fixture.front, { ...deps, navigationCapture: limits }, observed, module);
  }
  const captureAll = () => fixture.front.captureModules(deps, program,
    set.modules.map(entry => entry.kind === "snapshot" ? entry.module : entry.document.module));
  return { ast, checker, typeShape, calls, capture, captureAll, limits: deps.navigationCapture, nativeDiagnostics: checked.diagnostics };
}

test("an inherited method uses its own heritage argument even when both tuple types are identical", async () => {
  for (const result of ["array", "direct-tuple"]) {
    const { ast, checker, typeShape, calls, capture } = await openedMethodCalls(true, "", false, false, result, "readonly [T, T]");
    const invocation = checker.acquireResolvedCall(calls[0], () => null).value.selection.application;
    const target = typeShape.getTypeReferenceTarget(invocation.receiver.type);
    const declarations = checker.getSymbolDeclarations(checker.getTypeSymbol(target));
    const header = declarations.map(node => ast.as.AsInterfaceDeclaration(node)).find(node => node.HeritageClauses !== undefined);
    const base = ast.as.AsHeritageClause(header.HeritageClauses.Nodes[0]).Types.Nodes[0];
    const [peer, selected] = ast.as.AsExpressionWithTypeArguments(base).TypeArguments.Nodes;
    assert.equal(peer !== selected && checker.getTypeFromTypeNode(peer).type === checker.getTypeFromTypeNode(selected).type, true);
    const reads = [];
    const captured = capture({ acquireSourceType(request, admit) {
      if (request.kind === "annotation" && (request.node === base || request.node === peer || request.node === selected)) reads.push(request.node);
      return checker.acquireSourceType(request, admit);
    } });
    assert.equal(captured.kind, "ok");
    assert.equal(reads.some((node, index) => node === base && reads[index + 1] === selected), true, result);
    assert.equal(reads.some((node, index) => node === base && reads[index + 1] === peer), false, result);
    assert.equal(captured.value.calls.length, 2);
  }
});

test("selected method invocations carry their own tuple result through a chained member", async () => {
  for (const [inherited, bracketedCall, genericMethod] of [[false, false, false], [true, false, false], [true, true, true]]) {
    const { checker, calls, capture, captureAll } = await openedMethodCalls(inherited, "", bracketedCall, genericMethod);
    const acquisitions = [];
    const results = [];
    const result = capture({
      acquireResolvedCall(node, admit) {
        acquisitions.push(calls.indexOf(node));
        const answer = checker.acquireResolvedCall(node, admit);
        assert.equal(answer.kind, "complete");
        results.push(answer.value);
        return answer;
      },
    });
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    assert.deepEqual(acquisitions, [0, 1]);
    const [first, second] = results;
    assert.equal(first.resultType === second.resultType &&
      first.selection.application.instantiatedSignature === second.selection.application.instantiatedSignature, true);
    assert.equal(first.selection.application.receiver.expression !== second.selection.application.receiver.expression, true);
    for (const offered of results) {
      const receipt = offered.selection.interfaceApplication;
      assert.equal(receipt.kind, "selected-interface");
      assert.equal(receipt.memberSignature !== offered.selection.application.instantiatedSignature, genericMethod);
      assert.equal(receipt.self === offered.selection.application.receiver.type, true);
      assert.equal(receipt.application !== receipt.self, inherited);
    }
    const { tree, types, calls: selections, checkerViews, memberUses } = result.value;
    const [fn] = tree.statements.nodes;
    const [simple, outer] = fn.body.statements.nodes.map(statement => statement.expression);
    const distinct = [simple, outer.expression];
    const view = occurrence => checkerViews.find(row => row.node.node === occurrence.id).read.value;
    const definitions = fn.typeParameters.nodes.map(parameter => ({ module: result.value.module, node: parameter.id }));
    const tuple = id => {
      const form = types.types[id].form.value;
      assert.equal(form.kind, "tuple");
      assert.equal(form.readonly, true);
      assert.deepEqual(form.elements.map(row => types.types[row.type].form.value.parameter),
        inherited ? [definitions[0], definitions[0]] : definitions);
    };
    const arrayTuple = id => {
      const form = types.types[id].form.value;
      assert.equal(form.kind, inherited ? "merged-interface-dependency" : "declared");
      assert.equal(form.nativeArrayReadonly, false);
      if (inherited) tuple(form.arguments[0]);
      else {
        assert.equal(form.arguments[0].explicitTypeNode, null);
        tuple(form.arguments[0].argument.value);
      }
    };
    for (const [index, node] of distinct.entries()) {
      const call = selections[index];
      const [{ application }] = types.candidates[call.candidates].candidates;
      const signature = types.signatures[application.signature];
      const selectedUse = memberUses.find(row => row.occurrence.node === node.expression.id);
      assert.deepEqual(call.invocation, { module: result.value.module, node: node.id });
      assert.equal(application.callee.node, node.expression.id);
      assert.equal(application.receiver.node, node.expression.expression.id);
      assert.deepEqual(signature.declaration, selectedUse.selectedDeclaration);
      assert.equal(selectedUse.key?.node ?? null, bracketedCall ? node.expression.argumentExpression.id : null);
      assert.equal(call.result, view(node));
      assert.deepEqual(types.components[types.types[signature.result.value].component].root, call.invocation);
      arrayTuple(call.result);
      arrayTuple(signature.result.value);
    }
    assert.notEqual(selections[0].result, selections[1].result);
    const member = memberUses.find(row => row.occurrence.node === outer.id);
    assert.equal(member.receiver.node, distinct[1].id);
    assert.equal(member.read, view(outer));
    arrayTuple(member.receiverType);
    const { calls: [picked] } = types.members[types.types[member.read].form.value.inventory];
    assert.deepEqual(types.signatures[picked].declaration, member.selectedDeclaration);
    tuple(types.signatures[picked].parameters[0].type);
    if (inherited && !bracketedCall) {
      const batch = captureAll();
      assert.equal(batch.kind, "ok", JSON.stringify(batch.diagnostics));
      assert.equal(batch.value.some(row => row.module === member.selectedDeclaration.module), true);
    }
  }
});

test("a crossed method access cannot lend its equal-result invocation evidence", async () => {
  const { checker, calls, capture } = await openedMethodCalls(true);
  const peer = checker.acquireResolvedCall(calls[1], () => null).value;
  let crossed = 0;
  assert.throws(() => capture({
    acquireResolvedCall(node, admit) {
      const answer = checker.acquireResolvedCall(node, admit);
      assert.equal(node === calls[0] && answer.kind === "complete", true);
      assert.equal(answer.value.resultType === peer.resultType &&
        answer.value.selection.application.instantiatedSignature === peer.selection.application.instantiatedSignature, true);
      crossed += 1;
      return { ...answer, value: { ...answer.value, selection: {
        ...answer.value.selection, calleeAccess: peer.selection.calleeAccess,
        get sourceArguments() { throw new Error("crossed access must not open authored arguments"); },
      } } };
    },
  }), /actual declaring fragment, access and receiver/);
  assert.equal(crossed, 1);
  assert.throws(() => capture({
    acquireResolvedCall(node, admit) {
      assert.equal(node === calls[0], true);
      const answer = checker.acquireResolvedCall(node, admit);
      assert.equal(answer.kind, "complete");
      const selection = answer.value.selection;
      const receipt = selection.interfaceApplication;
      const typeArguments = new Proxy(receipt.typeArguments, {
        get(target, key, receiver) {
          if (key === "0") return target[1];
          if (key === "1") throw new Error("a crossed first binder must not open the next slot");
          return Reflect.get(target, key, receiver);
        },
      });
      return { ...answer, value: { ...answer.value, selection: {
        ...selection, interfaceApplication: { ...receipt, typeArguments },
        get sourceArguments() { throw new Error("crossed bindings must not open authored arguments"); },
      } } };
    },
  }), /actual ordered lexical bindings/);
});

test("direct selected method results carry each invocation's actual tuple result without an authored result annotation", async () => {
  const { checker, calls, capture } = await openedMethodCalls(false, "", false, false, "direct-tuple");
  const observed = [];
  const result = capture({
    acquireResolvedCall(node, admit) {
      const answer = checker.acquireResolvedCall(node, admit);
      assert.equal(answer.kind, "complete");
      observed.push([node, answer.value]);
      return answer;
    },
  });
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  assert.equal(observed.length, 2);
  const [[first, original], [second, peer]] = observed;
  assert.equal(first === calls[0] && second === calls[1], true);
  assert.equal(original.resultType === peer.resultType, true);
  assert.equal(original.selection.application.receiver.expression !== peer.selection.application.receiver.expression, true);
  const raw = result.value;
  const [owner] = raw.tree.statements.nodes;
  for (const [index, selected] of raw.calls.entries()) {
    const call = owner.body.statements.nodes[index].expression;
    const [candidate] = raw.types.candidates[selected.candidates].candidates;
    const signature = raw.types.signatures[candidate.application.signature];
    const captured = raw.checkerViews.find(row => row.node.node === call.id);
    assert.equal(selected.result, captured.read.value);
    assert.equal(candidate.application.callee.node, call.expression.id);
    assert.equal(candidate.application.receiver.node, call.expression.expression.id);
    for (const [type, signatureResult] of [[selected.result, false], [signature.result.value, true]]) {
      const row = raw.types.types[type];
      const component = raw.types.components[row.component];
      assert.equal(row.authoredTypeNode, null);
      assert.deepEqual(component.root, selected.invocation);
      assert.deepEqual(rawComponentPath(raw.types.components, component),
        signatureResult ? [{ kind: "result", signature: signature.id }] : []);
      assert.equal(row.form.value.kind, "tuple");
      assert.equal(row.form.value.readonly, true);
      assert.deepEqual(row.form.value.elements.map(element => raw.types.types[element.type].form.value.parameter),
        owner.typeParameters.nodes.map(node => ({ module: raw.module, node: node.id })));
    }
  }
  assert.notEqual(raw.calls[0].result, raw.calls[1].result);
  let reads = 0;
  assert.throws(() => capture({
    acquireResolvedCall(node, admit) {
      ++reads;
      assert.equal(node === first, true);
      const answer = checker.acquireResolvedCall(node, admit);
      assert.equal(answer.kind, "complete");
      return { ...answer, value: { ...answer.value, selection: {
        ...answer.value.selection, calleeAccess: peer.selection.calleeAccess,
        get sourceArguments() { assert.fail("a crossed method cannot open its arguments"); },
      } } };
    },
  }), /actual declaring fragment, access and receiver/);
  assert.equal(reads, 1);
});

test("a selected array call can receive its tuple result from an actual preceding call", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const source = `export function inspect<K, V>(values: readonly (readonly [K, V])[]): boolean {
    values.produce().take();
    return true;
  }`;
  const input = analysisInput(fixture, "sdk-minimal", source, ["inspect"]);
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source }, externalEntries: input.snapshot.contributions.externalEntries,
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent
      + " interface ReadonlyArray<T> { produce(): T[]; } interface Array<T> { take(): T; }" }] });
  const captured = captureSourceBarrier({ ...input, snapshot });
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { module } = captured.value.modules.find(row => row.module.module === snapshot.entryPoint);
  const [owner] = module.tree.statements.nodes;
  const body = module.bodies.find(row => row.body === owner.tsonic.body);
  const outer = body.root.statements.nodes[0].expression;
  const inner = outer.expression.expression;
  assert.equal(inner.kind, "CallExpression");
  assert.notEqual(inner.tsonic.application.value.candidates.value, outer.tsonic.application.value.candidates.value);
  assert.equal(outer.tsonic.application.value.receiver, inner.id);
  const result = fixture.types.readType(captured.value.types, outer.tsonic.views.read.value);
  assert.equal(result.kind, "tuple");
  assert.equal(result.readonly, true);
  assert.deepEqual(result.elements.map(row => fixture.types.readType(captured.value.types, row.type).parameter),
    owner.typeParameters.nodes.map(node => node.tsonic.parameter.declaration));
  const definitions = new Map(captured.value.modules.flatMap(({ module }) =>
    fixture.hir.indexSyntaxTree(module.tree).filter(node => node.kind === "InterfaceDeclaration" &&
      node.members.nodes.some(member => member.kind === "MethodSignature" && ["produce", "take"].includes(member.name.text)))
      .flatMap(node => node.members.nodes.filter(member => member.kind === "MethodSignature" &&
        ["produce", "take"].includes(member.name.text)).map(member => [member.name.text, { node, member }]))));
  for (const [call, name] of [[inner, "produce"], [outer, "take"]]) {
    const application = call.tsonic.application.value;
    const selected = body.candidateLists[application.candidates.value].candidates[0];
    const { node, member } = definitions.get(name);
    assert.equal(selected.declaration, member.tsonic.definition);
    const receiver = call.expression.expression.tsonic;
    const receiverType = receiver.role === "value" ? receiver.value.views.read.value : receiver.views.read.value;
    assert.deepEqual(selected.bindings, { kind: "available", value: {
      classBindings: [{ kind: "bound", parameter: node.typeParameters.nodes[0].tsonic.parameter.declaration,
        type: outer.tsonic.views.read.value }], methodBindings: [], capturedBindings: [],
      selfBindings: [{ kind: "bound", owner: node.tsonic.definition, type: receiverType }],
    } });
  }
});

test("a prepared chained method result leaves an independent original checker diagnostic intact", async () => {
  const { checker, capture, nativeDiagnostics } = await openedMethodCalls(true, "missing;");
  const [original] = nativeDiagnostics;
  assert.equal(original.code, 2304);
  let read = 0;
  const result = capture({
    acquireSourceType(request, admit) {
      const answer = checker.acquireSourceType(request, admit);
      if (request.kind === "expression" && answer.kind === "complete" && answer.value.causes.length !== 0) {
        assert.equal(answer.value.causes.length === 1 && answer.value.causes[0] === original, true);
        read += 1;
      }
      return answer;
    },
  });
  assert.equal(result.kind, "ok");
  assert.equal(read, 1);
  assert.equal(result.value.calls.length, 2);
  assert.deepEqual(result.diagnostics.map(row => row.code.rendered), ["TS2304"]);
});

test("method result preparation admits each lexical row and stops before later source operands", async () => {
  const { checker, calls, capture, limits } = await openedMethodCalls(true);
  const ready = checker.acquireResolvedCall(calls[0], () => null).value;
  assert.equal(ready.selection.interfaceApplication.typeArguments.length, 2);
  const heard = new Error("entered the next original role");
  let reads;
  let nativeStop;
  function run(dimension, maximum, last) {
    reads = [];
    nativeStop = null;
    return capture({
      acquireResolvedCall(node, admit) {
        assert.equal(node === calls[0], true, "no second invocation");
        reads.push("call");
        const answer = checker.acquireResolvedCall(node, (axis, units) => {
          const stop = admit(axis, units);
          if (stop !== null) nativeStop = stop;
          return stop;
        });
        if (answer.kind !== "complete") return answer;
        assert.equal(answer.value === ready, true);
        const selection = answer.value.selection;
        const receipt = selection.interfaceApplication;
        const typeArguments = new Proxy(receipt.typeArguments, {
          get(target, key, receiver) {
            if (key === "0" || key === "1") {
              reads.push(key);
              if (key === last) throw heard;
            }
            return Reflect.get(target, key, receiver);
          },
        });
        return { ...answer, value: { ...answer.value, selection: {
          ...selection, interfaceApplication: { ...receipt, typeArguments },
          get sourceArguments() { reads.push("arguments"); throw heard; },
        } } };
      },
    }, { ...limits, [dimension]: maximum });
  }
  function firstOf(dimension, last) {
    let lower = 0;
    let upper = limits[dimension];
    assert.throws(() => run(dimension, upper, last), error => error === heard);
    while (lower < upper) {
      const cap = Math.floor((lower + upper) / 2);
      try {
        const result = run(dimension, cap, last);
        assert.equal(result.kind, "refused");
        lower = cap + 1;
      } catch (error) {
        if (error !== heard) throw error;
        upper = cap;
      }
    }
    return lower;
  }
  const work = "maximumCapturedEdgesPerModule";
  const first = firstOf(work, "0");
  const second = firstOf(work, "1");
  assert.equal(second, first + 1);
  for (const [maximum, prefix] of [[first - 1, ["call"]], [second - 1, ["call", "0"]]]) {
    const stopped = run(work, maximum, "1");
    assert.equal(stopped.kind, "refused");
    assert.deepEqual(reads, prefix);
  }
  const entries = "maximumCapturedFactsPerModule";
  const beforeArguments = firstOf(entries, "arguments");
  assert.equal(run(entries, beforeArguments - 1, "arguments").kind, "refused");
  assert.deepEqual(reads, ["call", "0", "1"]);
  let boundary = first - 1;
  while (boundary > 0) {
    const stopped = run(work, boundary--, "0");
    if (nativeStop === null) continue;
    assert.equal(stopped.kind === "refused" && stopped.diagnostics[0] === nativeStop, true);
    assert.deepEqual(reads, ["call"]);
    return;
  }
  assert.fail("the original native acquisition refusal is reached");
});

async function checkedTupleMembers(text, memberName) {
  const { build, form, signatureOf, declaration, recipes, receivers } = await checkedTupleReceivers(text);
  const produce = declaration("ReadonlyArray", "produce");
  const member = declaration("Array", memberName);
  const selected = receivers.map(receiver => {
    const { signature, native } = recipes.method(receiver, "produce", produce);
    const result = recipes.checker.getReturnTypeOfSignature(native).type;
    const returned = recipes.application(result, signature.result, receiver.element);
    assert.equal(returned.slot.argument === receiver.slot.argument, true);
    assert.equal(returned.target === receiver.target, false);
    assert.notDeepEqual(returned.description.group.definitions, receiver.description.group.definitions);
    const selected = recipes.method(returned, memberName, member);
    return { receiver: returned, method: selected.signature, native: selected.native };
  });
  return { build, form, signatureOf, member, selected, recipes };
}

test("each actual bracketed result transports its tuple occurrence to the different mutable receiver", async () => {
  const { build, form, selected } = await checkedTupleMembers(bracketed(), "take");
  for (const { method } of selected) {
    const tuple = form(method.parameters[0].type);
    assert.equal(tuple.kind, "tuple");
    assert.equal(tuple.readonly, true);
    assert.deepEqual(tuple.elements.map(element => form(element.type).parameter),
      build.typeParameters.nodes.map(node => node.tsonic.definition));
  }
});

test("a named result alias is not a directly written bracketed result", async () => {
  const { checker, typeShape, arrays, selected, produce, capture } =
    await demandedResultProbe("Alias<T>", "direct(): T[];");
  const alias = checker.getReturnTypeOfSignature(produce);
  const direct = checker.getReturnTypeOfSignature(selected(arrays[0], "direct"));
  assert.equal(typeShape.isTypeIdenticalTo(alias.type, direct.type), true);
  assert.equal(typeShape.getTypeReferenceTarget(alias.type) === typeShape.getTypeReferenceTarget(direct.type), true);
  const result = capture({});
  assert.equal(result.kind, "ok");
  const raw = result.value;
  const [use] = raw.memberUses;
  const [signature] = raw.types.members[raw.types.types[use.read].form.value.inventory].calls;
  const returned = raw.types.types[raw.types.signatures[signature].result.value].form.value;
  assert.equal(returned.kind, "declared");
  const [argument] = returned.arguments;
  assert.equal(argument.explicitTypeNode, null);
  assert.equal(raw.types.types[argument.argument.value].form.value.kind, "tuple");
});

async function demandedResultProbe(result = "T[]", other = "crossed(): readonly T[];") {
  const source = "export function observe<K,V>(first: readonly (readonly [K,V])[], second: readonly (readonly [V,K])[]):boolean { first.produce; return true; }";
  const probe = await demandedTupleProperty(source, "produce", " type Alias<V> = V[]; "
    + `interface ReadonlyArray<T> { produce(): ${result}; ${other} } interface ReadonlyArray<T> { flag: boolean; }`);
  return { ...probe, produce: probe.method };
}

async function demandedTupleProperty(source, name, declarations, includeArrayIndex = true) {
  const fixture = await loadFrontFixture();
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const library = (includeArrayIndex ? fixture.sdk.barebonesLibContent : fixture.sdk.barebonesLibContent.replace("[n: number]: T;", "")) + declarations;
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source }, libraries: [{ name: "lib.es5.d.ts", text: library }] });
  const { deps, program, set } = fixture.openAndCapture(snapshot);
  const module = snapshot.entryPoint;
  const checked = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, module).file;
  const { ast } = checked;
  const { checker, typeShape } = checked.getSourceFileQueries(file);
  const [owner] = ast.statements(file);
  const arrays = ast.parameters(owner).map(formal => checker.getTypeFromTypeNode(ast.typeNode(formal)).type);
  const selected = (receiver, name) => typeShape.getCallSignatures(propertyRows(typeShape, receiver).find(row => row.name === name).type)[0];
  const method = selected(arrays[0], name);
  let observed = program;
  const capture = (query, limits = deps.navigationCapture, shape = {}) => {
    observed = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
      const queries = checked.getSourceFileQueries(sourceFile);
      return sourceFile === file ? { ...queries, checker: { ...queries.checker, ...query }, typeShape: { ...queries.typeShape, ...shape } } : queries;
    } }, OpenedProgram.table(program), set.modules.map(entry =>
      OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
    OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
    return captureSingleModule(fixture.front, { ...deps, navigationCapture: limits }, observed, module);
  };
  const reference = node => {
    const path = ast.getFileName(ast.getSourceFile(node));
    return { module: OpenedProgram.moduleAt(observed, path), node: OpenedProgram.syntax(observed).get(path).outcome.numbering.ids.get(node) };
  };
  return { ast, checker, typeShape, arrays, selected, method, capture, reference, owner, limits: deps.navigationCapture };
}

async function resultProbe(source, observedMethod = "produce", foreignSource) {
  const { fixture, program, deps, set, module, snapshot } = await opened(source, false, foreignSource);
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, module).file;
  const { ast } = checked;
  const { checker, typeShape } = checked.getSourceFileQueries(file);
  const build = ast.statements(file).find(node => ast.kindName(node) === "KindInterfaceDeclaration" && ast.text(ast.name(node)) === "Build");
  const constructor = checker.getSignatureFromDeclaration(ast.members(build)[0]);
  const arrays = typeShape.getSignatureParameterInfos(constructor).map(row =>
    typeShape.getUnionOrIntersectionTypes(row.type).find(arm => !typeShape.isNullish(arm)));
  const selected = (receiver, name) => typeShape.getCallSignatures(propertyRows(typeShape, receiver).find(row => row.name === name).type)[0];
  const produce = observedMethod === null ? null : selected(arrays[0], observedMethod);
  let observedProgram = program;
  const capture = (query, limits = deps.navigationCapture, shape = {}) => {
    observedProgram = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
      const queries = checked.getSourceFileQueries(sourceFile);
      return sourceFile === file ? { ...queries, checker: { ...queries.checker, ...query }, typeShape: { ...queries.typeShape, ...shape } } : queries;
    } }, OpenedProgram.table(program), set.modules.map(entry =>
      OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
    OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
    return captureSingleModule(fixture.front, { ...deps, navigationCapture: limits }, observedProgram, module);
  };
  const reference = node => {
    const path = ast.getFileName(ast.getSourceFile(node));
    return { module: OpenedProgram.moduleAt(observedProgram, path), node: OpenedProgram.syntax(observedProgram).get(path).outcome.numbering.ids.get(node) };
  };
  return { fixture, module, snapshot, program, deps, ast, checker, typeShape, arrays, selected, produce, capture, reference, limits: deps.navigationCapture };
}

test("neither a crossed native result target nor a different actual tuple argument earns the result association", async () => {
  const { checker, typeShape, arrays, selected, produce, capture } = await demandedResultProbe();
  const actual = checker.getReturnTypeOfSignature(produce);
  const crossed = checker.getReturnTypeOfSignature(selected(arrays[0], "crossed"));
  const unrelated = checker.getReturnTypeOfSignature(selected(arrays[1], "produce"));
  const target = type => typeShape.getTypeReferenceTarget(type);
  const firstArgument = type => typeShape.getTypeReferenceArgumentInfos(type)[0].argument;
  assert.equal(target(actual.type) === target(crossed.type), false);
  assert.equal(firstArgument(actual.type) === firstArgument(crossed.type), true);
  assert.equal(target(actual.type) === target(unrelated.type), true);
  assert.equal(firstArgument(actual.type) === firstArgument(unrelated.type), false);
  for (const wrong of [crossed, unrelated]) {
    let read = 0;
    assert.throws(() => capture({ acquireSourceType: observeSourceType(checker, request => {
      if (request.kind === "signature-return" && request.signature === produce) { read += 1; return wrong; }
    }) }), /a tuple requires its actual authored, projected or inferred destructuring association/u);
    assert.equal(read, 1);
  }
});

test("the exact bracketed result allowance bounds every cut before the actual original result reader", async () => {
  const stop = new Error("actual original result reader stopped");
  const run = async (dimension, cap, reads) => {
    const { ast, checker, produce, capture, limits } = await demandedResultProbe();
    const original = produce.target;
    const syntax = ast.typeNode(checker.getSignatureDeclaration(original));
    return capture({ acquireSourceType: observeSourceType(checker, request => {
      if (request.kind === "signature-return" && request.signature === produce) reads.push("selected");
      if (request.kind === "signature-return" && request.signature === original) { reads.push("original"); throw stop; }
      if (request.kind === "annotation" && request.node === syntax) reads.push("written");
    }) }, { ...limits, [dimension]: cap });
  };
  for (const [dimension, exact] of [["maximumCapturedFactsPerModule", 184], ["maximumCapturedEdgesPerModule", 251]]) {
    for (let cap = 0; cap < exact; cap += 1) {
      const reads = [];
      const result = await run(dimension, cap, reads);
      assert.equal(result.kind, "refused", `${dimension} ${cap}`);
      assert.equal(result.diagnostics.at(-1).code.name, "TSONIC_COMPILER_RESOURCE_LIMIT");
      assert.deepEqual(reads, [], `${dimension} ${cap}`);
    }
    const reads = [];
    await assert.rejects(run(dimension, exact, reads), error => error === stop, `${dimension} ${exact}`);
    assert.deepEqual(reads, ["original"]);
  }
});

function withComparator(signature) {
  return bracketed().replace("take(value: T): boolean;", `sort(compare?: ${signature}): boolean;`);
}

async function checkedComparators(syntax) {
  const { build, form, signatureOf, selected, recipes } = await checkedTupleMembers(withComparator(syntax), "sort");
  const callbacks = selected.map(({ method, receiver, native }) => {
    const comparator = form(method.parameters[0].type);
    assert.equal(comparator.kind, "optional");
    const callable = form(comparator.value);
    assert.equal(callable.kind, "callable");
    assert.equal(callable.calls.length, 1);
    const original = recipes.typeShape.getSignatureParameterInfos(native)[0].type;
    const present = recipes.typeShape.getUnionOrIntersectionTypes(original).find(arm => !recipes.typeShape.isNullish(arm));
    const [nativeCallback] = recipes.typeShape.getCallSignatures(present);
    return { receiver, callback: signatureOf(callable.calls[0]), nativeCallback };
  });
  return { build, form, callbacks, recipes };
}

async function comparatorProbe(signature) {
  const probe = await resultProbe(withComparator(signature));
  const { checker, selected, typeShape, produce } = probe;
  const receiver = checker.getReturnTypeOfSignature(produce).type;
  const comparator = typeShape.getSignatureParameterInfos(selected(receiver, "sort"))[0].type;
  const callable = typeShape.getUnionOrIntersectionTypes(comparator).find(arm => !typeShape.isNullish(arm));
  const [applied] = typeShape.getCallSignatures(callable);
  return { ...probe, receiver, applied, formal: typeShape.getSignatureParameterInfos(applied) };
}

async function demandedComparatorProbe(signature) {
  const source = "export function inspect<K,V>(values:(readonly [K,V])[]):boolean { values.sort; return true; }";
  const declarations = "type Identity<X>=X; type Comparator<X>=(value:X)=>number; "
    + `interface Array<T>{sort(compare?: ${signature}):boolean;} interface Array<T>{flag:boolean;}`;
  const probe = await demandedTupleProperty(source, "sort", declarations, false);
  const { typeShape, method } = probe;
  const comparator = typeShape.getSignatureParameterInfos(method)[0].type;
  const callable = typeShape.getUnionOrIntersectionTypes(comparator).find(arm => !typeShape.isNullish(arm));
  const [applied] = typeShape.getCallSignatures(callable);
  return { ...probe, applied, formal: typeShape.getSignatureParameterInfos(applied) };
}

test("both actual required comparator formals retain the independently qualified tuple occurrences", async () => {
  const syntax = "(left: T, right: T) => number";
  const { typeShape, receiver, applied, formal } = await comparatorProbe(syntax);
  const [slot] = typeShape.getTypeReferenceArgumentInfos(receiver);
  assert.equal(formal.every(parameter => parameter.parameterKind === "required" && parameter.type === slot.argument), true);
  assert.equal(typeShape.getSignatureParameterInfos(applied.target).every(parameter => parameter.type === slot.parameter), true);
  const { build, form, callbacks } = await checkedComparators(syntax);
  for (const { receiver, callback } of callbacks) {
    assert.equal(callback.parameters.length, 2);
    for (const parameter of callback.parameters) {
      assert.equal(parameter.kind, "required");
      assert.equal(parameter.type, receiver.element);
      const tuple = form(parameter.type);
      assert.equal(tuple.kind, "tuple");
      assert.equal(tuple.readonly, true);
      assert.deepEqual(tuple.elements.map(element => form(element.type).parameter),
        build.typeParameters.nodes.map(node => node.tsonic.definition));
    }
    assert.deepEqual(form(callback.result), { kind: "primitive", primitive: "float64" });
  }
});

test("an optional, alias-wrapped, composite or result occurrence gains no callback-formal authority", async () => {
  for (const signature of [
    "(value?: T) => number",
    "(value: Identity<T>) => number",
    "Comparator<T>",
    "((left: T) => number) & ((right: T) => number)",
    "(value: T) => Identity<T>",
  ]) {
    const { capture } = await demandedComparatorProbe(signature);
    assert.throws(() => capture({}), /a tuple requires its actual authored, projected or inferred destructuring association/u, signature);
  }
});

test("an unexpanded rest remains one rest array, not a required tuple formal", async () => {
  const syntax = "(...values: T[]) => number";
  const { formal } = await comparatorProbe(syntax);
  assert.equal(formal.length, 1);
  assert.equal(formal[0].parameterKind, "rest");
  const { callbacks, recipes } = await checkedComparators(syntax);
  for (const { receiver, callback, nativeCallback } of callbacks) {
    assert.equal(callback.parameters.length, 1);
    const [rest] = callback.parameters;
    assert.equal(rest.kind, "rest");
    const [nativeRest] = recipes.typeShape.getSignatureParameterInfos(nativeCallback);
    assert.equal(nativeRest.parameterKind, "rest");
    const array = recipes.application(nativeRest.type, rest.type, receiver.element);
    assert.equal(array.target === receiver.target && array.slot.argument === receiver.slot.argument, true);
    assert.deepEqual(array.description.group.definitions, receiver.description.group.definitions);
  }
});

test("another actual callback parameter root cannot qualify the selected required formal", async () => {
  const { capture, checker, applied, formal } = await demandedComparatorProbe("(left: T, right: T) => number");
  const [left, right] = formal;
  const [originalLeft, originalRight] = applied.target.parameters;
  assert.notEqual(originalLeft, originalRight);
  assert.equal(checker.getRootSymbols(left.sourceSymbol)[0] === originalLeft, true);
  const crossed = checker.getRootSymbols(right.sourceSymbol);
  assert.equal(crossed.length, 1);
  assert.equal(crossed[0] === originalRight, true);
  let reads = 0;
  assert.throws(() => capture({ getRootSymbols(symbol) {
    if (symbol === left.sourceSymbol) { reads += 1; return crossed; }
    return checker.getRootSymbols(symbol);
  } }), /a tuple requires its actual authored, projected or inferred destructuring association/u);
  assert.equal(reads, 1);
});

test("the callback formal proof stops at its actual original root without reading the next formal", async () => {
  const stop = new Error("actual callback formal root reader stopped");
  const run = async (dimension, cap, reads) => {
    const { capture, checker, formal, limits } = await demandedComparatorProbe("(left: T, right: T) => number");
    const [left, right] = formal.map(parameter => parameter.sourceSymbol);
    return capture({ getRootSymbols(symbol) {
      if (symbol === right) reads.push("right");
      if (symbol === left) { reads.push("left"); throw stop; }
      return checker.getRootSymbols(symbol);
    } }, { ...limits, [dimension]: cap });
  };
  for (const [dimension, exact] of [["maximumCapturedFactsPerModule", 344], ["maximumCapturedEdgesPerModule", 488 + topLevelCallableEndEdges]]) {
    for (let cap = 0; cap < exact; cap += 1) {
      const reads = [];
      const result = await run(dimension, cap, reads);
      assert.equal(result.kind, "refused", `${dimension} ${cap}`);
      assert.equal(result.diagnostics.at(-1).code.name, "TSONIC_COMPILER_RESOURCE_LIMIT");
      assert.deepEqual(reads, [], `${dimension} ${cap}`);
    }
    const reads = [];
    await assert.rejects(run(dimension, exact, reads), error => error === stop, `${dimension} ${exact}`);
    assert.deepEqual(reads, ["left"]);
  }
});

function withDeclaredTuple(result = "Iteration<[number, T]>", extra = "") {
  return bracketed().replace("take(value: T): boolean;", `entries(): ${result}; ${extra}`) +
    "interface Iteration<Item> { value: Item; }";
}

async function nestedResultProbe(source) {
  const probe = await resultProbe(source);
  const { checker, selected, produce } = probe;
  const receiver = checker.getReturnTypeOfSignature(produce).type;
  return { ...probe, receiver, entries: selected(receiver, "entries") };
}

async function demandedNestedResultProbe(result = "Iteration<[number, T]>", other = "") {
  const source = "export function inspect<K,V>(values:(readonly [K,V])[]):boolean { values.entries; return true; }";
  const declarations = "type Identity<Value> = Value; interface Iteration<Item> { value: Item; } "
    + `interface Array<T> { entries(): ${result}; ${other} } interface Array<T> { flag:boolean; }`;
  const probe = await demandedTupleProperty(source, "entries", declarations, false);
  return { ...probe, receiver: probe.arrays[0], entries: probe.method };
}

test("a declared result retains only the authored occurrence at the actually changed tuple slot", async () => {
  const syntax = withDeclaredTuple();
  const { receiver, checker, typeShape, entries } = await nestedResultProbe(syntax);
  const selected = checker.getReturnTypeOfSignature(entries).type;
  const original = checker.getReturnTypeOfSignature(entries.target).type;
  const target = type => typeShape.getTypeReferenceTarget(type);
  const inner = type => typeShape.getTypeReferenceArgumentInfos(type)[0];
  const before = inner(original);
  const after = inner(selected);
  assert.equal(target(original) === target(selected) && before.parameter === after.parameter, true);
  assert.equal(target(before.argument) === target(after.argument), true);
  const originals = typeShape.getTupleInfo(before.argument).elements;
  const actuals = typeShape.getTupleInfo(after.argument).elements;
  const { parameter, argument } = inner(receiver);
  assert.equal(originals[0].type === actuals[0].type && originals[1].type === parameter && actuals[1].type === argument, true);
  const { build, form, selected: found } = await checkedTupleMembers(syntax, "entries");
  for (const { method, receiver } of found) {
    const value = form(method.result);
    assert.equal(value.kind, "declared");
    assert.equal(value.arguments.length, 1);
    const outer = form(value.arguments[0]);
    assert.equal(outer.kind, "tuple");
    assert.equal(outer.readonly, false);
    assert.deepEqual(form(outer.elements[0].type), { kind: "primitive", primitive: "float64" });
    const selected = outer.elements[1].type;
    assert.equal(selected, receiver.element);
    const tuple = form(selected);
    assert.equal(tuple.kind, "tuple");
    assert.equal(tuple.readonly, true);
    assert.deepEqual(tuple.elements.map(element => form(element.type).parameter),
      build.typeParameters.nodes.map(node => node.tsonic.definition));
  }
});

test("ordinary forwarded parameter aliases retain the actual lexical binder of each merged declaration", async () => {
  const fixture = await loadFrontFixture();
  for (const order of [["left", "right"], ["right", "left"]]) {
    const source = "type Pick<First,Second> = Second; "
      + order.map(name => `export interface Owner<T> { ${name}(): Pick<boolean,T>; }`).join(" ");
    const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
      libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
    const { deps, program } = fixture.openAndCapture(snapshot);
    const result = captureSingleModule(fixture.front, deps, program, snapshot.entryPoint);
    assert.equal(result.kind, "ok");
    assert.deepEqual(result.diagnostics, []);
    const raw = result.value;
    const owners = raw.tree.statements.nodes.slice(1);
    assert.deepEqual(owners.map(owner => owner.members.nodes[0].name.text), order);
    assert.equal(raw.types.interfaceGroups.length, 1);
    for (const owner of owners) {
      const annotation = owner.members.nodes[0].type;
      const row = raw.annotations.find(entry => entry.node === annotation.id);
      const form = raw.types.types[row.type].form;
      assert.equal(form.kind, "available");
      assert.deepEqual(form.value.parameter, { module: raw.module, node: owner.typeParameters.nodes[0].id });
    }
  }
});

test("an alias cannot supply the written changed tuple slot, even at an identical native result", async () => {
  const { capture, checker, typeShape, receiver, selected, entries } = await demandedNestedResultProbe(
    "Iteration<[number, Identity<T>]>", "direct(): Iteration<[number, T]>;");
  const actual = checker.getReturnTypeOfSignature(entries);
  const direct = checker.getReturnTypeOfSignature(selected(receiver, "direct"));
  assert.equal(typeShape.isTypeIdenticalTo(actual.type, direct.type), true);
  let reads = 0;
  assert.throws(() => capture({ acquireSourceType: observeSourceType(checker, request => {
    if (request.kind === "signature-return" && request.signature === entries) reads += 1;
  }) }), /a projected tuple slot requires its actual authored binder/u);
  assert.equal(reads, 1);
});

test("a different tuple flag or changed unbound sibling cannot transport the nested source", async () => {
  const { capture, checker, typeShape, receiver, selected, entries } = await demandedNestedResultProbe(
    "Iteration<[number, T]>", "flags(): Iteration<readonly [number, T]>; sibling(): Iteration<[string, T]>;");
  const actual = checker.getReturnTypeOfSignature(entries);
  const order = type => typeShape.getTupleInfo(typeShape.getTypeReferenceArgumentInfos(type)[0].argument);
  const original = order(actual.type);
  for (const [name, error] of [
    ["flags", /a tuple requires its actual unchanged native slot inventory/u],
    ["sibling", /a projected tuple slot requires its actual selected type association/u],
  ]) {
    const wrong = checker.getReturnTypeOfSignature(selected(receiver, name));
    assert.equal(typeShape.getTypeReferenceTarget(actual.type) === typeShape.getTypeReferenceTarget(wrong.type), true);
    const tuple = order(wrong.type);
    assert.equal(original.elements[1].type === tuple.elements[1].type, true);
    assert.equal(name === "flags" ? original.readonly !== tuple.readonly : original.elements[0].type !== tuple.elements[0].type, true);
    let received = 0;
    assert.throws(() => capture({ acquireSourceType: observeSourceType(checker, request => {
      if (request.kind === "signature-return" && request.signature === entries) { received += 1; return wrong; }
    }) }), error, name);
    assert.equal(received, 1);
  }
});

test("the changed nested slot reads only after its unchanged sibling and the exact admission", async () => {
  const stop = new Error("actual original changed tuple element reader stopped");
  const run = async (dimension, cap, reads) => {
    const { ast, checker, capture, entries, limits } = await demandedNestedResultProbe();
    const annotation = ast.typeNode(checker.getSignatureDeclaration(entries.target));
    const tuple = ast.as.AsTypeReferenceNode(annotation).TypeArguments.Nodes[0];
    const [unchanged, changed] = ast.as.AsTupleTypeNode(tuple).Elements.Nodes;
    return capture({ acquireSourceType: observeSourceType(checker, request => {
      if (request.kind === "annotation" && request.node === unchanged) reads.push("unchanged");
      if (request.kind === "annotation" && request.node === changed) { reads.push("changed"); throw stop; }
    }) }, { ...limits, [dimension]: cap });
  };
  for (const [dimension, exact] of [["maximumCapturedFactsPerModule", 149], ["maximumCapturedEdgesPerModule", 236]]) {
    for (let cap = 0; cap < exact; cap += 1) {
      const reads = [];
      const result = await run(dimension, cap, reads);
      assert.equal(result.kind, "refused", `${dimension} ${cap}`);
      assert.equal(result.diagnostics.at(-1).code.name, "TSONIC_COMPILER_RESOURCE_LIMIT");
      assert.equal(reads.length === 0 || reads.length === 1 && reads[0] === "unchanged", true, `${dimension} ${cap}`);
    }
    const reads = [];
    await assert.rejects(run(dimension, exact, reads), error => error === stop, `${dimension} ${exact}`);
    assert.deepEqual(reads, ["unchanged", "changed"]);
  }
});

function expectTupleResult(raw, id) {
  const build = raw.tree.statements.nodes.find(node => node.name?.text === "Build").members.nodes[0];
  const row = raw.types.types[id];
  assert.equal(row.authoredTypeNode, null);
  assert.equal(row.form.value.kind, "tuple");
  assert.equal(row.form.value.readonly, true);
  assert.deepEqual(row.form.value.elements.map(element => raw.types.types[element.type].form.value.parameter),
    build.typeParameters.nodes.map(node => ({ module: raw.module, node: node.id })));
}

function directMutableMembers(members) {
  return bracketed("boolean").replaceAll(direct, "(readonly [K,V])[]").replace("take(value: T): boolean;", members);
}

function demandedMutableMember(members, { otherTuple = "V,K", declarations = "", name = "take", demand = `first.${name};` } = {}) {
  const source = `export function observe<K,V>(first:(readonly [K,V])[], second:(readonly [${otherTuple}])[]):boolean { ${demand} return true; }`;
  return demandedTupleProperty(source, name, `${declarations} interface Array<T> { ${members} } interface Array<T> { flag:boolean; }`, false);
}

test("the direct member and callback results qualify independently of their unrelated formals", async () => {
  for (const callback of [false, true]) {
    const text = directMutableMembers(callback ? "take(compare?: (value: number) => T): boolean;" : "take(value: number): T;")
      .replace("first?: (readonly [K,V])[]", "first?: (readonly [V,K])[]");
    const { build, form, signatureOf, declaration, recipes, receivers } = await checkedTupleReceivers(text);
    const source = declaration("Array", "take");
    const members = receivers.map(receiver => recipes.method(receiver, "take", source).signature);
    const signatures = callback ? members.map(method => {
      const optional = form(method.parameters[0].type);
      assert.equal(optional.kind, "optional");
      const compare = form(optional.value);
      assert.equal(compare.kind, "callable");
      assert.equal(compare.calls.length, 1);
      return signatureOf(compare.calls[0]);
    }) : members;
    assert.notEqual(signatures[0].id, signatures[1].id);
    const binders = build.typeParameters.nodes.map(node => node.tsonic.definition);
    for (const [position, signature] of signatures.entries()) {
      const expected = position === 0 ? [...binders].reverse() : binders;
      assert.deepEqual(form(signature.parameters[0].type), { kind: "primitive", primitive: "float64" });
      const tuple = form(signature.result);
      assert.equal(tuple.kind, "tuple");
      assert.equal(tuple.readonly, true);
      assert.deepEqual(tuple.elements.map(element => form(element.type)),
        expected.map(parameter => ({ kind: "param", parameter })));
    }
  }
});

test("an identical native result of another authored member cannot replace the selected signature's declaration", async () => {
  const { capture, checker, arrays: [receiver], selected, typeShape } = await demandedMutableMember("take(): T; other(): T;");
  const method = selected(receiver, "take");
  const unrelated = selected(receiver, "other");
  const wrong = checker.getSignatureDeclaration(unrelated);
  assert.notEqual(checker.getSignatureDeclaration(method), wrong);
  assert.equal(typeShape.isTypeIdenticalTo(checker.getReturnTypeOfSignature(method).type, checker.getReturnTypeOfSignature(unrelated).type), true);
  let reads = 0;
  assert.throws(() => capture({ getSignatureDeclaration(signature) {
    if (signature === method) { reads += 1; return wrong; }
    return checker.getSignatureDeclaration(signature);
  } }), /a tuple requires its actual authored, projected or inferred destructuring association/u);
  assert.ok(reads > 0);
});

test("the selected callback result cannot borrow the differently bound tuple from another receiver", async () => {
  const { arrays, capture, checker, selected, typeShape } = await demandedMutableMember("take(compare?: (value: T) => T): boolean;");
  const callbacks = arrays.map(receiver => {
    const [parameter] = typeShape.getSignatureParameterInfos(selected(receiver, "take"));
    const callable = typeShape.getUnionOrIntersectionTypes(parameter.type).find(arm => !typeShape.isNullish(arm));
    return typeShape.getCallSignatures(callable)[0];
  });
  const [actual, crossed] = callbacks;
  const original = checker.getReturnTypeOfSignature(actual);
  const replacement = checker.getReturnTypeOfSignature(crossed);
  assert.equal(actual.target === crossed.target, true);
  assert.equal(original.type === typeShape.getSignatureParameterInfos(actual)[0].type, true);
  assert.equal(original.type === replacement.type, false);
  assert.equal(capture({}).kind, "ok");
  let reads = 0;
  assert.throws(() => capture({ acquireSourceType: observeSourceType(checker, request => {
    if (request.kind === "signature-return" && request.signature === actual) { reads += 1; return replacement; }
  }) }), /a tuple requires its actual authored, projected or inferred destructuring association/u);
  assert.equal(reads, 1);
});

async function indexedTupleProbe(readonly) {
  const fixture = await loadFrontFixture();
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const declarations = `
    interface Selected<Key,Value> { ${readonly ? "readonly " : ""}[position: number]: Value; }
    interface Selected<Key,Value> { marker: Key; }
  `;
  const snapshot = fixture.projectSnapshot({
    sourceFiles: { "main.ts": "export type Read<A,B> = Selected<readonly [B,A], readonly [A,B]>[number];" },
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + declarations }],
  });
  const { deps, program, set } = fixture.openAndCapture(snapshot);
  const module = snapshot.entryPoint;
  const checked = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, module).file;
  const { ast } = checked;
  const { checker, typeShape } = checked.getSourceFileQueries(file);
  const [use] = ast.statements(file);
  const annotation = ast.typeNode(use);
  const syntax = ast.as.AsIndexedAccessTypeNode(annotation);
  const receipt = checker.getTypeFromTypeNode(annotation).indexedRead;
  assert.equal(fixture.sdk.hasDeclaredIndexReadEvidence(receipt), true);
  const capture = (query, limits = deps.navigationCapture) => {
    const observed = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
      const queries = checked.getSourceFileQueries(sourceFile);
      return sourceFile === file ? { ...queries, checker: { ...queries.checker, ...query } } : queries;
    } }, OpenedProgram.table(program), set.modules.map(entry =>
      OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
    OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
    return captureSingleModule(fixture.front, { ...deps, navigationCapture: limits }, observed, module);
  };
  return { ast, checker, typeShape, receipt, syntax, capture, module, limits: deps.navigationCapture };
}

test("the exact mutable and readonly index values retain the tuple without assigning it to their keys", async () => {
  for (const readonly of [false, true]) {
    const { capture, typeShape, receipt, module } = await indexedTupleProbe(readonly);
    const { receiver } = receipt;
    const [applied] = typeShape.getIndexInfos(receiver);
    const [original] = typeShape.getIndexInfos(typeShape.getTypeReferenceTarget(receiver));
    const [keySlot, slot] = typeShape.getTypeReferenceArgumentInfos(receiver);
    assert.equal(applied.declaration === original.declaration && applied.declaration === receipt.declaration && applied.keyType === receipt.index, true);
    assert.equal(applied.readonly === original.readonly && applied.readonly === readonly, true);
    assert.equal(original.valueType === slot.parameter && applied.valueType === slot.argument, true);
    assert.equal(keySlot.argument === slot.argument, false);
    const result = capture({});
    assert.equal(result.kind, "ok");
    const raw = result.value;
    const [use] = raw.tree.statements.nodes;
    const selected = raw.types.types[raw.annotations.find(row => row.node === use.type.id).type].form.value;
    const key = raw.types.types[raw.annotations.find(row => row.node === use.type.indexType.id).type].form.value;
    assert.deepEqual(key, { kind: "scalar", scalar: "number" });
    assert.equal(selected.kind, "tuple");
    assert.deepEqual(selected.elements.map(element => raw.types.types[element.type].form.value.parameter),
      use.typeParameters.nodes.map(parameter => ({ module, node: parameter.id })));
  }
});

test("a selected index from the wrong owner or a crossed template row does not qualify its tuple value", async () => {
  const fixture = await loadFrontFixture();
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": `
    interface Matrix<Value> { [numeric: number]: Value; readonly [text: string]: Value; }
    interface Matrix<Value> {}
    interface Foreign<Value> { [numeric: number]: Value; }
    export type Read<A,B> = Matrix<readonly [A,B]>[number];
  ` }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { deps, program, set } = fixture.openAndCapture(snapshot);
  const module = snapshot.entryPoint;
  const checked = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, module).file;
  const { ast } = checked;
  const { checker, typeShape } = checked.getSourceFileQueries(file);
  const [owner, , foreign, use] = ast.statements(file);
  const [numeric, text] = ast.members(owner);
  const annotation = ast.typeNode(use);
  const receipt = checker.getTypeFromTypeNode(annotation).indexedRead;
  assert.equal(fixture.sdk.hasDeclaredIndexReadEvidence(receipt), true);
  assert.equal(receipt.declaration === numeric, true);
  const inventory = typeShape.getStructuredInventory(receipt.receiver, () => null);
  assert.equal(inventory.kind, "complete");
  const [fromNumber, fromString] = [numeric, text].map(declaration => inventory.value.indexes.find(row => row.declaration === declaration));
  assert.equal(fromNumber.valueType === receipt.result && fromString.valueType === receipt.result, true);
  assert.notEqual(fromNumber.keyType, fromString.keyType);
  assert.equal(fromNumber.readonly, false);
  assert.equal(fromString.readonly, true);
  assert.equal(captureSingleModule(fixture.front, deps, program, module).kind, "ok");
  const object = ast.as.AsIndexedAccessTypeNode(annotation).ObjectType;
  const [operand] = ast.as.AsTypeReferenceNode(object).TypeArguments.Nodes;
  for (const replacement of [text, ast.members(foreign)[0]]) {
    let selected = 0;
    let later = 0;
    const crossed = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
      const queries = checked.getSourceFileQueries(sourceFile);
      return sourceFile !== file ? queries : { ...queries, checker: { ...queries.checker, acquireSourceType: observeSourceType(checker, (request, actual) => {
        if (request.kind !== "annotation") return;
        if (request.node === operand) later += 1;
        if (request.node === annotation) {
          assert.equal(actual.indexedRead === receipt, true);
          selected += 1;
          return { ...actual, indexedRead: { ...receipt, declaration: replacement } };
        }
      }) } };
    } }, OpenedProgram.table(program), set.modules.map(entry =>
      OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
    OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
    assert.throws(() => captureSingleModule(fixture.front, deps, crossed, module), /its actual native declared-index receipt/u);
    assert.equal(selected, 1);
    assert.equal(later, 0);
  }
});

test("direct result and index value binders preserve the exact paid stops", async () => {
  const member = await demandedMutableMember("take(value: number): T;");
  const callback = await demandedMutableMember("take(compare?: (value: number) => T): boolean;");
  const index = await indexedTupleProbe(false);
  const callbackOwner = callback.checker.getSignatureDeclaration(callback.method.target);
  const callbackAnnotation = callback.ast.typeNode(callback.ast.parameters(callbackOwner)[0]);
  const indexDeclaration = index.receipt.declaration;
  const endpoints = [
    [member, member.checker.getSignatureDeclaration(member.method.target), undefined, 281, 454 + topLevelCallableEndEdges],
    [callback, callbackAnnotation, undefined, 340, 528 + topLevelCallableEndEdges],
    [index, indexDeclaration, index.syntax.IndexType, 7, 27],
  ];
  for (const [probe, declaration, key, facts, edges] of endpoints) {
    const binder = probe.ast.typeNode(declaration);
    assert.notEqual(binder, undefined);
    const stop = new Error("actual direct endpoint's written binder reader stopped");
    const reads = [];
    const overrides = { acquireSourceType: observeSourceType(probe.checker, request => {
      if (request.kind === "annotation" && key !== undefined && request.node === key) reads.push("key");
      if (request.kind === "annotation" && request.node === binder) { reads.push("binder"); throw stop; }
    }) };
    for (const [dimension, exact] of [["maximumCapturedFactsPerModule", facts], ["maximumCapturedEdgesPerModule", edges]]) {
      const run = cap => probe.capture(overrides, { ...probe.limits, [dimension]: cap });
      primeCaptureReader(run, probe.limits[dimension], stop);
      for (let cap = 0; cap < exact; cap += 1) {
        reads.length = 0;
        const result = run(cap);
        assert.equal(result.kind, "refused", `${dimension} ${cap}`);
        assert.equal(result.diagnostics.at(-1).code.name, "TSONIC_COMPILER_RESOURCE_LIMIT");
        assert.equal(reads.includes("binder"), false, `${dimension} ${cap}`);
      }
      reads.length = 0;
      assert.throws(() => run(exact), error => error === stop, `${dimension} ${exact}`);
      assert.deepEqual(reads, key === undefined ? ["binder"] : ["key", "binder"]);
    }
  }
});

async function restDependencyProbe(second = "K,V", demanded = false) {
  const source = "interface Wrapped<Value> {}" +
    directMutableMembers("take(...items: (Wrapped<T> | T)[]): boolean;")
      .replace("second?: null | (readonly [K,V])[]", `second?: null | (readonly [${second}])[]`);
  const probe = demanded ? await demandedMutableMember("take(...items: (Wrapped<T> | T)[]): boolean;", {
    otherTuple: second, declarations: "interface Wrapped<Value> {} interface ReadonlyArray<T> { other: T; }",
  }) : await resultProbe(source, "take");
  const selected = probe.arrays.map(receiver => probe.selected(receiver, "take"));
  const original = probe.typeShape.getSignatureParameterInfos(selected[0].target)[0];
  const rest = selected.map(signature => probe.typeShape.getSignatureParameterInfos(signature)[0]);
  const parameters = probe.arrays.map(receiver => probe.typeShape.getTypeReferenceArgumentInfos(receiver)[0]);
  const arguments_ = rest.map(formal => probe.typeShape.getTypeReferenceArgumentInfos(formal.type)[0]);
  const annotation = probe.ast.typeNode(original.declaration);
  const { ast, checker } = probe;
  const declarations = ast.statements(ast.getSourceFile(annotation)).filter(node => ast.kindName(node) === "KindInterfaceDeclaration");
  const firstFormal = ast.typeNode(ast.parameters(demanded ? probe.owner : ast.members(declarations.find(node => ast.text(ast.name(node)) === "Build"))[0])[0]);
  const firstArm = demanded ? firstFormal : ast.as.AsUnionTypeNode(firstFormal).Types.Nodes[0];
  const tuple = ast.as.AsParenthesizedTypeNode(ast.as.AsArrayTypeNode(firstArm).ElementType).Type;
  const [element] = ast.as.AsTupleTypeNode(ast.as.AsTypeOperatorNode(tuple).Type).Elements.Nodes;
  const otherOwner = declarations.find(node => ast.text(ast.name(node)) === "ReadonlyArray");
  const foreignTarget = checker.getDeclaredTypeOfSymbol(checker.getSymbolAtLocation(ast.name(otherOwner)));
  for (const [index, formal] of rest.entries()) {
    assert.equal(formal.parameterKind, "rest");
    assert.equal(formal.declaration === original.declaration, true);
    assert.equal(probe.typeShape.getTypeReferenceTarget(formal.type) === probe.typeShape.getTypeReferenceTarget(probe.arrays[index]), true);
    assert.equal(arguments_[index].parameter === parameters[index].parameter && arguments_[index].scope === "local", true);
    assert.equal(probe.typeShape.getUnionOrIntersectionTypes(arguments_[index].argument).includes(parameters[index].argument), true);
  }
  return { ...probe, source, rest, parameters, arguments_, element, foreignTarget };
}

test("the changed merged dependency retains each actual composed rest union's own tuple use", async () => {
  for (const second of ["K,V", "V,K"]) {
    const { source, typeShape, rest, parameters, arguments_ } = await restDependencyProbe(second);
    assert.equal(rest[0].type === rest[1].type, second === "K,V");
    const { build, form, declaration, recipes, receivers } = await checkedTupleReceivers(source);
    const method = declaration("Array", "take");
    for (const [index, receiver] of receivers.entries()) {
      const { signature, native } = recipes.method(receiver, "take", method);
      assert.equal(signature.parameters.length, 1);
      assert.equal(signature.parameters[0].kind, "rest");
      const restType = signature.parameters[0].type;
      const nativeRest = recipes.typeShape.getSignatureParameterInfos(native)[0];
      assert.equal(nativeRest.parameterKind, "rest");
      const dependency = recipes.application(nativeRest.type, restType, form(restType).element);
      assert.equal(dependency.target === receiver.target, true);
      assert.deepEqual(dependency.description.group.definitions, receiver.description.group.definitions);
      const union = form(dependency.element);
      assert.equal(union.kind, "union");
      const arms = typeShape.getUnionOrIntersectionTypes(arguments_[index].argument);
      assert.equal(arms.length, 2);
      assert.equal(arms.includes(parameters[index].argument), true);
      assert.equal(union.members.length, 2);
      const bare = union.members.find(arm => form(arm).kind === "tuple");
      assert.equal(bare, receiver.element);
      const wrapped = form(union.members.find(arm => arm !== bare));
      assert.equal(wrapped.kind, "declared");
      assert.deepEqual(wrapped.arguments, [bare]);
      const tuple = form(bare);
      assert.equal(tuple.readonly, true);
      const binders = build.typeParameters.nodes.map(parameter => parameter.tsonic.definition);
      assert.deepEqual(tuple.elements.map(slot => form(slot.type).parameter),
        index === 1 && second === "V,K" ? [...binders].reverse() : binders);
    }
  }
});

test("a crossed changed target or acquired application cannot carry the earlier proved tuple into a different dependency", async () => {
  const { rest: [first, second], arguments_, checker, typeShape, foreignTarget, element, capture, limits } =
    await restDependencyProbe("V,K", true);
  assert.equal(typeShape.getTypeReferenceTarget(first.type) === foreignTarget, false);
  assert.equal(first.type === second.type, false);
  assert.equal(arguments_[0].parameter === arguments_[1].parameter && arguments_[0].argument !== arguments_[1].argument, true);
  const sharedTarget = typeShape.getTypeReferenceTarget(first.type);
  const crossedApplication = typeShape.acquireInterfaceApplication(second.type, sharedTarget, () => null);
  assert.equal(crossedApplication.kind, "complete");
  assert.equal(crossedApplication.value.source === second.type, true);
  assert.equal(crossedApplication.value.arguments[0].argument === arguments_[1].argument, true);
  for (const kind of ["actual", "target", "application"]) {
    let changedRead = false;
    let elementReads = 0;
    const run = () => capture({ acquireSourceType: observeSourceType(checker, request => {
      if (changedRead && request.kind === "annotation" && request.node === element) elementReads += 1;
    }) }, limits, {
      getTypeReferenceTarget(type) {
        if (kind === "target" && type === first.type) { changedRead = true; return foreignTarget; }
        return typeShape.getTypeReferenceTarget(type);
      },
      acquireInterfaceApplication(type, target, admit) {
        const result = typeShape.acquireInterfaceApplication(type, target, admit);
        if (type !== first.type || result.kind !== "complete") return result;
        changedRead = true;
        if (kind === "application") return crossedApplication;
        return result;
      },
    });
    if (kind === "actual") {
      const result = run();
      assert.equal(result.kind, "ok");
      const raw = result.value;
      const [use] = raw.memberUses;
      const [method] = raw.types.members[raw.types.types[use.read].form.value.inventory].calls;
      const formal = raw.types.types[raw.types.signatures[method].parameters[0].type].form.value;
      assert.equal(formal.kind, "merged-interface-dependency");
      assert.deepEqual(raw.types.types[formal.arguments[0]].form.value.members.map(id => raw.types.types[id].form.value.kind).sort(),
        ["declared", "tuple"]);
    } else {
      const message = kind === "target" ? "A native interface must borrow its actual native declaration application."
        : "A native interface must borrow its actual source and target application.";
      assert.throws(run, { message }, kind);
      assert.equal(elementReads, 0, kind);
    }
    assert.equal(changedRead, true);
  }
});

test("the changed dependency application preserves the original stop before its target and completed vector", async () => {
  const { rest: [first], capture, limits, typeShape, checker, element } = await restDependencyProbe("K,V", true);
  for (const [reader, facts, edges] of [["target", 325, 608 + topLevelCallableEndEdges], ["vector", 331, 635 + topLevelCallableEndEdges]]) {
    const stop = new Error(`actual changed dependency ${reader} reader stopped`);
    const run = navigationCapture => {
      let stopped = false;
      return capture({ acquireSourceType: observeSourceType(checker, request => {
        if (stopped && request.kind === "annotation") assert.equal(request.node === element, false);
      }) }, navigationCapture, {
        getTypeReferenceTarget(type) {
          assert.equal(stopped, false);
          if (type === first.type && reader === "target") { stopped = true; throw stop; }
          return typeShape.getTypeReferenceTarget(type);
        },
        acquireInterfaceApplication(type, target, admit) {
          assert.equal(stopped, false);
          const result = typeShape.acquireInterfaceApplication(type, target, admit);
          if (type !== first.type || reader !== "vector") return result;
          if (result.kind === "complete") { stopped = true; throw stop; }
          return result;
        },
      });
    };
    for (const [dimension, exact] of [["maximumCapturedFactsPerModule", facts], ["maximumCapturedEdgesPerModule", edges]]) {
      primeCaptureReader(cap => run({ ...limits, [dimension]: cap }), limits[dimension], stop);
      for (let cap = 0; cap < exact; cap += 1) {
        const result = run({ ...limits, [dimension]: cap });
        assert.equal(result.kind, "refused", `${reader} ${dimension} ${cap}`);
        assert.equal(result.diagnostics.at(-1).code.name, "TSONIC_COMPILER_RESOURCE_LIMIT");
      }
      assert.throws(() => run({ ...limits, [dimension]: exact }), error => error === stop, `${reader} ${dimension} ${exact}`);
    }
  }
});

function declaredRestSource(annotation = "Wrapped<T>[]", second = "K,V") {
  return "interface Wrapped<Value> {} interface Unrelated<Value> {} type Alias<Value> = Wrapped<Value>;" +
    directMutableMembers(`take(...items: ${annotation}): boolean;`)
      .replace("second?: null | (readonly [K,V])[]", `second?: null | (readonly [${second}])[]`);
}

async function declaredRestProbe(annotation = "Wrapped<T>[]", second = "K,V", demanded = false) {
  const probe = demanded ? await demandedMutableMember(`take(...items: ${annotation}): boolean;`, { otherTuple: second,
    declarations: "interface Wrapped<Value> {} interface Unrelated<Value> {} type Alias<Value> = Wrapped<Value>; interface ReadonlyArray<T> { other:T; }",
  }) : await resultProbe(declaredRestSource(annotation, second), "take");
  const selected = probe.arrays.map(receiver => probe.selected(receiver, "take"));
  const original = probe.typeShape.getSignatureParameterInfos(selected[0].target)[0];
  const selectedFormals = selected.map(signature => probe.typeShape.getSignatureParameterInfos(signature)[0]);
  const outer = [original, ...selectedFormals].map(formal => probe.typeShape.getTypeReferenceArgumentInfos(formal.type)[0]);
  const inner = outer.map(slot => probe.typeShape.getTypeReferenceArgumentInfos(slot.argument)[0]);
  const written = probe.ast.typeNode(original.declaration);
  return { ...probe, original, selectedFormals, outer, inner, written };
}

test("a directly declared rest element retains two ordered argument components without a union", async () => {
  const { ast, checker, typeShape, arrays, original, selectedFormals, outer, inner, written, capture, reference } = await declaredRestProbe();
  const before = typeShape.getTypeReferenceArgumentInfos(arrays[0])[0];
  assert.equal(inner[0].argument === before.parameter && inner[1].argument === before.argument, true);
  assert.equal(checker.getTypeFromTypeNode(written).type === original.type && original.declaration === selectedFormals[0].declaration, true);
  assert.equal(outer[0].parameter === outer[1].parameter && inner[0].parameter === inner[1].parameter, true);
  assert.equal(outer.every(slot => slot.scope === "local" && !typeShape.isUnion(slot.argument)), true);
  assert.equal(selectedFormals[0].type === selectedFormals[1].type, true);
  assert.equal(ast.kindName(ast.as.AsArrayTypeNode(written).ElementType), "KindTypeReference");
  const result = capture({});
  assert.equal(result.kind, "ok");
  const raw = result.value;
  const wrapped = raw.tree.statements.nodes.find(node => node.name?.text === "Wrapped");
  const authored = reference(ast.parent(original.declaration));
  const neutral = raw.types.signatures.find(signature => signature.target === null && signature.declaration?.module === authored.module
    && signature.declaration.node === authored.node);
  const formal = neutral.parameters[0];
  assert.equal(formal.kind, "rest");
  const rawRest = raw.types.types[formal.type];
  assert.equal(rawRest.form.value.kind, "merged-interface-dependency");
  const rawWrapper = raw.types.types[rawRest.form.value.arguments[0]];
  assert.equal(rawWrapper.form.value.kind, "declared");
  assert.deepEqual(rawWrapper.form.value.declaration, { module: raw.module, node: wrapped.id });
  const binder = ast.as.AsTypeReferenceNode(ast.as.AsArrayTypeNode(written).ElementType).TypeArguments.Nodes[0];
  const [binding] = rawWrapper.form.value.arguments;
  assert.deepEqual(binding.explicitTypeNode, reference(binder));
  const rawBinder = raw.types.types[binding.argument.value];
  const rootPath = rawComponentPath(raw.types.components, raw.types.components[rawRest.component]);
  assert.deepEqual(rawComponentPath(raw.types.components, raw.types.components[rawBinder.component]), [
    ...rootPath, { kind: "argument-place", index: 0 }, { kind: "argument-place", index: 0 },
  ]);

  const { build, form, declaration, recipes, receivers } = await checkedTupleReceivers(declaredRestSource());
  const selected = declaration("Array", "take");
  const parameters = build.typeParameters.nodes.map(parameter => parameter.tsonic.definition);
  for (const receiver of receivers) {
    const { signature, native } = recipes.method(receiver, "take", selected);
    assert.equal(signature.parameters.length, 1);
    assert.equal(signature.parameters[0].kind, "rest");
    const restType = signature.parameters[0].type;
    const nativeRest = recipes.typeShape.getSignatureParameterInfos(native)[0];
    assert.equal(nativeRest.parameterKind, "rest");
    const rest = recipes.application(nativeRest.type, restType, form(restType).element);
    assert.equal(rest.target === receiver.target, true);
    assert.deepEqual(rest.description.group.definitions, receiver.description.group.definitions);
    const inner = form(rest.element);
    assert.equal(inner.kind, "declared");
    assert.deepEqual(inner.arguments, [receiver.element]);
    const tuple = form(inner.arguments[0]);
    assert.equal(tuple.kind, "tuple");
    assert.equal(tuple.readonly, true);
    assert.deepEqual(tuple.elements.map(element => form(element.type).parameter), parameters);
  }
});

test("crossed declared rest outer or inner targets and slots do not read the written binder", async () => {
  const probe = await declaredRestProbe(undefined, "V,K", true);
  const { ast, checker, typeShape, capture, limits, selectedFormals, outer, inner, written } = probe;
  const element = ast.as.AsArrayTypeNode(written).ElementType;
  const [binder] = ast.as.AsTypeReferenceNode(element).TypeArguments.Nodes;
  const declarations = ast.statements(ast.getSourceFile(written)).filter(node => ast.kindName(node) === "KindInterfaceDeclaration");
  const declaredTarget = name => checker.getDeclaredTypeOfSymbol(checker.getSymbolAtLocation(ast.name(declarations.find(node => ast.text(ast.name(node)) === name))));
  const foreignOuter = declaredTarget("ReadonlyArray");
  const foreignInner = declaredTarget("Unrelated");
  assert.equal(typeShape.getTypeReferenceTarget(selectedFormals[0].type) === foreignOuter, false);
  assert.equal(typeShape.getTypeReferenceTarget(outer[1].argument) === foreignInner, false);
  assert.equal(outer[1].parameter === outer[2].parameter && outer[1].argument !== outer[2].argument, true);
  assert.equal(inner[1].parameter === inner[2].parameter && inner[1].argument !== inner[2].argument, true);
  const cases = [
    ["getTypeReferenceTarget", selectedFormals[0].type, foreignOuter, "outer target"],
    ["getTypeReferenceTarget", outer[1].argument, foreignInner, "inner target"],
    ["getTypeReferenceArgumentInfos", selectedFormals[0].type, [outer[2]], "outer slot"],
    ["getTypeReferenceArgumentInfos", outer[1].argument, [inner[2]], "inner slot"],
  ];
  for (const [read, type, crossed, label] of cases) {
    let replaced = false;
    let binderReads = 0;
    assert.throws(() => capture({ acquireSourceType: observeSourceType(checker, request => {
      if (replaced && request.kind === "annotation" && request.node === binder) binderReads += 1;
    }) }, limits, { [read](subject) {
      if (subject === type && !replaced) { replaced = true; return crossed; }
      return typeShape[read](subject);
    } }), /a tuple requires its actual authored, projected or inferred destructuring association/u, label);
    assert.equal(replaced, true, label);
    assert.equal(binderReads, 0, label);
  }
});

test("an alias spelling of the declared rest element supplies no authored slot relation", async () => {
  const { ast, checker, typeShape, outer, inner, written, capture } = await declaredRestProbe("Alias<T>[]", "K,V", true);
  const element = ast.as.AsArrayTypeNode(written).ElementType;
  const name = ast.as.AsTypeReferenceNode(element).TypeName;
  const target = typeShape.getTypeReferenceTarget(outer[1].argument);
  assert.equal(typeShape.getTypeReferenceTarget(outer[0].argument) === target, true);
  assert.equal(checker.getSymbolAtLocation(name) === checker.getTypeSymbol(target), false);
  assert.equal(typeShape.isTuple(inner[1].argument), true);
  assert.throws(() => capture({}), /a tuple requires its actual authored, projected or inferred destructuring association/u);
});

test("the original declared rest inner target stop is paid before selected slots or the written binder", async () => {
  const { ast, checker, typeShape, outer, written, capture, limits } = await declaredRestProbe(undefined, "K,V", true);
  const element = ast.as.AsArrayTypeNode(written).ElementType;
  const [binder] = ast.as.AsTypeReferenceNode(element).TypeArguments.Nodes;
  const selected = outer[1].argument;
  const stop = new Error("actual selected declared rest element target reader stopped");
  const run = navigationCapture => {
    let targetRead = false;
    return capture({ acquireSourceType: observeSourceType(checker, request => {
      if (targetRead && request.kind === "annotation") assert.equal(request.node === binder, false);
    }) }, navigationCapture, {
      getTypeReferenceTarget(type) {
        if (type === selected) { targetRead = true; throw stop; }
        return typeShape.getTypeReferenceTarget(type);
      },
      getTypeReferenceArgumentInfos(type) {
        assert.equal(type === selected, false);
        return typeShape.getTypeReferenceArgumentInfos(type);
      },
    });
  };
  for (const [dimension, exact] of [["maximumCapturedFactsPerModule", 308], ["maximumCapturedEdgesPerModule", 542 + topLevelCallableEndEdges]]) {
    primeCaptureReader(cap => run({ ...limits, [dimension]: cap }), limits[dimension], stop);
    for (let cap = 0; cap < exact; cap += 1) {
      const result = run({ ...limits, [dimension]: cap });
      assert.equal(result.kind, "refused", `${dimension} ${cap}`);
      assert.equal(result.diagnostics.at(-1).code.name, "TSONIC_COMPILER_RESOURCE_LIMIT");
    }
    assert.throws(() => run({ ...limits, [dimension]: exact }), error => error === stop, dimension);
  }
});

function recursiveTupleProbe(right = "T[]") {
  return demandedMutableMember(`left(): T[]; right(): ${right}; consume(value: T): T;`, {
    name: "left", demand: "first.left; first.right;", declarations: "type Same<Value> = Value;",
  });
}

function selectedRawMethod(raw, use) {
  const callable = raw.types.types[use.read].form.value;
  assert.equal(callable.kind, "structure");
  const table = raw.types.members[callable.inventory];
  assert.equal(table.calls.length, 1);
  return raw.types.signatures[table.calls[0]];
}

test("recursive results with the same native receiver and tuple still own distinct callable application evidence", async () => {
  const { ast, checker, typeShape, arrays: [receiver], selected, capture, reference } = await recursiveTupleProbe();
  const [leftNative, rightNative] = ["left", "right"].map(name => selected(receiver, name));
  const [leftOwner, rightOwner] = [leftNative, rightNative].map(signature => checker.getSignatureDeclaration(signature.target));
  assert.equal(leftOwner === rightOwner || ast.typeNode(leftOwner) === ast.typeNode(rightOwner), false);
  const [leftType, rightType] = [leftNative, rightNative].map(signature => checker.getReturnTypeOfSignature(signature).type);
  assert.equal(leftType === receiver && rightType === receiver, true);
  assert.equal(selected(leftType, "consume") === selected(rightType, "consume"), true);
  const [nativeSlot] = typeShape.getTypeReferenceArgumentInfos(receiver);
  assert.equal(nativeSlot.scope === "local" && typeShape.isTuple(nativeSlot.argument), true);
  const captured = capture({});
  assert.equal(captured.kind, "ok");
  const raw = captured.value;
  assert.equal(raw.memberUses.length, 2);
  const applied = [leftOwner, rightOwner].map(owner => {
    const ref = reference(owner);
    const use = raw.memberUses.find(entry => entry.selectedDeclaration.module === ref.module && entry.selectedDeclaration.node === ref.node);
    assert.ok(use);
    const method = selectedRawMethod(raw, use);
    assert.deepEqual(method.declaration, ref);
    const row = raw.types.types[method.result.value];
    const position = raw.types.components[row.component];
    assert.deepEqual(position.root, use.occurrence);
    assert.deepEqual(position.path.step, { kind: "result", signature: method.id });
    assert.equal(row.form.value.kind, "merged-interface-dependency");
    assert.equal(row.form.value.arguments.length, 1);
    return { method, row, argument: row.form.value.arguments[0] };
  });
  const [left, right] = applied;
  assert.notEqual(left.method.id, right.method.id);
  assert.notEqual(left.row.component, right.row.component);
  assert.equal(left.row.form.value.group === right.row.form.value.group, true);
  assert.notEqual(left.argument, right.argument);
  const [fn] = raw.tree.statements.nodes;
  for (const { argument } of applied) {
    const tuple = raw.types.types[argument].form.value;
    assert.equal(tuple.kind, "tuple");
    assert.equal(tuple.readonly, true);
    assert.deepEqual(tuple.elements.map(element => raw.types.types[element.type].form.value.parameter),
      fn.typeParameters.nodes.map(parameter => ({ module: raw.module, node: parameter.id })));
  }
});

test("an equal native recursive result with an unproved authored owner cannot use the active receiver's tuple evidence", async () => {
  const { ast, checker, arrays: [receiver], selected, capture } = await recursiveTupleProbe("Same<T[]>");
  const [left, right] = ["left", "right"].map(name => selected(receiver, name));
  const leftOwner = checker.getSignatureDeclaration(left.target);
  const rightOwner = checker.getSignatureDeclaration(right.target);
  assert.equal(checker.getReturnTypeOfSignature(left).type === receiver && checker.getReturnTypeOfSignature(right).type === receiver, true);
  assert.equal(ast.kindName(ast.typeNode(leftOwner)), "KindArrayType");
  assert.equal(ast.kindName(ast.typeNode(rightOwner)), "KindTypeReference");
  assert.throws(() => capture({}), /a tuple requires its actual authored, projected or inferred destructuring association/u);
});

test("two qualified receiver applications share one paid neutral native description", async () => {
  const { arrays: [receiver], typeShape, capture, limits } = await recursiveTupleProbe();
  const target = typeShape.getTypeReferenceTarget(receiver);
  assert.equal(receiver === target, false);
  const stop = new Error("the actual neutral description reader stopped");
  const reads = [];
  const run = (navigationCapture, refuse) => {
    reads.length = 0;
    return capture({}, navigationCapture, {
      getStructuredInventory(type, admit) {
        if (type === receiver) reads.push("projected");
        if (type === target) { reads.push("neutral"); if (refuse) throw stop; }
        return typeShape.getStructuredInventory(type, admit);
      },
    });
  };
  const complete = run(limits, false);
  assert.equal(complete.kind, "ok");
  assert.deepEqual(reads, ["neutral"]);
  assert.equal(complete.value.memberUses.length, 2);
  for (const [dimension, exact] of [["maximumCapturedFactsPerModule", 56], ["maximumCapturedEdgesPerModule", 84]]) {
    const attempt = cap => run({ ...limits, [dimension]: cap }, true);
    primeCaptureReader(attempt, limits[dimension], stop);
    for (let cap = 0; cap < exact; cap += 1) {
      const result = attempt(cap);
      assert.equal(result.kind, "refused", `${dimension} ${cap}`);
      assert.equal(result.diagnostics.at(-1).code.name, "TSONIC_COMPILER_RESOURCE_LIMIT");
      assert.deepEqual(reads, [], `${dimension} ${cap}`);
    }
    assert.throws(() => attempt(exact), error => error === stop, dimension);
    assert.deepEqual(reads, ["neutral"]);
  }
  assert.equal(capture({}).kind, "ok", "a stopped capture leaves no inventory in the next capture");
});

test("equal native multi-slot receivers in different merged owners retain both actual binder origins", async () => {
  const fixture = await loadFrontFixture();
  const source = `
    export interface Pair<Left, Right> { first: Pair<Left, Right>; consult(pick: Left, drop: Right): boolean; }
    export interface Pair<Left, Right> { second: Pair<Left, Right>; }
  `;
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const { program } = fixture.openAndCapture(snapshot);
  const module = snapshot.entryPoint;
  const checked = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, module).file;
  const { ast } = checked;
  const { checker, typeShape } = checked.getSourceFileQueries(file);
  const [firstOwner, secondOwner] = ast.statements(file);
  const firstUse = ast.typeNode(ast.members(firstOwner)[0]);
  const secondUse = ast.typeNode(ast.members(secondOwner)[0]);
  const first = checker.getTypeFromTypeNode(firstUse).type;
  const second = checker.getTypeFromTypeNode(secondUse).type;
  assert.equal(first === second && typeShape.getTypeReferenceTarget(first) === typeShape.getTypeReferenceTarget(second), true);
  const slots = typeShape.getTypeReferenceArgumentInfos(first);
  assert.equal(slots.length, 2);
  assert.equal(slots.every(slot => slot.scope === "local" && slot.parameter === slot.argument), true);
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { membersOf, memberTypeOf } = await import("../../packages/host/dist/decls/index.js");
  const input = { ...analysisInput(fixture, "sdk-minimal"), snapshot };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { modules, types, typeWork, interfaceDescriptionOf, classDescriptionOf } = captured.value;
  const deps = { modules, types, typeWork, interfaceDescriptionOf, classDescriptionOf, typeExpansion: input.limits.instantiation.typeExpansion };
  const owners = modules.find(row => row.module.module === module).module.tree.statements.nodes;
  const declaration = owners[0].members.nodes[1];
  const signatures = owners.map(owner => {
    const [property] = owner.members.nodes;
    const receiver = property.type.tsonic.type.value;
    const inventory = membersOf(deps, receiver).value;
    assert.equal(inventory.kind, "ok");
    const member = inventory.value.members.findIndex(row => row.key.kind === "text" && row.key.value === "consult");
    assert.ok(member >= 0);
    const selected = memberTypeOf(deps, { receiver, member, access: "read" }).value;
    assert.equal(selected.kind, "ok");
    const callable = fixture.types.readType(types, selected.value.read);
    assert.equal(callable.kind, "callable");
    assert.equal(callable.calls.length, 1);
    const signature = fixture.types.readSignature(types, callable.calls[0]);
    assert.equal(signature.declaration, declaration.tsonic.definition);
    assert.deepEqual(signature.parameters.map(formal => fixture.types.readType(types, formal.type)),
      owner.typeParameters.nodes.map(parameter => ({ kind: "param", parameter: parameter.tsonic.definition })));
    return signature;
  });
  assert.notEqual(signatures[0].id, signatures[1].id);
});

async function jointRestResultProbe() {
  const probe = await demandedMutableMember("take(...items: Wrapped<T>[]): T[]; other(): T[];", {
    declarations: "interface Wrapped<Value> {}",
  });
  const { ast, arrays: [receiver], checker, selected, typeShape } = probe;
  const signature = selected(receiver, "take");
  const actualDeclaration = checker.getSignatureDeclaration(signature.target);
  const other = selected(receiver, "other");
  const opposite = checker.getSignatureDeclaration(other.target);
  assert.equal(actualDeclaration === opposite, false);
  assert.equal(checker.getSignatureDeclaration(signature) === actualDeclaration && checker.getReturnTypeOfSignature(signature).type === receiver &&
    checker.getReturnTypeOfSignature(other).type === receiver, true);
  const [formal] = typeShape.getSignatureParameterInfos(signature);
  assert.equal(ast.parent(formal.declaration) === actualDeclaration, true);
  assert.equal(formal.parameterKind, "rest");
  return { ...probe, receiver, signature, actualDeclaration, opposite, formal };
}

test("wrapped rest and a bracketed result retain their own occurrences under one selected declaration", async () => {
  const { receiver, signature, actualDeclaration, opposite, reference, capture, checker } = await jointRestResultProbe();
  const result = capture({});
  assert.equal(result.kind, "ok");
  const raw = result.value;
  const [use] = raw.memberUses;
  const applied = selectedRawMethod(raw, use);
  assert.deepEqual(applied.declaration, reference(actualDeclaration));
  const rest = raw.types.types[applied.parameters[0].type];
  const answer = raw.types.types[applied.result.value];
  assert.equal(rest.form.value.kind, "merged-interface-dependency");
  const wrapper = raw.types.types[rest.form.value.arguments[0]];
  const restTuple = raw.types.types[wrapper.form.value.arguments[0].argument.value];
  assert.equal(restTuple.form.value.kind, "tuple");
  assert.equal(restTuple.form.value.readonly, true);
  assert.equal(answer.form.value.kind, "merged-interface-dependency");
  const resultTuple = raw.types.types[answer.form.value.arguments[0]];
  assert.equal(resultTuple.form.value.kind, "tuple");
  assert.notEqual(restTuple.component, resultTuple.component);
  assert.deepEqual(restTuple.form.value.elements.map(slot => raw.types.types[slot.type].form.value.parameter),
    resultTuple.form.value.elements.map(slot => raw.types.types[slot.type].form.value.parameter));
  assert.notEqual(rest.component, answer.component);
  assert.equal(checker.getReturnTypeOfSignature(signature).type === receiver, true);
  let crossed = 0;
  assert.throws(() => capture({ getSignatureDeclaration(projection) {
    if (projection === signature) { crossed += 1; return opposite; }
    return checker.getSignatureDeclaration(projection);
  } }), /a tuple requires its actual authored, projected or inferred destructuring association/u);
  assert.ok(crossed > 0);
});

test("the joint rest and result declaration proof keeps its first paid reader stop", async () => {
  const { checker, signature, formal, capture, limits } = await jointRestResultProbe();
  const stop = new Error("the actual selected declaration reader stopped");
  const reads = [];
  const run = navigationCapture => {
    reads.length = 0;
    return capture({
      getSignatureDeclaration(selected) {
        if (selected === signature) { reads.push("selected declaration"); throw stop; }
        return checker.getSignatureDeclaration(selected);
      },
      getRootSymbols(symbol) {
        if (symbol === formal.sourceSymbol) reads.push("formal root");
        return checker.getRootSymbols(symbol);
      },
      acquireSourceType: observeSourceType(checker, request => {
        if (request.kind === "signature-return" && request.signature === signature) reads.push("selected result");
      }),
    }, navigationCapture);
  };
  for (const [dimension, exact] of [["maximumCapturedFactsPerModule", 357], ["maximumCapturedEdgesPerModule", 659 + topLevelCallableEndEdges]]) {
    primeCaptureReader(cap => run({ ...limits, [dimension]: cap }), limits[dimension], stop);
    for (let cap = 0; cap < exact; cap += 1) {
      const result = run({ ...limits, [dimension]: cap });
      assert.equal(result.kind, "refused", `${dimension} ${cap}`);
      assert.equal(result.diagnostics.at(-1).code.name, "TSONIC_COMPILER_RESOURCE_LIMIT");
      assert.deepEqual(reads, [], `${dimension} ${cap}`);
    }
    assert.throws(() => run({ ...limits, [dimension]: exact }), error => error === stop, dimension);
    assert.deepEqual(reads, ["selected declaration"]);
  }
});

test("a callable inventory does not fetch the next native signature before its edge is paid", async () => {
  const { fixture, program, deps, set, module } = await opened(
    "interface Build { make(): { (value: boolean): boolean; (value: string): string }; }");
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, module).file;
  const { ast } = checked;
  const { checker, typeShape } = checked.getSourceFileQueries(file);
  const build = ast.statements(file).find(node => ast.kindName(node) === "KindInterfaceDeclaration" && ast.text(ast.name(node)) === "Build");
  const target = checker.getReturnTypeOfSignature(checker.getSignatureFromDeclaration(ast.members(build)[0])).type;
  const expected = typeShape.getCallSignatures(target);
  assert.equal(expected.length, 2);
  assert.equal(expected[0] !== expected[1], true);
  const stop = new Error("actual second call signature row stopped");
  const reads = [];
  const observed = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
    const queries = checked.getSourceFileQueries(sourceFile);
    if (sourceFile !== file) return queries;
    return { ...queries, typeShape: { ...queries.typeShape, getStructuredInventory(type, admit) {
      const selected = queries.typeShape.getStructuredInventory(type, admit);
      if (type !== target || selected.kind !== "complete") return selected;
      const signatures = new Proxy(selected.value.signatures, { get(source, key, receiver) {
        const value = Reflect.get(source, key, receiver);
        if (key === "0" || key === "1") {
          assert.equal(value === expected[Number(key)], true, key);
          reads.push(Number(key));
          if (key === "1") throw stop;
        }
        return value;
      } });
      return { kind: "complete", value: { ...selected.value, signatures } };
    } } };
  } }, OpenedProgram.table(program), set.modules.map(entry =>
    OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
  OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
  const run = maximumCapturedEdgesPerModule => {
    reads.length = 0;
    return captureSingleModule(fixture.front, { ...deps,
      navigationCapture: { ...deps.navigationCapture, maximumCapturedEdgesPerModule } }, observed, module);
  };
  primeCaptureReader(run, deps.navigationCapture.maximumCapturedEdgesPerModule, stop);
  const secondRowEdge = 166;
  for (let cap = 0; cap < secondRowEdge; cap += 1) {
    const result = run(cap);
    assert.equal(result.kind, "refused", String(cap));
    assert.equal(result.diagnostics.at(-1).code.name, "TSONIC_COMPILER_RESOURCE_LIMIT", String(cap));
    assert.equal(reads.includes(1), false, String(cap));
  }
  assert.deepEqual(reads, [0]);
  assert.throws(() => run(secondRowEdge), error => error === stop);
  assert.deepEqual(reads, [0, 1]);
  assert.equal(captureSingleModule(fixture.front, deps, program, module).kind, "ok");
});

test("type-form classification does not fetch the next native declaration before its edge is paid", async () => {
  const { fixture, program, deps, set, module } = await opened(
    "interface Build { make(): Joined; } interface Joined { first: boolean; } interface Joined { second: string; }");
  const { OpenedProgram } = await import("../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(program);
  const file = OpenedProgram.file(program, module).file;
  const { ast } = checked;
  const { checker } = checked.getSourceFileQueries(file);
  const build = ast.statements(file).find(node => ast.kindName(node) === "KindInterfaceDeclaration" && ast.text(ast.name(node)) === "Build");
  const target = checker.getReturnTypeOfSignature(checker.getSignatureFromDeclaration(ast.members(build)[0])).type;
  const symbol = checker.getTypeSymbol(target);
  const expected = checker.getSymbolDeclarations(symbol);
  const authored = ast.statements(file).filter(node => ast.kindName(node) === "KindInterfaceDeclaration" && ast.text(ast.name(node)) === "Joined");
  assert.equal(expected.length, 2);
  assert.equal(expected[0] === authored[0] && expected[1] === authored[1], true);
  const stop = new Error("actual second merged declaration row stopped");
  const reads = [];
  const observed = OpenedProgram.create({ ...checked, getSourceFileQueries(sourceFile) {
    const queries = checked.getSourceFileQueries(sourceFile);
    if (sourceFile !== file) return queries;
    return { ...queries, checker: { ...queries.checker, getSymbolDeclarations(candidate) {
      const rows = queries.checker.getSymbolDeclarations(candidate);
      if (candidate !== symbol) return rows;
      return new Proxy(rows, { get(source, key, receiver) {
        const value = Reflect.get(source, key, receiver);
        if (key === "0" || key === "1") {
          assert.equal(value === expected[Number(key)], true, key);
          reads.push(Number(key));
          if (key === "1") throw stop;
        }
        return value;
      } });
    } } };
  } }, OpenedProgram.table(program), set.modules.map(entry =>
    OpenedProgram.file(program, entry.kind === "snapshot" ? entry.module : entry.document.module)),
  OpenedProgram.libraryData(program), OpenedProgram.contributions(program), OpenedProgram.arrayIteration(program), OpenedProgram.stringIteration(program));
  const run = maximumCapturedEdgesPerModule => {
    reads.length = 0;
    return captureSingleModule(fixture.front, { ...deps,
      navigationCapture: { ...deps.navigationCapture, maximumCapturedEdgesPerModule } }, observed, module);
  };
  primeCaptureReader(run, deps.navigationCapture.maximumCapturedEdgesPerModule, stop);
  const secondRowEdge = 162;
  for (let cap = 0; cap < secondRowEdge; cap += 1) {
    const result = run(cap);
    assert.equal(result.kind, "refused", String(cap));
    assert.equal(result.diagnostics.at(-1).code.name, "TSONIC_COMPILER_RESOURCE_LIMIT", String(cap));
    assert.equal(reads.includes(1), false, String(cap));
  }
  assert.deepEqual(reads, [0]);
  assert.throws(() => run(secondRowEdge), error => error === stop);
  assert.deepEqual(reads, [0, 1]);
  assert.equal(captureSingleModule(fixture.front, deps, program, module).kind, "ok");
});
