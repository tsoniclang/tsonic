import assert from "node:assert/strict";
import { test } from "node:test";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { lowerSingleCheckedModule, captureSingleModule, loadFrontFixture, rawComponentPath } from "./fixtures/front/checked-module.mjs";

test("Checked calls retain the actual authored offer order separately from the checker winner", async () => {
  const fixture = await loadFrontFixture();
  const source = "function choose(flag:boolean):boolean; function choose(flag:boolean, other:boolean):boolean;"
    + " function choose(flag:boolean, other?:boolean):boolean{return flag;}"
    + " function peer(flag:boolean):boolean; function peer(flag:boolean):boolean{return flag;}"
    + " export function first(flag:boolean):boolean{return choose(flag);}"
    + " export function second(flag:boolean):boolean{return choose(flag, false);}";
  const { checked, raw, interner, definitions, exports } = fixture.checkedModuleOf(source);
  const [first, second, , peer] = checked.tree.statements.nodes;
  const headers = [first, second].map(node => ({ declaration: node.tsonic.definition, signature: node.tsonic.signatures[0].signature }));
  const calls = fixture.hir.indexSyntaxTree(checked.tree).filter(node => node.kind === "CallExpression");
  assert.equal(calls.length, 2);
  assert.equal(raw.calls.length, 2);
  for (const [index, rawCall] of raw.calls.entries()) {
    assert.equal(rawCall.kind, "applicable");
    assert.equal(rawCall.declarationOrdinal, index);
    assert.deepEqual(rawCall.declarationOrder.value.map(id => raw.types.signatures[id].declaration.node), [first.id, second.id]);
    assert.equal(raw.types.candidates[rawCall.candidates].candidates.length, 1);
    const { application } = calls[index].tsonic;
    assert.equal(application.kind, "available");
    assert.deepEqual(application.value.authoredOffers, { declarations: headers, selected: index });
    assert.equal(application.value.resolvedSignature.value, headers[index].signature);
  }
  const printed = fixture.hir.printHir(checked);
  const decoded = fixture.hir.parseHir(printed);
  assert.equal(decoded.kind, "parsed", decoded.kind === "invalid-text" ? decoded.message : undefined);
  assert.equal(fixture.hir.printHir(decoded.value), printed);
  assert.deepEqual(fixture.verifyChecked(decoded.value, interner, [], undefined, checked), []);
  const offerStart = printed.indexOf(", authoredOffers=HirAuthoredOffers(");
  const offerEnd = printed.indexOf(", selected=0)", offerStart);
  assert.equal(offerStart >= 0 && offerEnd > offerStart, true);
  assert.equal(fixture.hir.parseHir(printed.slice(0, offerStart) + printed.slice(offerEnd + ", selected=0)".length)).kind, "invalid-text");

  const selected = raw.calls[1];
  const [earlier, later] = selected.declarationOrder.value;
  const unrelated = raw.callableAssociations.find(row => row.declaration.node === peer.id).advertised[0];
  for (const [order, ordinal] of [[[later, earlier], 0], [[unrelated, later], 1], [[later, later], 1], [[earlier, later], 0]]) {
    const deps = fixture.lowerDepsFor(definitions, fixture.types.createTypeInterner(), source);
    const changed = { ...raw, calls: [raw.calls[0], { ...selected, declarationOrder: { kind: "available", value: order },
      declarationOrdinal: ordinal }] };
    assert.throws(() => lowerSingleCheckedModule(fixture.front, { ...deps, exportsOf: () => exports }, changed),
      /applicable call.*actual ordered declaration offers/u);
  }

  const decodedCalls = fixture.hir.indexSyntaxTree(decoded.value.tree).filter(node => node.kind === "CallExpression");
  const receipt = decodedCalls[1].tsonic.application.value;
  const initial = receipt.authoredOffers;
  const crossed = { declaration: peer.tsonic.definition, signature: peer.tsonic.signatures[0].signature };
  for (const changed of [
    { declarations: [headers[1], headers[0]], selected: 0 },
    { declarations: [crossed, headers[1]], selected: 1 },
    { declarations: [headers[1], headers[1]], selected: 1 },
    { declarations: headers, selected: 0 },
    null,
  ]) {
    receipt.authoredOffers = changed;
    assert.equal(fixture.verifyChecked(decoded.value, interner, [], undefined, checked)
      .some(finding => finding.rule === "candidate-original-order"), true);
  }
  receipt.authoredOffers = initial;
  const capturedApplication = decodedCalls[1].tsonic.application;
  decodedCalls[1].tsonic.application = { kind: "unavailable", reason: "not-provided", causes: [] };
  assert.equal(fixture.verifyChecked(decoded.value, interner, [], undefined, checked)
    .some(finding => finding.rule === "candidate-original-order"), true);
  decodedCalls[1].tsonic.application = capturedApplication;

  const publication = fixture.types.exportTypes(interner, { maximumWork: 100000, maximumCreatedRecords: 100000 });
  assert.equal(publication.kind, "complete");
  const account = fixture.types.createTypePublicationWork({ maximumWork: 100000, maximumCreatedRecords: 100000 });
  const admit = (work, records) => fixture.types.admitTypePublicationStep(account, work, records);
  const read = () => admit(1, 0);
  const forest = fixture.hir.walkSyntaxForest([{ path: "source", read: () => checked.tree }], {
    root: read, node: read, edge: read, initializer: () => admit(1, 1), structure: () => admit(1, 1), list: read,
  });
  assert.equal(forest.kind, "complete");
  const hold = value => ({ kind: "copied", value });
  const copied = fixture.hir.copyCheckedModule(checked, forest.value, {
    admit, syntaxNode: () => admit(1, 1),
    type: type => hold(publication.value.types[type]),
    signature: signature => hold(publication.value.signatures[signature]),
    bindings: hold, parameter: hold, component: hold, core: hold,
  });
  assert.equal(copied.kind, "copied");
  const mapped = headers.map(row => ({ declaration: row.declaration, signature: publication.value.signatures[row.signature] }));
  assert.equal(mapped.some((row, index) => row.signature !== headers[index].signature), true);
  const copiedCalls = fixture.hir.indexSyntaxTree(copied.value.module.tree).filter(node => node.kind === "CallExpression");
  for (const [index, call] of copiedCalls.entries()) {
    assert.deepEqual(call.tsonic.application.value.authoredOffers, { declarations: mapped, selected: index });
    assert.equal(call.tsonic.application.value.authoredOffers === calls[index].tsonic.application.value.authoredOffers, false);
    assert.equal(call.tsonic.application.value.resolvedSignature.value, mapped[index].signature);
  }
  const admitted = fixture.types.admitTypeTable(publication.value.table, {
    work: count => admit(count, 0), retain: count => admit(0, count),
  });
  assert.equal(admitted.kind, "complete");
  const projected = fixture.hir.parseHir(fixture.hir.printHir(copied.value.module));
  assert.equal(projected.kind, "parsed", projected.kind === "invalid-text" ? projected.message : undefined);
  assert.deepEqual(fixture.verifyChecked(projected.value, admitted.types, [], undefined, copied.value.module), []);
  const projectedCalls = fixture.hir.indexSyntaxTree(projected.value.tree).filter(node => node.kind === "CallExpression");
  projectedCalls[1].tsonic.application.value.authoredOffers = initial;
  assert.equal(fixture.verifyChecked(projected.value, admitted.types, [], undefined, copied.value.module)
    .some(finding => finding.rule === "candidate-original-order"), true);

  const { createTypeConversion, signatureOf } = await import("../../packages/host/dist/front/type-conversion.js");
  const { lowerCall } = await import("../../packages/host/dist/front/lower-calls.js");
  const { usedPublicationWork, usedPublicationRecords } = await import("../../packages/host/dist/ir-types/work.js");
  const syntax = fixture.hir.indexSyntaxTree(raw.tree).find(node => node.id === selected.invocation.node);
  const ready = createTypeConversion(fixture.lowerDepsFor(definitions, interner, source), raw);
  const checkedCall = fixture.hir.indexSyntaxTree(checked.tree).find(node => node.id === syntax.id);
  const sourceView = { callee: checkedCall.expression, readOperand: () => assert.fail("this ordinary call needs no independent operand read"),
    scopeOf: () => assert.fail("this ordinary call has no lexical scope demand"), localOf: () => assert.fail("this is not a local callee") };
  for (const signature of [earlier, later]) assert.equal(signatureOf(ready, signature).kind, "complete");
  const offers = { advertised: new Map([[second.id, checked.callableFamilies[0]]]),
    associations: new Map(raw.callableAssociations.map(row => [row.declaration.node, row])) };
  const attempt = (maximumWork, maximumCreatedRecords) => {
    const typeWork = fixture.types.createTypePublicationWork({ maximumWork, maximumCreatedRecords });
    const reads = [];
    const signatures = raw.types.signatures.slice();
    for (const signature of [earlier, later]) Object.defineProperty(signatures, signature, { get() {
      reads.push(["signature " + signature, usedPublicationWork(typeWork), usedPublicationRecords(typeWork)]);
      return raw.types.signatures[signature];
    } });
    const order = new Array(2);
    for (const [ordinal, signature] of [earlier, later].entries()) Object.defineProperty(order, ordinal, { get() {
      reads.push([ordinal, usedPublicationWork(typeWork), usedPublicationRecords(typeWork)]);
      return signature;
    } });
    const occurrence = { ...raw, types: { ...raw.types, signatures } };
    const lower = () => lowerCall({ ...ready, raw: occurrence, typeWork, deps: { ...ready.deps, typeWork } }, syntax,
      { ...selected, declarationOrder: { kind: "available", value: order } }, { kind: "available", value: null }, offers,
      checkedCall.tsonic.views.read, sourceView);
    return { lower, typeWork, reads, result: lower() };
  };
  const complete = attempt(1000, 1000);
  assert.equal(complete.result.kind, "complete");
  assert.deepEqual(complete.reads.map(row => row[0]), ["signature " + later, 0, "signature " + earlier, 1]);
  for (const dimension of ["work", "created-records"]) {
    const index = dimension === "work" ? 1 : 2;
    const exact = dimension === "work" ? usedPublicationWork(complete.typeWork) : usedPublicationRecords(complete.typeWork);
    assert.equal(attempt(dimension === "work" ? exact : 1000, dimension === "work" ? 1000 : exact).result.kind, "complete");
    for (let cap = 0; cap < exact; cap += 1) {
      const trial = attempt(dimension === "work" ? cap : 1000, dimension === "work" ? 1000 : cap);
      assert.equal(trial.result.kind, "resource-limit");
      assert.equal(trial.result.dimension, dimension);
      assert.equal(trial.result === fixture.types.admitTypePublicationStep(trial.typeWork, 0), true);
      assert.equal(trial.result === trial.lower(), true);
      assert.deepEqual(trial.reads.map(row => row[0]), complete.reads.filter(row => row[index] <= cap).map(row => row[0]));
    }
  }
});

