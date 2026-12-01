import assert from "node:assert/strict";
import { test } from "node:test";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { captureSingleModule, loadFrontFixture } from "./fixtures/front/checked-module.mjs";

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
    interfaceDescriptionOf: source.interfaceDescriptionOf, typeExpansion: input.limits.instantiation.typeExpansion };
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
