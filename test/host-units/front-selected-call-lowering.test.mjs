import assert from "node:assert/strict";
import { test } from "node:test";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { lowerSingleCheckedModule, captureSingleModule, loadFrontFixture, rawComponentPath } from "./fixtures/front/checked-module.mjs";

test("a supplied optional argument preserves its actual original omission arm in Checked", async () => {
  const fixture = await loadFrontFixture();
  const source = "function witness<T>(value?:T, other?:T):boolean { return true; } "
    + "export function run(flag:boolean):boolean { return witness(flag, flag); }";
  const { module, raw, checked, definitions, interner, exports } = fixture.checkedModuleOf(source);
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const original = source.replace(", other?:T", "").replace("witness(flag, flag)", "witness(flag)");
  const verified = captureSourceBarrier(analysisInput(fixture, "sdk-minimal", original));
  assert.equal(verified.kind, "ok", JSON.stringify(verified.diagnostics));
  const [call] = raw.calls;
  const signature = raw.types.signatures[call.declarationOrder.value[0]];
  const [candidate] = raw.types.candidates[call.candidates].candidates;
  const contributions = candidate.inferenceContributions.value;
  assert.deepEqual(contributions.map(row => [row.origin.kind, row.origin.parameterIndex]), [["argument", 0], ["argument", 1]]);
  const paths = contributions.map((row, index) => {
    const formal = raw.types.types[row.formal];
    const { members } = raw.types.types[signature.parameters[index].type].form.value;
    const arm = members.findIndex(member => raw.types.types[member].form.value.kind === "parameter");
    const path = rawComponentPath(raw.types.components, raw.types.components[formal.component]);
    assert.deepEqual(path, [{ kind: "parameter", signature: signature.id, index }, { kind: "union-member", index: arm }]);
    assert.deepEqual(formal.form, raw.types.types[members[arm]].form);
    return path;
  });
  const body = checked.bodies.find(row => row.candidateLists.length !== 0);
  const lowered = body.candidateLists[0].candidates[0].contributions;
  assert.equal(lowered.length, contributions.length);
  for (const [index, row] of lowered.entries()) {
    const [slot, arm] = row.component.path;
    assert.deepEqual(row.component.root, { kind: "item", value: { owner: definitions.rows.find(def => def.node === signature.declaration.node).definition,
      node: signature.declaration.node } });
    assert.equal(row.source.value.node, contributions[index].origin.subject.node);
    assert.deepEqual(slot, { kind: "parameter", signature: slot.signature, index });
    assert.deepEqual(arm, { kind: "optional-value" });
    const original = fixture.types.readSignature(interner, slot.signature);
    assert.deepEqual(original.owner, row.component.root);
    const parameter = original.parameters[index];
    assert.equal(parameter.kind, "optional");
    const formal = fixture.types.readType(interner, parameter.type);
    assert.equal(formal.kind, "optional");
    assert.deepEqual(fixture.types.readType(interner, formal.value), { kind: "param", parameter: row.parameter });
  }
  const opened = fixture.openedModule(source.replace("value?:T,", "value?:T|undefined,"));
  assert.equal(opened.module, module);
  assert.throws(() => captureSingleModule(fixture.front, opened.deps, opened.program, opened.module),
    /projected, tail or receiver inference contribution capture is not implemented/u);

  const [first, second] = contributions;
  const assertRejected = (types, reason) => {
    const deps = { ...fixture.lowerDepsFor(definitions, fixture.types.createTypeInterner(), source),
      exportsOf: requested => requested === module ? exports : null };
    assert.throws(() => lowerSingleCheckedModule(fixture.front, deps, { ...raw, types }), reason);
  };
  assertRejected({ ...raw.types, candidates: raw.types.candidates.map(list => list.id !== call.candidates ? list : {
    ...list, candidates: [{ ...candidate, inferenceContributions: { kind: "available", value: [{ ...first, formal: second.formal }, second] } }],
  }) }, /original parameter selector/u);
  const firstComponent = raw.types.types[first.formal].component;
  const wrongArm = 1 - paths[0][1].index;
  assertRejected({ ...raw.types, components: raw.types.components.map(component => component.id !== firstComponent ? component
    : { ...component, path: { ...component.path, step: { kind: "union-member", index: wrongArm } } }) }, /actual original omission arm/u);
  assertRejected({ ...raw.types, signatures: raw.types.signatures.map(row => row !== signature ? row : {
    ...row, parameters: [{ ...row.parameters[0], type: row.parameters[1].type }, row.parameters[1]],
  }) }, /actual original omission formal/u);

  const { createTypeConversion, convertRawType, signatureOf } = await import("../../packages/host/dist/front/type-conversion.js");
  const { lowerCall } = await import("../../packages/host/dist/front/lower-calls.js");
  const node = fixture.hir.indexSyntaxTree(raw.tree).find(node => node.id === call.invocation.node);
  const ready = createTypeConversion(fixture.lowerDepsFor(definitions, interner, source), raw);
  for (const id of [signature.id, candidate.application.signature]) assert.equal(signatureOf(ready, id).kind, "complete");
  for (const id of [candidate.application.signatureArguments[0].argument.value, first.source, second.source])
    assert.equal(convertRawType(ready, id).kind, "complete");
  const parents = contributions.map(contribution => raw.types.components[raw.types.types[contribution.formal].component].path.prefix);
  assert.equal(parents.every(parent => parent !== null), true);
  for (const [extraWork, maximumCreatedRecords, dimension, expected] of [
    [0, 10, "work", []],
    [1, 10, "work", [0]],
    [100, 0, "created-records", [0]],
    [100, 2, null, [0, 1]],
  ]) {
    const observed = [];
    const components = raw.types.components.slice();
    for (const [ordinal, parent] of parents.entries()) Object.defineProperty(components, parent, { get() {
      observed.push(ordinal);
      return raw.types.components[parent];
    } });
    const typeWork = fixture.types.createTypePublicationWork({ maximumWork: node.arguments.nodes.length + extraWork, maximumCreatedRecords });
    const conversion = { ...ready, typeWork, deps: { ...ready.deps, typeWork }, raw: { ...raw, types: { ...raw.types, components } } };
    const lower = () => lowerCall(conversion, node, call, { kind: "available", value: null });
    const result = lower();
    if (dimension === null) {
      assert.equal(result.kind, "complete");
    } else {
      assert.equal(result.kind, "resource-limit");
      assert.equal(result.dimension, dimension);
      assert.equal(result === fixture.types.admitTypePublicationStep(typeWork, 0), true);
      assert.equal(result === lower(), true);
    }
    assert.deepEqual(observed, expected, `work+${extraWork}; records ${maximumCreatedRecords}`);
  }
});

