import assert from "node:assert/strict";
import { test } from "node:test";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { captureSingleModule, loadFrontFixture, lowerSingleCheckedModule } from "./fixtures/front/checked-module.mjs";

test("authored class callables own their actual signatures, formals, defaults and bodies", async () => {
  const fixture = await loadFrontFixture();
  const { checked, interner, raw } = fixture.checkedModuleOf(`
    export class Box {
      constructor(initial: boolean = true) { let copied: boolean = initial; copied = false; }
      read(value: boolean): boolean { return value; }
      get state(): boolean { return true; }
      set state(next: boolean) { let written: boolean = next; written = false; }
    }
  `);
  const [box] = checked.tree.statements.nodes;
  const [constructor, method, getter, setter] = box.members.nodes;
  assert.deepEqual(box.tsonic.members, [constructor, method, getter, setter].map(row => row.tsonic.definition));
  assert.equal(new Set(box.tsonic.members).size, 4);
  for (const [member, kind] of [[constructor, "construct"], [method, "call"], [getter, "call"], [setter, "call"]]) {
    const rawOwner = raw.callableAssociations.find(row => row.declaration.node === member.id);
    assert.deepEqual(rawOwner.body, { kind: "available", value: { module: checked.module, node: member.body.id } });
    assert.equal(rawOwner.advertised.length, 1);
    const body = checked.bodies.find(row => row.body === member.tsonic.body);
    const [endpoint] = member.tsonic.signatures;
    assert.equal(body?.root === member.body, true);
    assert.equal(member.tsonic.parent, box.tsonic.definition);
    assert.equal(endpoint.role, "api-body");
    assert.equal(endpoint.body, body.body);
    assert.equal(endpoint.declaration, body.owner);
    assert.equal(fixture.types.readSignature(interner, endpoint.signature).kind, kind);
    assert.deepEqual(body.params.map(row => row.declaration), member.parameters.nodes.map(parameter =>
      checked.items.find(row => row.node === parameter.id).definition));
  }
  const formal = constructor.parameters.nodes[0];
  const initializer = checked.bodies.find(row => row.body === formal.tsonic.initializer);
  assert.equal(initializer?.root === formal.initializer, true);
  assert.equal(fixture.ids.decodeBodyId(initializer.body).value.role, "default-argument");
  assert.deepEqual(fixture.verifyChecked(checked, interner), []);
});

test("authored instance receivers retain polymorphic Self through Checked and verified Typed publication", async () => {
  const fixture = await loadFrontFixture();
  const text = `
    class Box<T> {
      field:T;
      constructor(value:T) { this.field = value; }
      read():T { return (this).field; }
    }
    class Peer<T> { field:T; constructor(value:T) { this.field = value; } }
    class Holder { flag:boolean = true; remembered:boolean = this.flag; }
    export function keep(value: Box<boolean>):boolean { return value.field; }
  `;
  const { checked, interner, raw } = fixture.checkedModuleOf(text);
  const [box, peer, holder] = checked.tree.statements.nodes;
  const boxWrite = box.members.nodes[1].body.statements.nodes[0].expression.left;
  const boxRead = box.members.nodes[2].body.statements.nodes[0].expression;
  const peerWrite = peer.members.nodes[1].body.statements.nodes[0].expression.left;
  const fieldRead = holder.members.nodes[1].initializer;
  const own = (declaration, access) => {
    const expression = access.expression;
    const receiver = expression.kind === "ParenthesizedExpression" ? expression.expression : expression;
    assert.equal(receiver.kind, "ThisKeyword");
    const view = raw.checkerViews.find(row => row.node.node === receiver.id);
    const use = raw.memberUses.find(row => row.occurrence.node === access.id);
    const expected = { kind: "available", value: { kind: "self", owner: { module: checked.module, node: declaration.id } } };
    assert.deepEqual(raw.types.types[view.read.value].form, expected);
    assert.deepEqual(use.receiver, { module: checked.module, node: expression.id });
    const selected = raw.types.types[use.receiverType];
    assert.equal(selected.component, use.receiverComponent);
    assert.deepEqual(raw.types.components[selected.component].root, use.receiver);
    assert.equal(selected.form.kind, "available");
    assert.equal(selected.form.value.kind, "declared");
    assert.equal(selected.form.value.facet, "instance");
    assert.deepEqual(selected.form.value.declaration, expected.value.owner);
    const checkedType = receiver.tsonic.value.views.read.value;
    assert.deepEqual(fixture.types.readType(interner, checkedType), { kind: "self", owner: declaration.tsonic.definition });
    return checkedType;
  };
  const boxSelf = own(box, boxWrite);
  assert.equal(own(box, boxRead), boxSelf);
  const peerSelf = own(peer, peerWrite);
  assert.notEqual(peerSelf, boxSelf);
  own(holder, fieldRead);
  for (const callable of [box.members.nodes[1], box.members.nodes[2], peer.members.nodes[1]]) {
    const endpoint = callable.tsonic.signatures[0];
    assert.equal(fixture.types.readSignature(interner, endpoint.signature).receiver, null);
    assert.equal(checked.bodies.find(row => row.body === endpoint.body).params.some(parameter => parameter.role === "this"), false);
  }
  const print = fixture.hir.printHir(checked);
  const decoded = fixture.hir.parseHir(print);
  assert.equal(decoded.kind, "parsed");
  const scopes = fixture.hir.deriveDeclarationScopes(checked, fixture.hir.indexSyntaxTree(checked.tree));
  const verify = source => fixture.verifyChecked(decoded.value, interner, [], scopes.bindingScopeOf, source);
  assert.deepEqual(verify(checked), []);
  const constructor = decoded.value.tree.statements.nodes[0].members.nodes[1];
  const crossed = constructor.body.statements.nodes[0].expression.left.expression;
  crossed.tsonic.value.views.read = { kind: "available", value: peerSelf };
  for (const independent of [checked, decoded.value])
    assert.equal(verify(independent).some(row => row.rule === "definition-reference"
      && row.detail[0].value === "a polymorphic receiver must retain its actual enclosing instance class and checked occurrence"), true);

  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = analysisInput(fixture, "sdk-minimal", text, ["keep"]);
  const program = analyzeHostProgram(input);
  assert.equal(program.kind, "ok", JSON.stringify(program.diagnostics));
  const chapter = program.value.modules.find(row => row.module === input.snapshot.entryPoint);
  assert.equal(checked.module, chapter.module);
  const templates = chapter.bodies.filter(row => row.kind === "template").map(row => row.tir);
  const constructorBody = templates.find(typed => typed.owner === box.members.nodes[1].tsonic.definition);
  const write = constructorBody.root.statements.nodes[0].expression.left;
  const methodBody = templates.find(typed => typed.owner === box.members.nodes[2].tsonic.definition);
  const read = methodBody.root.statements.nodes[0].expression;
  for (const [access, role] of [[write, "write"], [read, "read"]]) {
    const expression = access.expression;
    const receiver = expression.kind === "ParenthesizedExpression" ? expression.expression : expression;
    assert.equal(receiver.tsonic.role, "receiver");
    assert.equal(receiver.tsonic.owner, box.tsonic.definition);
    assert.deepEqual(program.value.index.types.terms[receiver.tsonic.type], { kind: "self", owner: box.tsonic.definition });
    const selected = access.tsonic.selection.decision.decision;
    assert.deepEqual(selected.location, { kind: "data", receiver: "by-reference", check: { kind: "none" } });
    assert.equal(selected.primary, box.members.nodes[0].tsonic.declaration.definition);
    assert.equal(selected[role] !== null, true);
  }
});