test("an imported alias keeps the actual qualified advertised declarations in their original order", async () => {
  const fixture = await loadFrontFixture();
  const { modules: [caller, library], interner, captured } = fixture.checkedModulesOf({
    "main.ts": "import {choose as pick} from './library.js'; "
      + "export function use(flag:boolean):boolean{pick(flag, false);return pick(flag, false);}",
    "library.ts": "export function choose(flag:boolean):boolean; export function choose(flag:boolean, other:boolean):boolean;"
      + " export function choose(flag:boolean, other?:boolean):boolean{return flag;}",
  });
  const [first, second] = library.tree.statements.nodes;
  const declared = [first, second].map(node => ({
    declaration: node.tsonic.definition, signature: node.tsonic.signatures[0].signature,
  }));
  assert.equal(captured[0].raw.calls.length, 2);
  for (const rawCall of captured[0].raw.calls) {
    assert.equal(rawCall.kind, "applicable");
    assert.equal(rawCall.declarationOrdinal, 1);
  }
  const calls = fixture.hir.indexSyntaxTree(caller.tree).filter(node => node.kind === "CallExpression");
  for (const call of calls)
    assert.deepEqual(call.tsonic.application.value.authoredOffers, { declarations: declared, selected: 1 });
  const decoded = fixture.hir.parseHir(fixture.hir.printHir(caller));
  assert.equal(decoded.kind, "parsed", decoded.kind === "invalid-text" ? decoded.message : undefined);
  assert.deepEqual(fixture.verifyChecked(decoded.value, interner, [library], undefined, caller), []);
  const [left, right] = fixture.hir.indexSyntaxTree(decoded.value.tree)
    .filter(node => node.kind === "CallExpression").map(node => node.tsonic.application.value);
  assert.equal(left.resolvedSignature.value, right.resolvedSignature.value);
  assert.notEqual(left.candidates.value, right.candidates.value);
  left.candidates = right.candidates;
  assert.equal(fixture.verifyChecked(decoded.value, interner, [library], undefined, caller)
    .some(finding => finding.rule === "candidate-original-order"), true);
});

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
  const checkedCall = fixture.hir.indexSyntaxTree(checked.tree).find(candidate => candidate.id === node.id);
  const sourceView = { callee: checkedCall.expression, readOperand: () => assert.fail("this ordinary call needs no independent operand read"),
    scopeOf: () => assert.fail("this ordinary call has no lexical scope demand"), localOf: () => assert.fail("this is not a local callee") };
  const ready = createTypeConversion(fixture.lowerDepsFor(definitions, interner, source), raw);
  for (const id of [signature.id, candidate.application.signature]) assert.equal(signatureOf(ready, id).kind, "complete");
  for (const id of [candidate.application.signatureArguments[0].argument.value, first.source, second.source])
    assert.equal(convertRawType(ready, id).kind, "complete");
  const parents = contributions.map(contribution => raw.types.components[raw.types.types[contribution.formal].component].path.prefix);
  assert.equal(parents.every(parent => parent !== null), true);
  const offers = { advertised: new Map(), associations: new Map() };
  for (const [extraWork, maximumCreatedRecords, dimension, expected] of [
    [0, 10, "work", []],
    [1, 10, "work", [0]],
    [100, 0, "created-records", [0]],
    [100, 2, "created-records", [0, 1]],
    [100, 5, null, [0, 1]],
  ]) {
    const observed = [];
    const components = raw.types.components.slice();
    for (const [ordinal, parent] of parents.entries()) Object.defineProperty(components, parent, { get() {
      observed.push(ordinal);
      return raw.types.components[parent];
    } });
    const typeWork = fixture.types.createTypePublicationWork({ maximumWork: node.arguments.nodes.length + extraWork, maximumCreatedRecords });
    const conversion = { ...ready, typeWork, deps: { ...ready.deps, typeWork }, raw: { ...raw, types: { ...raw.types, components } } };
    const lower = () => lowerCall(conversion, node, call, { kind: "available", value: null }, offers,
      checkedCall.tsonic.views.read, sourceView);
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

test("a checked method application retains its own receiver, original offer, and class and method bindings", async () => {
  const fixture = await loadFrontFixture();
  const source = `
    class Cell<Value, Other> {
      read<Result>(value: Result): Result { return value; }
    }
    export function run(first:Cell<string, boolean>, second:Cell<string, boolean>, value:boolean):boolean {
      first.read<boolean>(value);
      return second.read<boolean>(value);
    }
  `;
  const { raw, checked, definitions, interner, exports } = fixture.checkedModuleOf(source);
  const [owner, caller] = checked.tree.statements.nodes;
  const [method] = owner.members.nodes;
  const classParameters = owner.typeParameters.nodes.map(node => node.tsonic.parameter.declaration);
  const [methodParameter] = method.typeParameters.nodes.map(node => node.tsonic.parameter.declaration);
  const checkedBody = checked.bodies.find(row => row.body === caller.tsonic.body);
  const calls = caller.body.statements.nodes.map(statement => statement.expression);
  for (const call of calls) {
    const { application } = call.tsonic;
    const actual = application.value;
    const receiver = call.expression.expression;
    assert.equal(actual.receiver, receiver.id);
    const [offer] = actual.authoredOffers.declarations;
    assert.deepEqual(offer, { declaration: method.tsonic.definition, signature: method.tsonic.signatures[0].signature });
    const [selected] = checkedBody.candidateLists[actual.candidates.value].candidates;
    assert.notEqual(selected.appliedSignature.value, offer.signature);
    assert.deepEqual(selected.appliedSignature, actual.resolvedSignature);
    const type = receiver.tsonic.value.views.read.value;
    const receiverType = fixture.types.readType(interner, type);
    assert.deepEqual(selected.bindings, { kind: "available", value: {
      classBindings: classParameters.map((parameter, index) => ({ kind: "bound", parameter, type: receiverType.arguments[index] })),
      methodBindings: [{ kind: "bound", parameter: methodParameter, type: actual.typeArguments[0] }],
      capturedBindings: [], selfBindings: [{ kind: "bound", owner: owner.tsonic.definition, type }],
    } });
  }
  const printed = fixture.hir.printHir(checked);
  const reread = fixture.hir.parseHir(printed);
  assert.equal(reread.kind, "parsed");
  const scopes = fixture.hir.deriveDeclarationScopes(checked, fixture.hir.indexSyntaxTree(checked.tree));
  const verify = () => fixture.verifyChecked(reread.value, interner, [], scopes.bindingScopeOf, checked);
  assert.deepEqual(verify(), []);
  const alternate = reread.value.tree.statements.nodes[1].body.statements.nodes[0].expression;
  const sourceReceiver = alternate.tsonic.application.value.receiver;
  alternate.tsonic.application.value.receiver = calls[1].tsonic.application.value.receiver;
  assert.deepEqual(verify().map(row => [row.rule, row.detail[0].value]),
    [["node-reference", "a call must retain its actual checked receiver occurrence"]]);
  alternate.tsonic.application.value.receiver = null;
  assert.deepEqual(verify().map(row => [row.rule, row.detail[0].value]),
    [["node-reference", "a call must retain its actual checked receiver occurrence"]]);
  alternate.tsonic.application.value.receiver = sourceReceiver;
  const rereadBody = reread.value.bodies.find(row => row.body === checkedBody.body);
  const rereadCandidate = rereadBody.candidateLists[alternate.tsonic.application.value.candidates.value].candidates[0];
  const firstClassArgument = rereadCandidate.bindings.value.classBindings[0];
  firstClassArgument.type = rereadCandidate.bindings.value.classBindings[1].type;
  assert.deepEqual(verify().map(row => [row.rule, row.detail[0].value]),
    [["candidate-endpoints", "a receiver call must retain the bindings of its actual checked selection"]]);

  const [first, second] = raw.calls.map(call => raw.types.candidates[call.candidates].candidates[0]);
  const unreadBindings = new Proxy(first.application.receiverBindings.arguments, {
    get(target, key, receiver) {
      assert.notEqual(key, "0", "a crossed receiver cannot open binding rows");
      return Reflect.get(target, key, receiver);
    },
  });
  const changed = { ...raw, types: { ...raw.types, candidates: raw.types.candidates.map(list =>
    list.candidates[0] !== first ? list : { ...list, candidates: [{ ...first,
      application: { ...first.application, receiver: second.application.receiver,
        receiverBindings: { ...first.application.receiverBindings, arguments: unreadBindings } },
    }] }) } };
  const deps = fixture.lowerDepsFor(definitions, fixture.types.createTypeInterner(), source);
  assert.throws(() => lowerSingleCheckedModule(fixture.front, { ...deps, exportsOf: () => exports }, changed),
    /actual authored callee operand/u);
});

test("selected interface calls retain their original lexical fragments independently of the receiver", async () => {
  const fixture = await loadFrontFixture();
  const source = `
    interface Box<Item> { other: Item; }
    interface Box<Item> { take(): Item; }
    interface Inherited<Value> extends Box<Value> {}
    interface Callable<Value> { (value: Value): Value; }
    export function use(direct: Box<boolean>, inherited: Inherited<boolean>, callable: Callable<boolean>): boolean {
      direct.take();
      inherited.take();
      return callable(true);
    }
  `;
  const { raw, checked, interner, definitions, exports } = fixture.checkedModuleOf(source);
  const [peer, box, , callable, entry] = checked.tree.statements.nodes;
  const calls = fixture.hir.indexSyntaxTree(checked.tree).filter(node => node.kind === "CallExpression");
  const body = checked.bodies.find(row => row.body === entry.tsonic.body);
  const rawCandidate = rawCall => raw.types.candidates[rawCall.candidates].candidates[0];
  const [first, inherited, directCall] = raw.calls.map(rawCandidate);
  assert.deepEqual(first.application.receiverBindings.fragment, { module: checked.module, node: box.id });
  assert.deepEqual(inherited.application.receiverBindings.fragment, first.application.receiverBindings.fragment);
  assert.equal(inherited.application.receiverBindings.group === first.application.receiverBindings.group, true);
  assert.equal(directCall.application.receiver, null);
  for (const [position, declaration] of [box, box, callable].entries()) {
    const node = calls[position];
    const application = node.tsonic.application.value;
    const selected = body.candidateLists[application.candidates.value].candidates[0];
    const operand = position === 2 ? node.expression : node.expression.expression;
    const original = declaration.members.nodes[0].tsonic.definition;
    assert.equal(selected.declaration, original);
    assert.deepEqual(selected.bindings, { kind: "available", value: {
      classBindings: [{ kind: "bound", parameter: declaration.typeParameters.nodes[0].tsonic.parameter.declaration,
        type: node.tsonic.views.read.value }],
      methodBindings: [], capturedBindings: [],
      selfBindings: [{ kind: "bound", owner: declaration.tsonic.definition, type: operand.tsonic.value.views.read.value }],
    } });
  }
  const printed = fixture.hir.printHir(checked);
  const decoded = fixture.hir.parseHir(printed);
  assert.equal(decoded.kind, "parsed", decoded.kind === "invalid-text" ? decoded.message : undefined);
  const scopes = fixture.hir.deriveDeclarationScopes(checked, fixture.hir.indexSyntaxTree(checked.tree));
  assert.deepEqual(fixture.verifyChecked(decoded.value, interner, [], scopes.bindingScopeOf, checked), []);
  const qualified = first.application.receiverBindings;
  const attempt = qualifier => {
    const crossed = { ...raw, types: { ...raw.types, candidates: raw.types.candidates.map(list => list.candidates[0] !== first
      ? list : { ...list, candidates: [{ ...first, application: { ...first.application, receiverBindings: qualifier } }] }) } };
    return lowerSingleCheckedModule(fixture.front, { ...fixture.lowerDepsFor(definitions, fixture.types.createTypeInterner(), source),
      exportsOf: () => exports }, crossed);
  };
  assert.throws(() => attempt({ ...qualified, fragment: { module: checked.module, node: peer.id },
    get arguments() { assert.fail("the crossed fragment opens no binding rows"); },
  }), /actual signature, fragment and interface group/u);
  assert.throws(() => attempt({ ...qualified, arguments: inherited.application.receiverBindings.arguments }),
    /actual invocation and selected slot/u);

  const { createTypeConversion, convertRawType } = await import("../../packages/host/dist/front/type-conversion.js");
  const { projectReceiverBindings } = await import("../../packages/host/dist/front/lower-call-receiver.js");
  const { usedPublicationWork, usedPublicationRecords } = await import("../../packages/host/dist/ir-types/work.js");
  const conversion = createTypeConversion(fixture.lowerDepsFor(definitions, interner, source), raw);
  const [actualArgument] = qualified.arguments;
  assert.equal(convertRawType(conversion, actualArgument.argument.value).kind, "complete");
  const selected = calls[0];
  const callee = selected.expression;
  const read = callee.expression.tsonic.value.views.read;
  const project = (maximumWork, maximumCreatedRecords) => {
    const typeWork = fixture.types.createTypePublicationWork({ maximumWork, maximumCreatedRecords });
    const reached = [];
    const record = name => reached.push([name, usedPublicationWork(typeWork), usedPublicationRecords(typeWork)]);
    const arguments_ = [{ get parameter() { record("parameter"); return actualArgument.parameter; },
      declaration: actualArgument.declaration, argument: actualArgument.argument, scope: actualArgument.scope,
      explicitTypeNode: null, defaultTypeNode: null }];
    const application = { ...first.application, receiverBindings: { ...qualified, arguments: arguments_,
      get self() { record("Self"); return qualified.self; },
    } };
    const bound = { ...conversion, typeWork, deps: { ...conversion.deps, typeWork } };
    const lower = () => projectReceiverBindings(bound, application, raw.types.signatures[first.offer].declaration, first.offer, [],
      { callee, readOperand: () => { record("operand"); return { kind: "complete", value: read }; },
        scopeOf: () => assert.fail("the interface call is not a lexical callee"), localOf: () => assert.fail("this is not a local callee") });
    const value = lower();
    if (value.kind === "resource-limit") {
      const before = reached.length;
      assert.equal(lower() === value, true);
      assert.equal(reached.length, before);
    }
    return { value, reached, work: usedPublicationWork(typeWork), records: usedPublicationRecords(typeWork) };
  };
  const complete = project(10000, 10000);
  assert.equal(complete.value.kind, "complete");
  assert.deepEqual(complete.reached.map(([name]) => name), ["Self", "parameter", "operand"]);
  for (const [dimension, limit] of [[1, complete.work], [2, complete.records]]) {
    for (let cap = 0; cap < limit; cap += 1) {
      const cut = dimension === 1 ? project(cap, 10000) : project(10000, cap);
      assert.equal(cut.value.kind, "resource-limit", `dimension ${dimension} cap ${cap}`);
      assert.deepEqual(cut.reached, complete.reached.filter(row => row[dimension] <= cap));
    }
  }
});

test("a local callable type retains its actual captured lexical scope without activating a declaration", async () => {
  const fixture = await loadFrontFixture();
  const source = `export function invoke<Input, Output, Unused>(
    callback: (value: Input) => Output, peer: (value: Input) => Output, value: Input
  ): Output { return callback(value); }`;
  const { raw, checked, interner, definitions, exports } = fixture.checkedModuleOf(source);
  const [owner] = raw.tree.statements.nodes;
  const [formal, peer] = owner.parameters.nodes;
  const [call] = raw.calls;
  assert.deepEqual(call.lexicalCallee, {
    declaration: { module: raw.module, node: formal.type.id }, formal: { module: raw.module, node: formal.id },
  });
  const candidate = raw.types.candidates[call.candidates].candidates[0];
  assert.equal(candidate.offer, candidate.application.signature);
  const [checkedOwner] = checked.tree.statements.nodes;
  const body = checked.bodies.find(row => row.body === checkedOwner.tsonic.body);
  const occurrence = body.root.statements.nodes[0].expression;
  assert.equal(occurrence.tsonic.application.value.receiver, null);
  assert.equal(occurrence.expression.tsonic.resolution.kind, "local");
  const binding = body.candidateLists[occurrence.tsonic.application.value.candidates.value].candidates[0];
  const [checkedFormal, checkedPeer] = checkedOwner.parameters.nodes;
  assert.equal(binding.declaration, checkedFormal.type.tsonic.definition);
  assert.deepEqual(checkedFormal.type.tsonic.signatures, [{ declaration: binding.declaration, role: "api-signature",
    signature: occurrence.tsonic.application.value.resolvedSignature.value, body: null }]);
  assert.notEqual(checkedPeer.type.tsonic.signatures[0].signature, checkedFormal.type.tsonic.signatures[0].signature);
  assert.deepEqual(binding.bindings, { kind: "available", value: {
    classBindings: [], methodBindings: [], selfBindings: [],
    capturedBindings: checkedOwner.typeParameters.nodes.map(node => ({ kind: "rigid", parameter: node.tsonic.parameter.declaration })),
  } });
  const decoded = fixture.hir.parseHir(fixture.hir.printHir(checked));
  assert.equal(decoded.kind, "parsed", decoded.kind === "invalid-text" ? decoded.message : undefined);
  const scopes = fixture.hir.deriveDeclarationScopes(checked, fixture.hir.indexSyntaxTree(checked.tree));
  assert.deepEqual(fixture.verifyChecked(decoded.value, interner, [], scopes.bindingScopeOf, checked), []);
  const decodedFormal = decoded.value.tree.statements.nodes[0].parameters.nodes[0].type;
  decodedFormal.tsonic.signatures = checkedPeer.type.tsonic.signatures;
  assert.equal(fixture.verifyChecked(decoded.value, interner, [], scopes.bindingScopeOf, checked).some(finding =>
    finding.rule === "candidate-endpoints" && finding.detail[0]?.value === "a callable type retains its actual checked signature without an execution body"), true);
  const lower = lexicalCallee => lowerSingleCheckedModule(fixture.front, {
    ...fixture.lowerDepsFor(definitions, fixture.types.createTypeInterner(), source), exportsOf: () => exports,
  }, { ...raw, calls: [{ ...call, lexicalCallee }] });
  assert.throws(() => lower({ declaration: call.lexicalCallee.declaration, formal: { module: raw.module, node: peer.id } }),
    /its own checked formal and callable type/u);

  const path = [raw.tree, owner, formal, formal.type];
  const definitionsByNode = new Map(definitions.rows.map(row => [row.node, row.definition]));
  const { usedPublicationWork, usedPublicationRecords } = await import("../../packages/host/dist/ir-types/work.js");
  const rawScope = (maximumWork, maximumCreatedRecords) => {
    const work = fixture.types.createTypePublicationWork({ maximumWork, maximumCreatedRecords });
    const opened = [];
    const value = fixture.hir.readSyntaxBindingScope({
      length: path.length, definitionOf: node => definitionsByNode.get(node), nodeAt: position => {
        opened.push([position, usedPublicationWork(work), usedPublicationRecords(work)]);
        return path[position];
      },
    }, (count, entries) => fixture.types.admitTypePublicationStep(work, count, entries));
    return { value, opened, work, count: usedPublicationWork(work), entries: usedPublicationRecords(work) };
  };
  const full = rawScope(10000, 10000);
  assert.equal(full.value.kind, "complete");
  assert.deepEqual(full.value.value, scopes.bindingScopeOf(binding.declaration));
  for (const [dimension, limit] of [[1, full.count], [2, full.entries]]) {
    for (let cap = 0; cap < limit; cap += 1) {
      const cut = dimension === 1 ? rawScope(cap, 10000) : rawScope(10000, cap);
      assert.equal(cut.value.kind, "resource-stop");
      assert.equal(fixture.types.admitTypePublicationStep(cut.work, 0) === cut.value.stop, true);
      assert.deepEqual(cut.opened, full.opened.filter(row => row[dimension] <= cap));
    }
  }

  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = analysisInput(fixture, "sdk-minimal", source);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const template = [...typed.value.bodies.values()].find(candidate => candidate.owner === checkedOwner.tsonic.definition);
  assert.ok(template);
  const callSite = template.root.statements.nodes[0].expression;
  const application = callSite.tsonic.application;
  assert.equal(application.kind, "deferred");
  const { invocation } = application.deferred;
  assert.equal(invocation.rule, "candidate");
  assert.deepEqual(invocation.input.context.occurrence, { body: template.body, node: callSite.id });
  const [candidateEndpoint] = invocation.input.candidates;
  assert.equal(candidateEndpoint.api.declaration, binding.declaration);
  assert.equal(candidateEndpoint.api.role, "api-signature");
  assert.equal(candidateEndpoint.api.body, null);
  assert.deepEqual(candidateEndpoint.bindings, binding.bindings.value);
  assert.equal([...typed.value.bodies.values()].some(candidate => candidate.owner === binding.declaration), false);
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
    assert.deepEqual(applied.authoredOffers, { declarations: [{ declaration, signature: original.id }], selected: 0 });
    assert.equal(original.declaration, declaration);
    assert.equal(selected.declaration, declaration);
    assert.deepEqual(original.typeParameters, [{ declaration: parameter, constraint: null, default: null }]);
    assert.deepEqual(selected.typeParameters, []);
    assert.deepEqual(types.readType(interner, original.result), { kind: "param", parameter });
    assert.deepEqual(types.readType(interner, selected.result), { kind: "primitive", primitive: "bool" });
    const body = checked.value.bodies.find(entry => entry.candidateLists.some(list =>
      list.candidates.some(candidate => candidate.declaration === declaration)));
    assert.equal(body.candidateLists[0].candidates.length, 1);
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