test("a supplied defaulted argument names its authored formal rather than the checker's synthetic absence shell", async () => {
  const fixture = await loadFrontFixture();
  const source = "function choose<T>(first:T, other:T=first):T { return other; } "
    + "export function run(flag:boolean):boolean { return choose(flag, flag); }";
  const { raw, checked } = fixture.checkedModuleOf(source);
  const [selected] = raw.calls;
  const signature = raw.types.signatures[selected.declarationOrder.value[0]];
  const [candidate] = raw.types.candidates[selected.candidates].candidates;
  const contributions = candidate.inferenceContributions.value;
  assert.deepEqual(contributions.map(row => [row.origin.kind, row.origin.parameterIndex]),
    [["argument", 0], ["argument", 1], ["contextual-result", undefined]]);
  const formal = raw.types.types[contributions[1].formal];
  const binder = raw.types.types[signature.parameters[1].type];
  assert.deepEqual(formal.form, binder.form);
  assert.equal(formal.form.value.kind, "parameter");
  assert.deepEqual(formal.form.value.parameter, contributions[1].declaration);
  assert.deepEqual(raw.types.components[formal.component].path.step,
    { kind: "parameter", signature: signature.id, index: 1 });
  const group = checked.bodies.find(body => body.candidateLists.length !== 0);
  assert.deepEqual(group.candidateLists[0].candidates[0].contributions[1].component.path.map(row => [row.kind, row.index]),
    [["parameter", 1]]);
  const authoredUnion = source.replace("other:T=first):T { return other;", "other:T|undefined=first):T { return first;");
  const { program, deps, module } = fixture.openedModule(authoredUnion);
  assert.throws(() => captureSingleModule(fixture.front, deps, program, module),
    /projected, tail or receiver inference contribution capture is not implemented/u);
});