test("a specialized class body lowers its physical receiver without an authored formal or allocation", async () => {
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { instantiate, printModuleBodies, parseModuleBodies, tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js");
  const { verifyTir, printTir, parseTir } = await import("../../packages/host/dist/ir-tir/index.js");
  const { verifyClassReceiver } = await import("../../packages/host/dist/ir-tir/verify-class.js");
  const { lowerToMir } = await import("../../packages/host/dist/lower-mir/index.js");
  const { verifyMir } = await import("../../packages/host/dist/ir-mir/index.js");
  const { analyzeBodyRound } = await import("../../packages/host/dist/analyses/body/index.js");
  const { analyzeStorageUse } = await import("../../packages/host/dist/analyses/liveness/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box {
      flag: boolean;
      constructor(value: boolean) { this.flag = value; if (value) return; }
      read(): boolean { return this.flag; }
      mirror(value: boolean): boolean { return value; }
    }
    class Other { flag: boolean; constructor(value: boolean) { this.flag = value; } }
    export function retain(value: Box): boolean { return value.flag; }
  `, ["retain"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const reader = typed.value.verifierOf(input.snapshot.entryPoint);
  const compiled = analyzeHostProgram(input);
  assert.equal(compiled.kind, "ok", JSON.stringify(compiled.diagnostics));
  const { index, modules } = compiled.value;
  const module = modules.find(row => row.module === input.snapshot.entryPoint);
  const [box, other] = module.tree.root.statements.nodes.map(row => row.node);
  const declaration = { owner: box.tsonic.definition, node: box.id };
  const nominal = index.types.terms.findIndex(type => type.kind === "declared" && type.facet === "instance"
    && type.definition === declaration.owner);
  assert.ok(nominal >= 0);
  const syntax = printModuleBodies(index, module);
  const parsed = parseModuleBodies(index, syntax);
  assert.equal(parsed.kind, "parsed");
  assert.equal(printModuleBodies(index, parsed.value), syntax);
  for (const member of box.members.nodes.filter(node => node.kind === "Constructor" || node.kind === "MethodDeclaration")) {
    const id = member.tsonic.template.body;
    const source = module.bodies.find(row => row.kind === "template" && row.tir.body === id).tir;
    const admitted = reader.module.bodies.find(row => row.body === id && row.bindings.kind === "parametric");
    const verify = candidate => verifyTir(reader, tirReadyReadAdmission(createAccount(input.limits.dataflow)))(candidate);
    assert.deepEqual(verify(admitted), { kind: "complete", violations: [] });
    const bodyText = printTir(admitted);
    assert.equal(bodyText.startsWith("TirClassBody(classReceiver="), true);
    assert.equal(parseTir(bodyText.replace("classReceiver=", "wrong=")).kind, "invalid-text");
    const decoded = parseTir(bodyText);
    assert.equal(decoded.kind, "parsed");
    assert.deepEqual(decoded.value.classReceiver, admitted.classReceiver);
    const { classReceiver, ...withoutReceiver } = admitted;
    for (const candidate of [withoutReceiver, { ...admitted, classReceiver: { ...classReceiver,
      declaration: { owner: other.tsonic.definition, node: other.id } } }]) {
      assert.equal(verify(candidate).violations.some(row => row.rule === "occurrence-role"
        && row.detail[0].value === "a physical class receiver must retain its actual lexical class body and storage"), true);
    }
    assert.deepEqual(source.classReceiver.declaration, declaration);
    assert.deepEqual(index.types.terms[source.classReceiver.storage], { kind: "self", owner: declaration.owner });
    assert.equal(index.types.signatures[source.signature].receiver, null);
    if (member.kind === "Constructor") {
      assert.deepEqual(index.types.terms[source.completion], { kind: "intrinsic", intrinsic: "void" });
      assert.equal(index.types.signatures[source.signature].result, nominal);
    }
    const bindings = { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [
      { kind: "bound", owner: declaration.owner, type: nominal },
    ] };
    const selected = instantiate(index, module, { kind: "tir", body: id }, bindings, {
      ...input.limits.instantiation, maximumWork: 1000000, maximumCreatedRecords: 1000000,
    });
    assert.equal(selected.kind, "instantiated", selected.diagnostics?.[0]?.message ?? selected.dimension);
    assert.equal(selected.artifact.kind, "tir");
    const body = selected.artifact.body;
    assert.deepEqual(body.classReceiver, { declaration, storage: nominal });
    assert.equal(body.params.length, member.parameters.nodes.length);
    const types = selected.types;
    const completionSelector = types.terms.findIndex(type => type.kind === "primitive" && type.primitive === "int32");
    const exceptionStorage = types.terms.findIndex(type => type.kind === "intrinsic" && type.intrinsic === "unknown");
    const lowering = { defs: { completionSelector, exceptionStorage }, typeOf: index => types.terms[index],
      signatureOf: index => types.signatures[index], limits: input.limits.lowering,
      unit: { request: { query: "lowerMir", key: id }, position: { kind: "result" } } };
    const provided = member.parameters.nodes.length;
    const lowered = lowerToMir(lowering, body, [], [provided]);
    assert.equal(lowered.kind, "ok", JSON.stringify(lowered.diagnostics));
    const mir = lowered.value;
    const receivers = mir.locals.filter(local => local.role.kind === "receiver");
    assert.equal(receivers.length, 1);
    const [receiver] = receivers;
    assert.equal(receiver.storage, nominal);
    assert.equal(receiver.mode, "by-value");
    assert.equal(receiver.source, null);
    assert.equal(mir.locals.filter(local => local.role.kind === "parameter").length, provided);
    assert.equal(mir.blocks.filter(block => block.terminator.kind === "call" || block.terminator.kind === "array-initialize").length, 0);
    const context = { requiredEntries: [provided], selectedNativeFacts: input.snapshot.nativeFacts, limits: input.limits.mirVerification,
      source: body, bodyOf: instance => instance.body === body.body ? body : null, types,
      declarationOf: typed.value.declarationOf, bodyOwner: candidate => captured.value.checked.bodies.get(candidate)?.owner ?? null };
    assert.deepEqual(verifyMir(mir, context), { kind: "complete", violations: [] });
    const peer = types.terms.findIndex(type => type.kind === "declared" && type.facet === "instance" && type.definition === other.tsonic.definition);
    assert.ok(peer >= 0 && peer !== nominal);
    const verifyBoundReceiver = candidate => {
      const findings = [];
      const actual = captured.value.checked.bodies.get(body.body);
      assert.equal(verifyClassReceiver({ ...reader, types }, candidate, actual, tirReadyReadAdmission(createAccount(input.limits.dataflow)),
        rule => findings.push(rule)), null);
      return findings;
    };
    assert.deepEqual(verifyBoundReceiver(body), []);
    const crossedBindings = { ...bindings, selfBindings: [{ kind: "bound", owner: declaration.owner, type: peer }] };
    assert.deepEqual(verifyBoundReceiver({ ...body, bindings: { kind: "instantiated", bindings: crossedBindings },
      classReceiver: { declaration, storage: peer } }), ["occurrence-role"]);
    const crossed = verifyMir({ ...mir, locals: mir.locals.map(local => local !== receiver ? local : { ...local, storage: peer }) }, context);
    assert.equal(crossed.violations.some(row => row.rule === "body-receiver-exact"), true);
    const capped = lowerToMir({ ...lowering, limits: { maximumRecords: 0 } }, body, [], [provided]);
    assert.equal(capped.kind, "refused");
    assert.equal("value" in capped, false);
    if (member.kind === "MethodDeclaration" && member.name.text === "mirror") {
      const execution = { instance: { body: body.body, bindings: body.bindings }, provided };
      const account = createAccount(input.limits.dataflow);
      const liveness = analyzeStorageUse({ account }, { execution, body: mir });
      assert.equal(liveness.kind, "ok");
      const unopened = () => assert.fail("a scalar method without member access needs no other semantic read");
      const analyzed = analyzeBodyRound({ account, unit: { query: "bodyRound", key: body.body }, types,
        nativeFacts: input.snapshot.nativeFacts, typeOf: lowering.typeOf, signatureOf: lowering.signatureOf,
        limits: input.limits.analyses, mirBody: () => mir, bindingScopeOf: definition => typed.value.declarationOf(definition)?.scope ?? null,
        staticModuleBindingsOf: unopened, staticTypeOf: unopened, carrierHoldingOf: unopened, sourceObjectHolding: unopened,
        sourceResultHolding: unopened, sourceObjectFields: unopened, observationOf: unopened, enumValueOf: unopened,
        summaryOf: unopened, declaredAt: unopened,
      }, { execution, mir, tir: body, liveness: liveness.value });
      assert.equal(analyzed.kind, "complete");
      assert.equal(analyzed.value.kind, "ok");
      const summary = analyzed.value.value.summary;
      assert.deepEqual(summary.parameters.map(row => row.slot), [{ kind: "receiver" }, { kind: "parameter", index: 0 }]);
      assert.equal(summary.arena.producers[0].kind, "receiver");
      assert.notEqual(summary.arena.contexts[0].receiver, null);
    }
  }
});

test("captured class instance and value facets verify against their actual checked class", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    interface Wrong { read(): boolean; }
    class Box { constructor(value: boolean) {} }
    export function make(value: boolean) { return new Box(value); }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const source = captured.value;
  const { module } = source.modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [wrong, box] = module.tree.statements.nodes;
  const table = fixture.types.viewTypes(source.types);
  const facets = table.terms.filter(row => row.kind === "declared" && row.definition === box.tsonic.definition)
    .map(row => row.facet).sort();
  assert.deepEqual([...new Set(facets)], ["instance", "value"]);
  const verify = nominalOf => fixture.types.verifyTypes({ table, nominalOf, bindings: [], evidence: [],
    nodeExists: reference => source.checked.nodeOf(reference) !== null, localExists: source.checked.localExists });
  assert.deepEqual(verify(source.nominalOf), []);
  const foreign = verify(definition => source.nominalOf(definition === box.tsonic.definition ? wrong.tsonic.definition : definition));
  const invalid = [...table.terms.entries()].filter(([, row]) => row.kind === "declared"
    && row.definition === box.tsonic.definition && row.facet === "value").map(([type]) => type);
  assert.deepEqual(foreign.map(row => [row.rule, row.site.kind, row.site.type]),
    invalid.map(type => ["nominal-definition", "type", type]));
});

test("Checked heritage rejects another same-shaped class and a crossed availability after decoding", async () => {
  const fixture = await loadFrontFixture();
  const { checked, interner } = fixture.checkedModuleOf(`
    class Base<T> { value?: T; }
    class Other<T> { value?: T; }
    class Actual extends Base<boolean> {}
    class Peer extends Other<boolean> {}
    class OtherApplication extends Base<string> {}
  `);
  const text = fixture.hir.printHir(checked);
  const verify = (replace) => {
    const decoded = fixture.hir.parseHir(text);
    assert.equal(decoded.kind, "parsed");
    const [, , owner, peer, otherApplication] = decoded.value.tree.statements.nodes;
    const selected = owner.heritageClauses.nodes[0].types.nodes[0];
    const crossed = peer.heritageClauses.nodes[0].types.nodes[0];
    replace(selected, crossed, otherApplication.heritageClauses.nodes[0].types.nodes[0]);
    return fixture.verifyChecked(decoded.value, interner, [], undefined, checked).map(row => row.detail[0].value);
  };
  assert.deepEqual(verify(() => {}), []);
  assert.deepEqual(verify((selected, crossed) => { selected.tsonic.type = crossed.tsonic.type; }),
    ["a heritage occurrence must retain its actual checked type and declaration group"]);
  assert.deepEqual(verify((selected, crossed) => { selected.tsonic.declarations = crossed.tsonic.declarations; }),
    ["a heritage occurrence must retain its actual checked type and declaration group"]);
  assert.deepEqual(verify((selected, _crossed, otherApplication) => { selected.tsonic.type = otherApplication.tsonic.type; }),
    ["a heritage occurrence must retain its actual authored type arguments"]);
  assert.deepEqual(verify(selected => {
    selected.tsonic.declarations = { kind: "unavailable", reason: "not-provided", causes: [] };
  }), ["a heritage occurrence must retain both actual checked facts"]);
});

test("unavailable class bases retain their original checker errors through the checked and typed barriers", async () => {
  const fixture = await loadFrontFixture();
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { heritageOf } = await import("../../packages/host/dist/decls/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Unresolved extends Missing {}
    const nonClass: boolean = true;
    class InvalidName extends nonClass {}
    class InvalidLiteral extends true {}
    export type UnresolvedInstance = Unresolved;
    export function independent(): boolean { return true; }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const source = captured.value;
  const { module } = source.modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [unresolved, , invalidName, invalidLiteral, alias] = module.tree.statements.nodes;
  const rejected = [unresolved, invalidName, invalidLiteral];
  const facts = rejected.map(owner => {
    const operand = owner.heritageClauses.nodes[0].types.nodes[0];
    const { type, declarations } = operand.tsonic;
    assert.equal(type.kind, "unavailable");
    assert.equal(type.reason, "checker-error");
    assert.equal(type === declarations, true);
    assert.equal(type.causes.length, 1);
    const witness = type.causes[0].diagnostic;
    assert.equal(witness.kind, "checker");
    assert.equal(witness.diagnostic.module, module.module);
    return { operand, type, diagnostic: module.checkerDiagnostics[witness.diagnostic.index] };
  });
  assert.deepEqual(facts.map(({ diagnostic }) => diagnostic.code.rendered), ["TS2304", "TS2507", "TS2507"]);
  assert.equal(new Set(facts.map(({ diagnostic }) => diagnostic)).size, 3);
  const decoded = fixture.hir.parseHir(fixture.hir.printHir(module));
  assert.equal(decoded.kind, "parsed");
  const scopes = fixture.hir.deriveDeclarationScopes(module, fixture.hir.indexSyntaxTree(module.tree));
  const verify = () => fixture.verifyChecked(decoded.value, source.types, [], scopes.bindingScopeOf, module);
  assert.deepEqual(verify(), []);
  const [first, , second] = decoded.value.tree.statements.nodes;
  const original = first.heritageClauses.nodes[0].types.nodes[0];
  const crossed = second.heritageClauses.nodes[0].types.nodes[0];
  original.tsonic.type = crossed.tsonic.type;
  original.tsonic.declarations = crossed.tsonic.declarations;
  assert.deepEqual(verify().map(row => row.detail[0].value),
    ["an unavailable heritage occurrence must retain its original checker cause"]);
  const instance = alias.type.tsonic.type.value;
  const declaration = unresolved.tsonic.definition;
  const bindings = { classBindings: [], methodBindings: [], capturedBindings: [],
    selfBindings: [{ kind: "bound", owner: declaration, type: instance }] };
  const unit = { query: "heritageOf", key: [declaration, instance, fixture.types.bindingVectorKey(bindings)] };
  const answer = heritageOf({ ...source, typeExpansion: input.limits.instantiation.typeExpansion,
    itemOf: definition => {
      const reference = source.checked.declarationSourceOf(definition);
      return reference === null ? null : source.checked.nodeOf(reference);
    }, scopeOf: definition => source.descriptions.get(definition).generics, cuts: source.checked.cuts },
  { instance, declaration, bindings }, unit, unresolved.origin);
  assert.equal(answer.value.kind, "ok");
  assert.equal(answer.value.value.kind, "unavailable");
  assert.equal(answer.value.value.operand, facts[0].operand.id);
  assert.equal(answer.value.value.fact === facts[0].type, true);
  const typed = typeSourceBarrier(input, source, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "refused");
  const diagnostics = new Set(typed.diagnostics);
  assert.equal(typed.diagnostics.length, 3);
  assert.equal(facts.every(({ diagnostic }) => diagnostics.has(diagnostic)), true);
});

test("Decls places the exact authored constructor endpoint from the real checked class body", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { placeSignature } = await import("../../packages/host/dist/decls/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    export class First { constructor(value: boolean) { let copied: boolean = value; } }
    export class Second { constructor(value: boolean) { let copied: boolean = value; } }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const source = captured.value;
  const { module } = source.modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [first, second] = module.tree.statements.nodes;
  const deps = { types: source.types, typeWork: source.typeWork, modules: source.modules,
    interfaceDescriptionOf: source.interfaceDescriptionOf, classDescriptionOf: source.classDescriptionOf,
    typeExpansion: input.limits.instantiation.typeExpansion };
  const bindings = { kind: "parametric" };
  const offered = [];
  for (const owner of [first, second]) {
    const [constructor] = owner.members.nodes;
    const unit = { query: "placeSignature", key: constructor.tsonic.definition };
    const placement = placeSignature(deps, { kind: "callable-body", instance: { body: constructor.tsonic.body, bindings },
      parts: [] }, unit, source.checked.cuts);
    assert.equal(placement.kind, "done");
    assert.equal(placement.value.kind, "ok");
    const { request, signature } = placement.value.value;
    assert.deepEqual(request, { definition: constructor.tsonic.definition, endpoint: "api-body", ordinal: 0, bindings });
    assert.equal(signature === fixture.types.readSignature(source.types, constructor.tsonic.signatures[0].signature), true);
    assert.equal(signature.kind, "construct");
    const result = fixture.types.readType(source.types, signature.result);
    assert.equal(result.kind, "declared");
    assert.equal(result.definition, owner.tsonic.definition);
    offered.push(signature);
  }
  assert.notEqual(offered[0].declaration, offered[1].declaration);
});

test("a parameter property uses the real constructor formal as its member origin", async () => {
  const fixture = await loadFrontFixture();
  const { checked, interner, raw } = fixture.checkedModuleOf(`
    class Box { constructor(readonly selected: boolean, ordinary: boolean) {} }
    export function read(owner: Box): boolean { return owner.selected; }
  `);
  const [box, read] = checked.tree.statements.nodes;
  const [constructor] = box.members.nodes;
  const [selected, ordinary] = constructor.parameters.nodes;
  const field = read.body.statements.nodes[0].expression;
  const memberOrigin = checked.items.find(row => row.node === selected.id);
  assert.notEqual(memberOrigin.definition, checked.items.find(row => row.node === ordinary.id).definition);
  assert.equal(selected.modifiers.nodes[0].kind, "ReadonlyKeyword");
  assert.deepEqual(box.tsonic.members, [constructor.tsonic.definition]);
  assert.deepEqual(field.tsonic.origins.value, [{ kind: "declared", declaration: memberOrigin.definition }]);
  const receiver = raw.types.types[raw.memberUses[0].receiverType].form.value;
  assert.deepEqual(raw.types.members[receiver.inventory].members.map(row => row.name), ["selected"]);
  assert.deepEqual(fixture.verifyChecked(checked, interner), []);
});

test("parameter property accesses use the exact authored constructor slot and native instance storage", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const text = `
    class Box<T> { constructor(public field:T, ordinary:T, readonly saved:T) {} }
    class Peer<T> { constructor(public field:T, ordinary:T, readonly saved:T) {} }
    export function access(owner: Box<boolean>, next:boolean):boolean {
      owner.field = next;
      return owner.saved;
    }
  `;
  const input = analysisInput(fixture, "sdk-minimal", text, ["access"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const { checked, modules, types, bindingOf } = captured.value;
  const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [owner, peer, callable] = module.tree.statements.nodes;
  const [constructor] = owner.members.nodes;
  const [field, ordinary, saved] = constructor.parameters.nodes;
  const [peerField] = peer.members.nodes[0].parameters.nodes;
  const body = checked.bodies.get(callable.tsonic.body);
  const [assignment, returned] = body.root.statements.nodes;
  const write = assignment.expression.left;
  const read = returned.expression;
  const definitionOf = node => module.items.find(row => row.node === node.id).definition;
  const fieldDefinition = definitionOf(field);
  const savedDefinition = definitionOf(saved);
  const readers = { bodyOf: id => checked.bodies.get(id) ?? null, nodeOf: checked.nodeOf, bindingOf,
    itemOf: definition => checked.nodeOf(checked.declarationSourceOf(definition)),
    typeOf: type => fixture.types.readType(types, type) };
  const constructorBody = constructor.tsonic.body;
  const verify = (overrides = {}) => fixture.hir.checkedSourceObjectFieldsOf(body, { ...readers, admit: () => true, ...overrides });
  const allowed = verify();
  assert.equal(allowed.field(write).field, fieldDefinition);
  assert.equal(allowed.field(read).field, savedDefinition);
  assert.equal(allowed.ready(read.id).declaration, owner.tsonic.definition);
  for (const [replacement, forbiddenBody] of [[peerField, true], [ordinary, true], [{ ...field }, false]]) {
    const opposite = verify({
      itemOf: definition => definition === fieldDefinition ? replacement : readers.itemOf(definition),
      bodyOf: id => {
        if (forbiddenBody) assert.notEqual(id, constructorBody);
        return readers.bodyOf(id);
      },
    });
    assert.equal(opposite.field(write), null);
    assert.equal(opposite.ready(write.id), null);
  }

  let work = 0;
  let records = 0;
  let beforeBody = 0;
  const measured = verify({
    bodyOf: id => {
      if (id === constructorBody) beforeBody = work;
      return readers.bodyOf(id);
    },
    admit: (units, retained) => { work += units; records += retained; return true; },
  });
  assert.equal(measured.field(write)?.field, fieldDefinition);
  assert.ok(beforeBody > 0 && records > 0);
  for (const [maximumWork, maximumRecords] of [[beforeBody - 1, records], [work, records - 1], [work, records]]) {
    let remainingWork = maximumWork;
    let remainingRecords = maximumRecords;
    const bounded = verify({
      bodyOf: id => {
        if (maximumWork < beforeBody) assert.notEqual(id, constructorBody);
        return readers.bodyOf(id);
      },
      admit: (units, retained) => {
        if (units > remainingWork || retained > remainingRecords) return false;
        remainingWork -= units; remainingRecords -= retained;
        return true;
      },
    });
    const complete = maximumWork === work && maximumRecords === records;
    assert.equal(bounded.field(write)?.field ?? null, complete ? fieldDefinition : null);
    assert.equal(bounded.ready(write.id)?.field ?? null, complete ? fieldDefinition : null);
  }
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const selected = chapter.bodies.find(row => row.kind === "selected" && row.instance.body === body.body);
  const [typedAssignment, typedReturn] = selected.tir.root.statements.nodes;
  const writeDecision = typedAssignment.expression.left.tsonic.selection.decision.decision;
  const readDecision = typedReturn.expression.tsonic.selection.decision.decision;
  assert.equal(writeDecision.primary, fieldDefinition);
  assert.equal(readDecision.primary, savedDefinition);
  assert.equal(writeDecision.location.receiver, "by-reference");
  assert.equal(readDecision.location.receiver, "by-reference");
  assert.deepEqual(result.value.index.types.terms[writeDecision.write], { kind: "primitive", primitive: "bool" });
  assert.deepEqual(result.value.index.types.terms[readDecision.read], { kind: "primitive", primitive: "bool" });
  assert.equal(readDecision.write, null);
});

test("class construction captures the actual class independently of its selected constructor", async () => {
  const fixture = await loadFrontFixture();
  const source = `
    class Base { constructor(value: boolean) {} }
    class Derived extends Base {}
    class Plain { value: boolean = true; }
    export function inherited() { return new Derived(true); }
    export function implicit() { return new Plain(); }
  `;
  const { deps, program, module } = fixture.openedModule(source);
  const captured = captureSingleModule(fixture.front, deps, program, module);
  assert.equal(captured.kind, "ok");
  assert.deepEqual(captured.diagnostics, []);
  const { value: raw } = captured;
  const [base, derived, plain, inherited, implicit] = raw.tree.statements.nodes;
  for (const [callable, owner, constructor] of [[inherited, derived, base.members.nodes[0]], [implicit, plain, null]]) {
    const written = callable.body.statements.nodes[0].expression;
    assert.equal(written.kind, "NewExpression");
    const call = raw.calls.find(candidate => candidate.invocation.node === written.id);
    assert.equal(call?.kind, "applicable");
    const application = raw.types.candidates[call.candidates].candidates[0].application;
    assert.equal(application.kind, "construct");
    assert.deepEqual(application.classOwner, { module, node: owner.id });
    assert.deepEqual(application.callee, { module, node: written.expression.id });
    assert.equal(application.receiver, null);
    assert.deepEqual(application.classArguments, []);
    assert.deepEqual(application.signatureArguments, []);
    const declaration = raw.types.signatures[call.declarationOrder.value[call.declarationOrdinal]].declaration;
    assert.deepEqual(declaration, constructor === null ? null : { module, node: constructor.id });
    const result = raw.types.types[call.result].form.value;
    assert.equal(result.kind, "declared");
    assert.deepEqual(result.declaration, application.classOwner);
  }
});

test("Checked super preserves its direct applied base, original constructor and authored branch", async () => {
  const fixture = await loadFrontFixture();
  const { checked, interner, raw } = fixture.checkedModuleOf(`
    class Root<T> { constructor(value:T) {} }
    class Base<U> extends Root<U> {}
    class Peer<U> extends Root<U> {}
    class Child extends Base<boolean> {
      constructor(flag:boolean) { if (flag) super(true); else super(false); }
    }
    class Other extends Peer<boolean> { constructor(flag:boolean) { super(flag); } }
    class Empty<T> {}
    class Leaf extends Empty<boolean> { constructor() { super(); } }
  `);
  const [root, base, peer, child, other, empty, leaf] = checked.tree.statements.nodes;
  const [constructor] = root.members.nodes;
  const conditional = child.members.nodes[0].body.statements.nodes[0];
  const calls = [conditional.thenStatement.expression, conditional.elseStatement.expression,
    other.members.nodes[0].body.statements.nodes[0].expression, leaf.members.nodes[0].body.statements.nodes[0].expression];
  assert.equal(new Set(calls.map(call => call.id)).size, 4);
  const classItems = [base, base, peer, empty];
  for (const [index, call] of calls.entries()) {
    const classItem = classItems[index];
    const owner = index === 3 ? empty : constructor;
    const captured = raw.calls.find(row => row.invocation.node === call.id);
    assert.equal(captured.kind, "applicable");
    const candidate = raw.types.candidates[captured.candidates].candidates[0];
    assert.equal(candidate.application.kind, "base-initialization");
    assert.deepEqual(candidate.application.classOwner, { module: checked.module, node: classItem.id });
    assert.equal(candidate.offer, captured.declarationOrder.value[captured.declarationOrdinal]);
    assert.equal(raw.types.signatures[candidate.application.signature].kind, "construct");
    assert.equal(Object.hasOwn(candidate.application, "classArguments") || Object.hasOwn(candidate.application, "signatureArguments"), false);

    assert.equal(call.expression.kind, "SuperKeyword");
    const application = call.tsonic.application.value;
    assert.equal(application.kind, "base-initialization");
    assert.deepEqual(application.arguments, index === 3 ? [] : [{ kind: "value", expression: call.arguments.nodes[0].id }]);
    const selection = application.selection;
    assert.deepEqual(selection.targetClass, { owner: classItem.tsonic.definition, node: classItem.id });
    assert.deepEqual(selection.originalOwner, { owner: owner.tsonic.definition, node: owner.id });
    const signature = fixture.types.readSignature(interner, application.resolvedSignature.value);
    const original = fixture.types.readSignature(interner, selection.originalSignature);
    assert.equal(signature.kind, "construct");
    assert.equal(signature.result, selection.instance);
    assert.equal(original.declaration, index === 3 ? null : constructor.tsonic.definition);
    const type = fixture.types.readType(interner, selection.instance);
    assert.equal(type.definition, classItem.tsonic.definition);
    assert.deepEqual(fixture.types.readType(interner, type.arguments[0]), { kind: "primitive", primitive: "bool" });
    assert.deepEqual(fixture.types.readType(interner, call.tsonic.views.read.value), { kind: "intrinsic", intrinsic: "void" });
  }
  assert.notEqual(calls[0].tsonic.application.value.candidates.value, calls[1].tsonic.application.value.candidates.value);
  const scopes = fixture.hir.deriveDeclarationScopes(checked, fixture.hir.indexSyntaxTree(checked.tree));
  const printed = fixture.hir.printHir(checked);
  const decoded = fixture.hir.parseHir(printed);
  assert.equal(decoded.kind, "parsed");
  assert.ok(printed.includes("targetClass="));
  assert.equal(fixture.hir.parseHir(printed.replace("targetClass=", "allocated=")).kind, "invalid-text");
  const verify = source => fixture.verifyChecked(decoded.value, interner, [], scopes.bindingScopeOf, source);
  assert.deepEqual(verify(checked), []);
  const byId = new Map(fixture.hir.indexSyntaxTree(decoded.value.tree).map(node => [node.id, node]));
  const chosen = byId.get(calls[0].id);
  const twin = byId.get(calls[2].id);
  const crossed = twin.tsonic.application.value;
  const chosenApplication = chosen.tsonic.application.value;
  chosenApplication.selection = crossed.selection;
  chosenApplication.resolvedSignature = crossed.resolvedSignature;
  const chosenOwner = decoded.value.bodies.find(body => body.body === child.members.nodes[0].tsonic.body);
  chosenOwner.candidateLists[chosenApplication.candidates.value].candidates[0].appliedSignature = crossed.resolvedSignature;
  for (const separate of [checked, decoded.value]) assert.equal(verify(separate).some(row => row.rule === "candidate-endpoints"
    && row.detail[0].value === "a base initializer must retain its direct checked base, original constructor and void result"), true);
});

test("a rejected super keeps its original checker cause without a successful base selection", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Base<T> { constructor(value:T) {} }
    export class Child extends Base<boolean> { constructor() { super("wrong"); } }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const { module } = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint);
  const child = module.tree.statements.nodes[1];
  const call = child.members.nodes[0].body.statements.nodes[0].expression;
  const application = call.tsonic.application.value;
  assert.equal(application.kind, "base-initialization");
  assert.equal(application.selection, null);
  const failure = application.resolvedSignature;
  assert.equal(failure.kind, "unavailable");
  assert.equal(failure.reason, "checker-error");
  const [reference] = failure.causes;
  const original = module.checkerDiagnostics[reference.diagnostic.diagnostic.index];
  assert.equal(original.code.rendered, "TS2345");
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "refused");
  assert.equal(typed.diagnostics.length, 1);
  assert.equal(typed.diagnostics[0] === original, true);
});

test("Checked construction keeps the actual callee, argument roles and instantiated class separate from the selected constructor", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Base { constructor(first: boolean, second: boolean) {} }
    class Derived extends Base {}
    class Plain { value: boolean = true; }
    export function direct(left: boolean, right: boolean) { return new Base(left, right); }
    export function inherited(left: boolean, right: boolean) { return new Derived(left, right); }
    export function implicit() { return new Plain; }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const interner = captured.value.types;
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [base, derived, plain, direct, inherited, implicit] = checked.tree.statements.nodes;
  const constructor = base.members.nodes[0];
  for (const [callable, owner, selected] of [[direct, base, constructor], [inherited, derived, constructor], [implicit, plain, null]]) {
    const written = callable.body.statements.nodes[0].expression;
    assert.equal(written.kind, "NewExpression");
    const application = written.tsonic.application;
    assert.equal(application.kind, "available");
    const { kind, receiver, candidates, arguments: supplied, resolvedSignature } = application.value;
    assert.equal(kind, "construct");
    assert.equal(receiver, null);
    assert.equal(written.arguments === null, selected === null);
    assert.deepEqual(supplied, written.arguments?.nodes.map(row => ({ kind: "value", expression: row.id })) ?? []);
    const body = checked.bodies.find(row => row.body === callable.tsonic.body);
    const [candidate] = body.candidateLists[candidates.value].candidates;
    assert.equal(candidate.declaration, selected?.tsonic.definition ?? owner.tsonic.definition);
    assert.equal(candidate.appliedSignature.value, resolvedSignature.value);
    const signature = fixture.types.readSignature(interner, resolvedSignature.value);
    assert.equal(signature.kind, "construct");
    assert.equal(signature.declaration, selected?.tsonic.definition ?? null);
    assert.equal(signature.result, written.tsonic.views.read.value);
    const result = fixture.types.readType(interner, signature.result);
    assert.equal(result.kind, "declared");
    assert.equal(result.facet, "instance");
    assert.equal(result.definition, owner.tsonic.definition);
    const selection = application.value.selection;
    assert.deepEqual(selection.targetClass, { owner: owner.tsonic.definition, node: owner.id });
    assert.equal(selection.instance, signature.result);
    const terminal = selected ?? owner;
    assert.deepEqual(selection.originalOwner, { owner: terminal.tsonic.definition, node: terminal.id });
    if (selected !== null) assert.equal(selection.originalSignature, selected.tsonic.signatures[0].signature);
  }
});

test("Checked generic constructions retain explicit, inferred and defaulted class arguments under their own binders", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box<T=boolean> { constructor(initial?: T) {} }
    class Base<T> { constructor(initial: T) {} }
    class Derived<U> extends Base<U> {}
    export function explicit(value: boolean) { return new Box<boolean>(value); }
    export function inferred(value: boolean) { return new Box(value); }
    export function defaulted() { return new Box(); }
    export function inherited(value: boolean) { return new Derived<boolean>(value); }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [box, base, derived, explicit, inferred, defaulted, inherited] = checked.tree.statements.nodes;
  for (const [callable, owner, constructor, writtenTypes] of [
    [explicit, box, box.members.nodes[0], 1], [inferred, box, box.members.nodes[0], 0],
    [defaulted, box, box.members.nodes[0], 0], [inherited, derived, base.members.nodes[0], 1],
  ]) {
    const expression = callable.body.statements.nodes[0].expression;
    const application = expression.tsonic.application.value;
    const body = checked.bodies.find(row => row.body === callable.tsonic.body);
    const candidate = body.candidateLists[application.candidates.value].candidates[0];
    assert.equal(candidate.declaration, constructor.tsonic.definition);
    const result = fixture.types.readType(captured.value.types, expression.tsonic.views.read.value);
    assert.equal(result.definition, owner.tsonic.definition);
    assert.deepEqual(application.typeArguments, result.arguments.slice(0, writtenTypes));
    if (owner === derived) {
      assert.equal(candidate.bindings.kind, "unavailable");
      continue;
    }
    const parameter = checked.items.find(row => row.node === box.typeParameters.nodes[0].id).definition;
    assert.equal(candidate.bindings.kind, "available");
    assert.deepEqual(candidate.bindings.value.classBindings, [{ kind: "bound", parameter, type: result.arguments[0] }]);
    assert.deepEqual(candidate.bindings.value.selfBindings, [{ kind: "bound", owner: box.tsonic.definition, type: expression.tsonic.views.read.value }]);
  }
});

test("inherited Checked construction preserves the original constructor independently of its offer", async () => {
  const fixture = await loadFrontFixture();
  const { checked, interner } = fixture.checkedModuleOf(`
    class Base<T> { constructor(value: T) {} }
    class Middle<U> extends Base<U> {}
    class Derived<V> extends Middle<V> {}
    class Implicit {}
    class Leaf extends Implicit {}
    export function explicit(value: boolean) { return new Derived<boolean>(value); }
    export function implicit() { return new Leaf(); }
  `);
  const [base, , derived, implicit, leaf, explicit, createLeaf] = checked.tree.statements.nodes;
  const selectionOf = callable => callable.body.statements.nodes[0].expression.tsonic.application.value.selection;
  const explicitSelection = selectionOf(explicit);
  const implicitSelection = selectionOf(createLeaf);
  const constructor = base.members.nodes[0];
  assert.deepEqual(explicitSelection.targetClass, { owner: derived.tsonic.definition, node: derived.id });
  assert.deepEqual(explicitSelection.originalOwner, { owner: constructor.tsonic.definition, node: constructor.id });
  assert.equal(explicitSelection.originalSignature, constructor.tsonic.signatures[0].signature);
  assert.notEqual(explicitSelection.offer, explicitSelection.originalSignature);
  const parameters = signature => fixture.types.readSignature(interner, signature).typeParameters.map(row => row.declaration);
  const classParameter = owner => checked.items.find(row => row.node === owner.typeParameters.nodes[0].id).definition;
  assert.deepEqual(parameters(explicitSelection.offer), [classParameter(derived)]);
  assert.deepEqual(parameters(explicitSelection.originalSignature), [classParameter(base)]);
  assert.deepEqual(implicitSelection.targetClass, { owner: leaf.tsonic.definition, node: leaf.id });
  assert.deepEqual(implicitSelection.originalOwner, { owner: implicit.tsonic.definition, node: implicit.id });
  assert.notEqual(implicitSelection.offer, implicitSelection.originalSignature);
  const implicitTerminal = fixture.types.readSignature(interner, implicitSelection.originalSignature);
  assert.equal(implicitTerminal.declaration, null);
  assert.deepEqual(implicitTerminal.owner, { kind: "item", value: implicitSelection.originalOwner });

  const text = fixture.hir.printHir(checked);
  const scopes = fixture.hir.deriveDeclarationScopes(checked, fixture.hir.indexSyntaxTree(checked.tree));
  const verify = change => {
    const decoded = fixture.hir.parseHir(text);
    assert.equal(decoded.kind, "parsed");
    const application = decoded.value.tree.statements.nodes[5].body.statements.nodes[0].expression.tsonic.application.value;
    assert.deepEqual(application.selection, explicitSelection);
    change(application);
    return fixture.verifyChecked(decoded.value, interner, [], scopes.bindingScopeOf, checked).map(row => row.rule);
  };
  assert.deepEqual(verify(() => {}), []);
  assert.deepEqual(verify(application => { application.selection = null; }), ["candidate-endpoints"]);
  assert.deepEqual(verify(({ selection }) => { selection.originalSignature = selection.offer; }), ["candidate-endpoints"]);
  assert.deepEqual(verify(({ selection }) => { selection.offer = selection.originalSignature; }), ["candidate-endpoints"]);
  assert.deepEqual(verify(({ selection }) => { selection.originalOwner = implicitSelection.originalOwner; }), ["candidate-endpoints"]);
  assert.equal(fixture.hir.parseHir(text.replace("selection=HirConstructSelection", "authoredOffers=HirConstructSelection")).kind !== "parsed", true);
});

test("a decoded construction cannot borrow a resolved constructor and class from another invocation", async () => {
  const fixture = await loadFrontFixture();
  const { checked, interner } = fixture.checkedModuleOf(`
    class Left { constructor(value: boolean) {} }
    class Right { constructor(value: boolean) {} }
    export function left(value: boolean) { return new Left(value); }
    export function right(value: boolean) { return new Right(value); }
  `);
  const text = fixture.hir.printHir(checked);
  const scopes = fixture.hir.deriveDeclarationScopes(checked, fixture.hir.indexSyntaxTree(checked.tree));
  const verify = change => {
    const decoded = fixture.hir.parseHir(text);
    assert.equal(decoded.kind, "parsed");
    const [, , left, right] = decoded.value.tree.statements.nodes;
    const first = left.body.statements.nodes[0].expression;
    const second = right.body.statements.nodes[0].expression;
    const listOf = (owner, application) =>
      decoded.value.bodies.find(body => body.body === owner.tsonic.body).candidateLists[application.candidates.value];
    change(first, second, listOf(left, first.tsonic.application.value), listOf(right, second.tsonic.application.value));
    return fixture.verifyChecked(decoded.value, interner, [], scopes.bindingScopeOf, checked).map(row => [row.rule, row.detail[0].value]);
  };
  const failure = [["candidate-endpoints", "a construction must retain its actual checked class result and selected signature"]];
  assert.deepEqual(verify(() => {}), []);
  assert.deepEqual(verify((first, second, own, foreign) => {
    first.tsonic.views.read = second.tsonic.views.read;
    first.tsonic.application.value.resolvedSignature = second.tsonic.application.value.resolvedSignature;
    own.candidates[0] = foreign.candidates[0];
  }), failure);
  assert.deepEqual(verify(first => {
    first.tsonic.application.value.resolvedSignature = { kind: "available", value: null };
  }), failure);
});

test("Checked construction pays for each actual class binding before pulling it", async () => {
  const fixture = await loadFrontFixture();
  const source = `
    class Pair<Left, Right> { constructor(left: Left, right: Right) {} }
    export function make(left: boolean, right: boolean) { return new Pair<boolean, boolean>(left, right); }
  `;
  const { raw, definitions, exports: exported } = fixture.checkedModuleOf(source);
  const [call] = raw.calls;
  const [candidate] = raw.types.candidates[call.candidates].candidates;
  const original = candidate.application.classArguments;
  const run = (limits, order = original) => {
    const reads = [];
    const classArguments = new Proxy(order, {
      get(target, property, receiver) {
        if (property === "0" || property === "1") reads.push(Number(property));
        return Reflect.get(target, property, receiver);
      },
    });
    const input = { ...raw, types: { ...raw.types, candidates: raw.types.candidates.map(list => list.id === call.candidates
      ? { ...list, candidates: [{ ...candidate, application: { ...candidate.application, classArguments } }] } : list) } };
    const deps = fixture.lowerDepsFor(definitions, fixture.types.createTypeInterner(), source, limits);
    return { reads, result: lowerSingleCheckedModule(fixture.front, { ...deps, exportsOf: () => exported }, input) };
  };
  const complete = run({});
  assert.equal(complete.result.kind, "ok");
  assert.deepEqual(complete.reads, [0, 1]);
  for (const dimension of ["maximumWork", "maximumCreatedRecords"]) {
    const firstRead = position => {
      let below = 0;
      let reached = 100000;
      while (below + 1 < reached) {
        const cap = Math.floor((below + reached) / 2);
        const { reads } = run({ [dimension]: cap });
        if (reads.includes(position)) reached = cap;
        else below = cap;
      }
      return reached;
    };
    const first = firstRead(0);
    const second = firstRead(1);
    assert.ok(first < second, dimension);
    for (const [cap, prefix] of [[first - 1, []], [second - 1, [0]]]) {
      const stopped = run({ [dimension]: cap });
      assert.equal(stopped.result.kind, "refused", dimension);
      assert.deepEqual(stopped.reads, prefix, dimension);
      assert.equal(stopped.result.diagnostics[0].code.rendered, "TSONIC_COMPILER_RESOURCE_LIMIT");
    }
  }
  assert.throws(() => run({}, [original[1], original[0]]), /actual original parameter/);
});

test("construction and method selections retain distinct class and signature binding vectors", async () => {
  const fixture = await loadFrontFixture();
  const source = `
    class Box<T=boolean> {
      constructor(value?: T) {}
      method<Q>(value: Q): Q { return value; }
    }
    export function inferred() { return new Box(true).method(1); }
    export function explicit() { return new Box<boolean>(true).method<number>(1); }
    export function omitted() { return new Box(); }
  `;
  const { deps, program, module } = fixture.openedModule(source);
  const captured = captureSingleModule(fixture.front, deps, program, module);
  assert.equal(captured.kind, "ok");
  assert.deepEqual(captured.diagnostics, []);
  const { value: raw } = captured;
  const [owner, inferred, explicit, omitted] = raw.tree.statements.nodes;
  const classParameter = { module, node: owner.typeParameters.nodes[0].id };
  const methodParameter = { module, node: owner.members.nodes[1].typeParameters.nodes[0].id };
  const get = node => {
    const call = raw.calls.find(row => row.invocation.node === node.id);
    assert.equal(call?.kind, "applicable");
    return raw.types.candidates[call.candidates].candidates[0].application;
  };
  for (const [callable, writtenTypes] of [[inferred, false], [explicit, true]]) {
    const call = callable.body.statements.nodes[0].expression;
    const constructor = call.expression.expression;
    assert.equal(constructor.kind, "NewExpression");
    const applied = get(call);
    const classBinding = get(constructor);
    assert.deepEqual(applied.classOwner, { module, node: owner.id });
    assert.deepEqual(classBinding.classOwner, applied.classOwner);
    assert.deepEqual(applied.receiver, { module, node: constructor.id });
    assert.deepEqual(classBinding.signatureArguments, []);
    assert.deepEqual(applied.signatureArguments.map(row => row.parameter), [methodParameter]);
    assert.deepEqual(applied.classArguments.map(row => row.parameter), [classParameter]);
    assert.deepEqual(classBinding.classArguments.map(row => row.parameter), [classParameter]);
    assert.equal(applied.signatureArguments[0].explicitTypeNode?.node ?? null, writtenTypes ? call.typeArguments.nodes[0].id : null);
    assert.equal(classBinding.classArguments[0].explicitTypeNode?.node ?? null, writtenTypes ? constructor.typeArguments.nodes[0].id : null);
  }
  const defaulted = get(omitted.body.statements.nodes[0].expression);
  assert.deepEqual(defaulted.classArguments[0].defaultTypeNode, { module, node: owner.typeParameters.nodes[0].defaultType.id });
});

test("a rejected constructor retains the actual class, binding and original diagnostic", async () => {
  const fixture = await loadFrontFixture();
  const { deps, program, module } = fixture.openedModule(`
    class Box<T> { constructor(value: T) {} }
    export function bad() { return new Box<boolean>(1); }
  `);
  const captured = captureSingleModule(fixture.front, deps, program, module);
  assert.equal(captured.kind, "ok");
  const { value: raw } = captured;
  const [owner, callable] = raw.tree.statements.nodes;
  const written = callable.body.statements.nodes[0].expression;
  const call = raw.calls.find(candidate => candidate.invocation.node === written.id);
  assert.equal(call?.kind, "conditional-candidates");
  const [selected] = raw.types.candidates[call.candidates].candidates;
  assert.equal(selected.application.kind, "construct");
  assert.deepEqual(selected.application.classOwner, { module, node: owner.id });
  assert.deepEqual(selected.application.classArguments[0].explicitTypeNode, { module, node: written.typeArguments.nodes[0].id });
  assert.equal(call.diagnostics.length, 1);
  const cause = call.diagnostics[0];
  assert.equal(cause.module, module);
  assert.equal(raw.checkerDiagnostics[cause.index] === captured.diagnostics[0], true);
  assert.equal(selected.constraints.length, 1);
  assert.equal(selected.constraints[0].diagnostic === cause, true);
});

test("a refused Checked construction keeps the original diagnostic without an applicable offer", async () => {
  const fixture = await loadFrontFixture();
  const source = `
    class Box<T> { constructor(value: T) {} }
    export function bad() { return new Box<boolean>(1); }
  `;
  const { checked } = fixture.checkedModuleOf(source);
  const [owner, callable] = checked.tree.statements.nodes;
  const written = callable.body.statements.nodes[0].expression;
  const body = checked.bodies.find(row => row.body === callable.tsonic.body);
  const application = written.tsonic.application.value;
  const [candidate] = body.candidateLists[application.candidates.value].candidates;
  assert.equal(application.resolvedSignature.kind, "unavailable");
  assert.equal(application.selection, null);
  assert.equal(Object.hasOwn(application, "authoredOffers"), false);
  assert.equal(candidate.declaration, owner.members.nodes[0].tsonic.definition);
  assert.equal(candidate.conditionalFailure.kind, "available");
  const [cause] = application.resolvedSignature.causes;
  assert.equal(cause.diagnostic.diagnostic.module, checked.module);
  assert.equal(checked.checkerDiagnostics[cause.diagnostic.diagnostic.index] === candidate.conditionalFailure.value, true);
  assert.equal(candidate.conditionalFailure.value.code.rendered, "TS2345");
});