test("checked calls retain their selected generic signatures and the real original inference components", async () => {
  assert.ok(process.env.TSONIC_TEST_ADMISSION);
  const fixture = await loadFrontFixture();
  const providerRoot = "/project/node_modules/typed-endpoints";
  const source = `import { pass as infer, field as select } from "typed-endpoints";
export type Flag = boolean;
export function fromArgument(flag: boolean): boolean { return infer(flag); }
export function fromType(): boolean { return select<Flag>(); }
`;
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
    extraFiles: { [providerRoot + "/package.json"]: '{"name":"typed-endpoints","version":"1.0.0","types":"index.d.ts"}' },
    otherPackages: [{ root: providerRoot, name: "typed-endpoints", modules: {
      "index.d.ts": ["declaration", "export declare function pass<T>(value:T):T; export declare function field<T>():T;", true],
    } }],
  });
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const provider = fixture.moduleOf(fixture.packageOf(providerRoot), "index.d.ts");
  const entries = [module, provider].map(id => snapshot.source.input.packages.modules.find(entry => entry.id === id));
  const { captured, deps, interner } = fixture.captureModulesOf(snapshot, entries);
  const [consumer, endpoints] = captured;
  assert.deepEqual(consumer.raw.checkerDiagnostics, []);
  assert.deepEqual(endpoints.raw.checkerDiagnostics, []);
  const checked = lowerSingleCheckedModule(fixture.front, deps, consumer.raw);
  assert.equal(checked.kind, "ok");
  const { hir, types } = fixture;
  const calls = hir.indexSyntaxTree(checked.value.tree).filter(node => node.kind === "CallExpression");
  assert.equal(calls.length, 2);
  for (const [index, call] of calls.entries()) {
    const authored = index === 1;
    const providerDeclaration = endpoints.raw.tree.statements.nodes[index];
    const binder = providerDeclaration.typeParameters.nodes[0];
    const declaration = deps.definitionOf({ module: provider, node: providerDeclaration.id });
    const parameter = deps.definitionOf({ module: provider, node: binder.id });
    const applied = call.tsonic.application.value;
    const selected = types.readSignature(interner, applied.resolvedSignature.value);
    const calleeType = types.readType(interner, call.expression.tsonic.value.views.read.value);
    assert.equal(calleeType.kind, "callable");
    assert.notEqual(calleeType.calls[0], selected.id);
    const original = types.readSignature(interner, calleeType.calls[0]);
    assert.equal(original.declaration, declaration);
    assert.equal(selected.declaration, declaration);
    assert.deepEqual(original.typeParameters, [{ declaration: parameter, constraint: null, default: null }]);
    assert.deepEqual(selected.typeParameters, []);
    assert.deepEqual(types.readType(interner, original.result), { kind: "param", parameter });
    assert.deepEqual(types.readType(interner, selected.result), { kind: "primitive", primitive: "bool" });
    const body = checked.value.bodies.find(entry => entry.candidateLists.some(list =>
      list.candidates.some(candidate => candidate.declaration === declaration)));
    const candidate = body.candidateLists[0].candidates[0];
    assert.equal(candidate.appliedSignature.value, selected.id);
    assert.deepEqual(candidate.bindings.value, { classBindings: [], methodBindings: [
      { kind: "bound", parameter, type: selected.result },
    ], capturedBindings: [], selfBindings: [] });
    assert.deepEqual(applied.typeArguments, authored ? [selected.result] : []);
    if (authored) {
      assert.deepEqual(candidate.contributions, []);
      const type = call.typeArguments.nodes[0];
      assert.equal(type.kind, "TypeReference");
      assert.equal(type.typeName.text, "Flag");
      const rawCall = consumer.raw.calls.find(selection => selection.invocation.node === call.id);
      const [rawCandidate] = consumer.raw.types.candidates[rawCall.candidates].candidates;
      assert.equal(type.id, rawCandidate.application.signatureArguments[0].explicitTypeNode.node);
    } else {
      const byRole = new Map(candidate.contributions.map(contribution => [contribution.role, contribution]));
      assert.deepEqual([...byRole.keys()].sort(), ["argument", "context"]);
      for (const [role, contribution] of byRole) {
        const root = role === "argument" ? call.arguments.nodes[0].id : call.id;
        assert.deepEqual(contribution.source, { kind: "body", value: { body: body.body, node: root } });
        assert.deepEqual(contribution.component, { root: { kind: "item", value: { owner: declaration, node: providerDeclaration.id } },
          path: [role === "argument" ? { kind: "parameter", signature: original.id, index: 0 } : { kind: "result", signature: original.id }] });
        assert.equal(contribution.parameter, parameter);
        assert.equal(contribution.type.value, selected.result);
      }
    }
  }
  const decoded = hir.parseHir(hir.printHir(checked.value));
  assert.equal(decoded.kind, "parsed");
  assert.deepEqual(decoded.value, checked.value);
  const table = types.viewTypes(interner);
  const authoredHeaders = new Map(captured.flatMap(entry => entry.definitions.rows.map(row => [row.definition, row.node])));
  assert.deepEqual(types.verifyTypes({ table, bindings: [], evidence: [], nominalOf: () => null,
    nodeExists: reference => reference.kind === "item" && authoredHeaders.get(reference.value.owner) === reference.value.node,
    localExists: () => false,
  }), []);
  const decodedTypes = types.parseTypes(types.printTypes(table));
  assert.equal(decodedTypes.kind, "parsed");
  assert.deepEqual(decodedTypes.value, table);

  const [inferred, explicit] = consumer.raw.calls;
  const candidateOf = call => consumer.raw.types.candidates[call.candidates].candidates[0];
  const [argument, context] = candidateOf(inferred).inferenceContributions.value;
  const explicitBinder = candidateOf(explicit).application.signatureArguments[0].parameter;
  const assertRejected = (transform, reason) => {
    const raw = { ...consumer.raw, types: { ...consumer.raw.types,
      candidates: consumer.raw.types.candidates.map(list => list.id !== inferred.candidates ? list : {
        ...list, candidates: [transform(list.candidates[0])],
      }),
    } };
    assert.throws(() => lowerSingleCheckedModule(fixture.front, { ...deps, types: types.createTypeInterner() }, raw), reason);
  };
  assertRejected(candidate => ({ ...candidate, application: { ...candidate.application,
    signature: inferred.declarationOrder.value[0],
  } }), /actual declared and applied signature association/);
  assertRejected(candidate => ({ ...candidate, application: { ...candidate.application,
    signatureArguments: [{ ...candidate.application.signatureArguments[0], parameter: explicitBinder }],
  } }), /actual original parameter/);
  assertRejected(candidate => ({ ...candidate, application: { ...candidate.application,
    signatureArguments: [{ ...candidate.application.signatureArguments[0], defaultTypeNode: explicitBinder }],
  } }), /actual non-defaulted argument/);
  assertRejected(candidate => ({ ...candidate,
    inferenceContributions: { kind: "available", value: [{ ...argument, source: context.source }, context] },
  }), /genuine source and original formal components/);
  assertRejected(candidate => ({ ...candidate,
    inferenceContributions: { kind: "available", value: [{ ...argument, formal: context.formal }, context] },
  }), /actual argument and original parameter selector/);
  assert.throws(() => lowerSingleCheckedModule(fixture.front, { ...deps, types: types.createTypeInterner(),
    sourceOccurrenceOf: reference => reference.module === argument.origin.subject.module
      && reference.node === argument.origin.subject.node ? null : deps.sourceOccurrenceOf(reference),
  }, consumer.raw), /actual qualified source/);
});
