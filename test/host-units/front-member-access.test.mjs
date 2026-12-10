import assert from "node:assert/strict";
import { test } from "node:test";
import { lowerSingleCheckedModule, captureSingleModule, identifySingleModule, loadFrontFixture } from "./fixtures/front/checked-module.mjs";

async function captured(source) {
  assert.equal(process.env.TSONIC_TEST_ADMISSION !== undefined, true);
  const fixture = await loadFrontFixture();
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const opened = fixture.openAndCapture(snapshot);
  const module = fixture.moduleOf(fixture.packageOf("/project"), "src/main.ts");
  const result = captureSingleModule(fixture.front, opened.deps, opened.program, module);
  assert.equal(result.kind, "ok");
  const definitions = identifySingleModule(fixture.front, { module: result.value, componentRoots: result.value.types.components.map(component => component.root).filter(root => root.module === result.value.module) });
  assert.equal(definitions.kind, "ok");
  const attempt = (raw, limits) => {
    const interner = fixture.types.createTypeInterner();
    const deps = fixture.lowerDepsFor(definitions.value, interner, source);
    const exports = fixture.front.lowerModuleExports(deps, raw);
    assert.equal(exports.kind, "ok");
    const typeWork = limits === undefined ? deps.typeWork : fixture.types.createTypePublicationWork(limits);
    return { interner, typeWork, checked: lowerSingleCheckedModule(fixture.front,
      { ...deps, typeWork, exportsOf: owner => owner === module ? exports.value : null }, raw) };
  };
  const lower = (raw = result.value) => {
    const { checked, interner } = attempt(raw);
    assert.equal(checked.kind, "ok");
    return { checked: checked.value, interner };
  };
  return { fixture, raw: result.value, definitions: definitions.value, attempt, lower };
}

const source = "export type Box={flag:boolean};export function read(box:Box):boolean{return box.flag;}\n";

test("authored callable families retain independent header declarations and the actual implementation", async () => {
  const { fixture, raw, attempt, lower } = await captured(
    "export function choose<T>(value:T):T; export function choose(value:boolean, other:boolean):boolean;"
      + "export function choose<T>(value:T, other?:boolean):T{return value;}"
      + "export function separate(value:boolean):boolean; export function separate(value:boolean):boolean{return value;}");
  assert.equal(raw.callableFamilies.length, 2);
  const { checked, interner } = lower();
  const [first, second, implementation, independent, independentBody] = checked.tree.statements.nodes;
  const families = [{ implementation: implementation.tsonic.definition, headers: [first.tsonic.definition, second.tsonic.definition] },
    { implementation: independentBody.tsonic.definition, headers: [independent.tsonic.definition] }];
  assert.deepEqual(checked.callableFamilies, families);
  for (const header of [first, second, independent]) {
    assert.equal(header.body, null);
    assert.equal(header.tsonic.body, null);
    assert.equal(header.tsonic.signatures.length, 1);
    const [endpoint] = header.tsonic.signatures;
    assert.equal(endpoint.role, "advertised");
    assert.equal(endpoint.declaration, header.tsonic.definition);
    assert.equal(fixture.types.readSignature(interner, endpoint.signature).declaration, header.tsonic.definition);
  }
  assert.notDeepEqual(first.tsonic.parameters, implementation.tsonic.parameters);
  assert.equal(checked.bodies.length, 3);
  assert.equal(implementation.tsonic.signatures[0].role, "api-body");
  assert.equal(implementation.tsonic.signatures[0].body, implementation.tsonic.body);
  const [family] = raw.callableFamilies;
  for (const [maximumWork, maximumCreatedRecords, reached, dimension] of [
    [2, 1000, [], "work"], [5, 1000, [0], "work"],
    [1000, 8, [], "created-records"], [1000, 9, [0], "created-records"],
  ]) {
    const reads = [];
    const headers = family.headers.map((header, ordinal) => ({ header, ordinal }));
    const retained = new Array(headers.length);
    for (const { header, ordinal } of headers) Object.defineProperty(retained, ordinal, { get() {
      reads.push(ordinal);
      return header;
    } });
    const result = attempt({ ...raw, callableFamilies: [{ ...family, headers: retained }, ...raw.callableFamilies.slice(1)] },
      { maximumWork, maximumCreatedRecords });
    assert.equal(result.checked.kind, "refused");
    assert.deepEqual(reads, reached);
    const stop = fixture.types.typePublicationRefusalOf(result.typeWork);
    assert.equal(stop?.kind, "resource-limit");
    assert.equal(stop.dimension, dimension);
    assert.equal(stop.maximum, dimension === "work" ? maximumWork : maximumCreatedRecords);
  }
});

test("actual SDK selected property reads retain their exact receiver, member arm and qualified declaration origins", async () => {
  const { fixture, raw, definitions, lower } = await captured(source);
  assert.equal(raw.memberUses.length, 1);
  const use = raw.memberUses[0];
  const call = raw.tree.statements.nodes[1];
  const access = call.body.statements.nodes[0].expression;
  assert.equal(access.kind, "PropertyAccessExpression");
  assert.deepEqual(use.occurrence, { module: raw.module, node: access.id });
  assert.deepEqual(use.receiver, { module: raw.module, node: access.expression.id });
  assert.equal(use.access, "read");
  assert.equal(use.callCallee, false);
  assert.equal(use.optionalChain, false);
  assert.equal(use.write, null);
  assert.deepEqual(use.writeDeclarations, []);
  assert.equal(use.arms.length, 1);
  const arm = use.arms[0];
  assert.equal(arm.kind, "member");
  const member = arm.member;
  assert.equal(raw.types.types[use.receiverType].component, use.receiverComponent);
  assert.equal(use.selectedDeclarations, member.declarations);
  assert.equal(use.readDeclarations, arm.readDeclarations);
  assert.deepEqual(member.key, { kind: "text", value: "flag" });
  assert.equal(member.readonly, false, "the selected declaration can be written independently of this read");
  const declared = definitions.rows.find(row => row.kind === "PropertySignature");
  assert.equal(declared !== undefined, true);
  assert.deepEqual(use.selectedDeclaration, { module: raw.module, node: declared.node });
  assert.deepEqual(use.readDeclarations, [use.selectedDeclaration]);
  assert.deepEqual(raw.types.components[raw.types.types[use.read].component].root, use.occurrence);
  const { checked, interner } = lower();
  const actual = checked.tree.statements.nodes[1].body.statements.nodes[0].expression;
  assert.deepEqual(actual.tsonic.origins, { kind: "available", value: [{ kind: "declared", declaration: declared.definition }] });
  assert.equal(actual.name.tsonic.origins, actual.tsonic.origins);
  assert.deepEqual(actual.name.tsonic.key, { kind: "available", value: member.key });
  assert.deepEqual(actual.tsonic.accessor, { kind: "available", value: null });
});

test("selected property transport rejects foreign, missing and competing receiver or declaration associations", async () => {
  const { raw, lower } = await captured(source);
  const use = raw.memberUses[0];
  assert.equal(use !== undefined, true);
  const foreign = { ...use.receiver, node: use.occurrence.node };
  const wrongComponent = raw.types.types[use.read].component;
  assert.notEqual(wrongComponent, use.receiverComponent);
  for (const changed of [
    { receiver: foreign }, { access: "write" }, { optionalChain: true }, { arms: [] },
    { read: null }, { write: use.read }, { writeDeclarations: use.readDeclarations }, { selectedDeclaration: foreign },
    { selectedDeclarations: [] }, { readDeclarations: [] },
    { readDeclarations: [foreign] }, { receiverType: use.read },
    { arms: [{ ...use.arms[0], member: { ...use.arms[0].member, declarations: [foreign] } }] },
    { arms: [{ ...use.arms[0], receiver: wrongComponent }] },
  ]) assert.throws(() => lower({ ...raw, memberUses: [{ ...use, ...changed }] }), /front:/u);
  assert.throws(() => lower({ ...raw, memberUses: [use, use] }), /unique syntax order/u);
  assert.throws(() => lower({ ...raw, memberUses: [{ ...use, occurrence: { module: raw.module, node: raw.tree.id } }, use] }),
    /member use.*actual selected syntax/u);
  const missing = lower({ ...raw, memberUses: [] }).checked.tree.statements.nodes[1].body.statements.nodes[0].expression;
  assert.deepEqual(missing.tsonic.origins, { kind: "unavailable", reason: "not-provided", causes: [] });
  assert.equal(missing.name.tsonic.key.kind, "unavailable");
});

test("checked property reads preserve the optional guard, its continuation and a parenthesized boundary", async () => {
  const { fixture, raw, lower } = await captured(`
    interface Child { flag:boolean; }
    interface Parent { child:Child; }
    export function guarded(input:Parent|undefined) { return input?.child.flag; }
    export function grouped(input:Parent|undefined) { return (input?.child)!.flag; }
  `);
  const { checked } = lower();
  const properties = fixture.hir.indexSyntaxTree(checked.tree).filter(node => node.kind === "PropertyAccessExpression");
  const roles = properties.map(node => {
    const use = raw.memberUses.find(row => row.occurrence.node === node.id);
    assert.equal(use.kind, "property");
    assert.equal(use.optionalChain, node.flags.includes("OptionalChain"));
    assert.equal(use.receiver.node, node.expression.id);
    assert.equal(node.name.tsonic.origins.value[0].kind, "declared");
    return [node.name.text, node.questionDotToken !== null ? "guard" : use.optionalChain ? "continuation" : "ordinary"];
  });
  assert.deepEqual(roles.sort(), [["child", "guard"], ["child", "guard"], ["flag", "continuation"], ["flag", "ordinary"]]);
  const invalid = await captured("interface Parent { child:{flag:boolean} } export function grouped(input:Parent|undefined) { return (input?.child).flag; }");
  assert.deepEqual(invalid.raw.checkerDiagnostics.map(row => row.code.rendered), ["TS2532"]);
});

test("a mapped selection uses the actual receiver's member ordinal without inventing a declaration", async () => {
  const { raw, lower, fixture } = await captured(`
    type Maybe<T> = { [P in keyof T]?: T[P] };
    type Fields = { [P in "left"|"right"]: boolean };
    interface Model { child: boolean }
    export function read(model:Maybe<Model>) { return model.child; }
    export function write(fields:Fields) { fields.right = fields.left; }
    export function bracket(fields:Fields|undefined) { return fields?.["left"]; }
    export function first(pair:[boolean,string]) { return pair[0]; }
  `);
  const { checked } = lower();
  const tree = fixture.hir.indexSyntaxTree(checked.tree);
  const [bracket, first] = tree.filter(node => node.kind === "ElementAccessExpression");
  assert.equal(bracket.questionDotToken.kind, "QuestionDotToken");
  assert.equal(raw.memberUses.find(row => row.occurrence.node === bracket.id).arms[0].kind, "mapped");
  assert.equal("key" in first.tsonic, false);
  assert.equal(raw.memberUses.some(row => row.occurrence.node === first.id), false);
  const uses = tree.filter(node => node.kind === "PropertyAccessExpression");
  assert.deepEqual(uses.map(node => [node.name.text, node.tsonic.role]), [["child","value"],["right","assignment-target"],["left","value"]]);
  for (const node of uses) {
    const use = raw.memberUses.find(row => row.occurrence.node === node.id);
    const [arm] = use.arms;
    assert.equal(arm.kind, "mapped");
    const record = raw.types.types[use.receiverType].form.value;
    const inventory = raw.types.members[record.inventory];
    assert.equal(inventory.component, use.receiverComponent);
    const field = inventory.members[arm.member];
    assert.equal(field.readKind, "mapped");
    assert.equal(field.name, node.name.text);
    assert.equal(use.selectedDeclaration, null);
    const [origin] = node.tsonic.origins.value;
    assert.equal(origin.kind, "mapped");
    assert.deepEqual(origin.key, node.name.tsonic.key.value);
    if (field.name === "right") {
      const left = inventory.members.findIndex(candidate => candidate.name === "left");
      const crossed = { ...use, arms: [{ ...arm, member: left }] };
      assert.throws(() => lower({ ...raw, memberUses: raw.memberUses.map(row => row === use ? crossed : row) }), /mapped.*member/i);
      const crossedField = { ...field, origins: field.origins.map(original => ({ ...original, key: inventory.members[left].key })) };
      const members = raw.types.members.map(table => table === inventory
        ? { ...table, members: table.members.map(row => row === field ? crossedField : row) } : table);
      assert.throws(() => lower({ ...raw, types: { ...raw.types, members } }), /mapped origin requires its actual selected member key/u);
    }
  }
});

test("nominal property selection keeps the named receiver and borrows only its actual member declaration", async () => {
  const { fixture, raw, definitions, lower } = await captured(
    "export interface Header { tag:boolean; payload:boolean };"
      + "export function read(value:Header):boolean{return value.payload;}");
  const [use] = raw.memberUses;
  const receiver = raw.types.types[use.receiverType];
  const header = raw.tree.statements.nodes[0];
  const payload = header.members.nodes[1];
  assert.deepEqual(receiver.form.value.declaration, { module: raw.module, node: header.id });
  assert.equal(receiver.form.value.kind, "declared");
  assert.equal(raw.types.members.some(table => table.component === use.receiverComponent), false);
  assert.deepEqual(use.selectedDeclarations, [{ module: raw.module, node: payload.id }]);
  const { checked, interner } = lower();
  const access = checked.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration").body.statements.nodes[0].expression;
  const definition = definitions.rows.find(row => row.node === payload.id).definition;
  assert.deepEqual(access.tsonic.origins, { kind: "available", value: [{ kind: "declared", declaration: definition }] });
  assert.deepEqual(access.name.tsonic.key, { kind: "available", value: { kind: "text", value: "payload" } });
});

test("authored function and constructor types publish their own annotations without creating executions", async () => {
  const { fixture, raw, definitions, lower } = await captured(
    "export type Predicate<T> = (input: T) => boolean;"
      + "export type Factory = new (flag: boolean) => {flag: boolean};");
  const { checked, interner } = lower();
  assert.equal(checked.bodies.length, 1);
  for (const [position, family] of ["calls", "constructs"].entries()) {
    const original = raw.tree.statements.nodes[position].type;
    const actual = checked.tree.statements.nodes[position].type;
    const definition = definitions.rows.find(row => row.node === original.id).definition;
    const type = fixture.types.readType(interner, actual.tsonic.type.value);
    assert.equal(type.kind, "callable");
    assert.equal(type[family].length, 1);
    const signature = fixture.types.readSignature(interner, type[family][0]);
    assert.equal(signature.declaration, definition);
    assert.equal(actual.parameters.nodes[0].tsonic.parent, definition);
    assert.equal(actual.parameters.nodes[0].tsonic.initializer, null);
  }
});

test("a selected native property write captures its own type and exact receiver without an implicit read", async () => {
  const { fixture, raw, lower } = await captured("export type Box={flag:boolean};export function write(box:Box,value:boolean):void { box.flag = value; }");
  const [use] = raw.memberUses;
  const assignment = raw.tree.statements.nodes[1].body.statements.nodes[0].expression;
  assert.deepEqual(use.occurrence, { module: raw.module, node: assignment.left.id });
  assert.deepEqual(use.receiver, { module: raw.module, node: assignment.left.expression.id });
  assert.equal(use.access, "write");
  assert.equal(use.read, null);
  assert.deepEqual(use.readDeclarations, []);
  assert.deepEqual(use.writeDeclarations, [use.selectedDeclaration]);
  assert.equal(use.writeDeclarations === use.arms[0].writeDeclarations, true);
  const write = raw.types.types[use.write];
  assert.equal(write.id, use.write);
  assert.equal(write.form.kind, "available");
  assert.deepEqual(raw.types.components[write.component].root, use.occurrence);
  const { checked, interner } = lower();
  const target = checked.tree.statements.nodes[1].body.statements.nodes[0].expression;
  const annotation = target.left.tsonic;
  assert.equal(annotation.role, "assignment-target");
  assert.equal(annotation.access, "write");
  assert.equal(target.tsonic.target === annotation.place, true);
  assert.deepEqual(annotation.place.value.base, { kind: "receiver", node: target.left.expression.id });
  assert.deepEqual(annotation.place.value.step, { kind: "member", key: annotation.origins.kind === "available"
    ? target.left.name.tsonic.key.value : assert.fail("the write has its actual qualified member key"), origins: annotation.origins.value });
  assert.deepEqual(annotation.place.value.read, { kind: "unavailable", reason: "not-provided", causes: [] });
  assert.deepEqual(fixture.types.readType(interner, annotation.place.value.write.value), { kind: "primitive", primitive: "bool" });

});

test("a declaration-only computed name never gains an executing property selection", async () => {
  const { raw, definitions } = await captured(
    "declare const names:{readonly key:unique symbol};export type Box={ [names.key]:boolean };\n");
  assert.equal(raw.memberUses.length, 0);
  const member = raw.tree.statements.nodes[1].type.members.nodes[0];
  const name = member.name;
  assert.equal(name.kind, "ComputedPropertyName");
  const key = raw.propertyNames.find(value => value.node.module === raw.module && value.node.node === name.id);
  assert.equal(key !== undefined, true);
  assert.equal(key.selected.kind, "available");
  assert.equal(key.selected.value.kind, "symbol");
  assert.equal(definitions.rows.some(row => row.node === member.id && row.kind === "PropertySignature"), true);
});

test("equal property spellings retain distinct actual selected declarations and reject crossed member arms", async () => {
  const { fixture, raw, definitions, lower } = await captured(
    "export type Left={flag:boolean};export type Right={flag:boolean};"
    + "export function readLeft(input:Left):boolean{return input.flag;}"
    + "export function readRight(input:Right):boolean{return input.flag;}\n");
  assert.equal(raw.memberUses.length, 2);
  const [left, right] = raw.memberUses;
  assert.notDeepEqual(left.occurrence, right.occurrence);
  assert.notDeepEqual(left.receiver, right.receiver);
  assert.notDeepEqual(left.selectedDeclaration, right.selectedDeclaration);
  const properties = raw.tree.statements.nodes.slice(0, 2).map(node => node.type.members.nodes[0]);
  const selectedDefinitions = properties.map(property => definitions.rows.find(row => row.node === property.id).definition);
  const { checked, interner } = lower();
  for (const [index, use] of raw.memberUses.entries()) {
    assert.deepEqual(use.selectedDeclaration, { module: raw.module, node: properties[index].id });
    const actual = checked.tree.statements.nodes[index + 2].body.statements.nodes[0].expression;
    assert.equal(actual.name.text, "flag");
    assert.deepEqual(actual.name.tsonic.key, { kind: "available", value: { kind: "text", value: "flag" } });
    assert.deepEqual(actual.tsonic.origins, { kind: "available", value: [{ kind: "declared", declaration: selectedDefinitions[index] }] });
  }
  assert.throws(() => lower({ ...raw, memberUses: [{ ...left, selectedDeclaration: right.selectedDeclaration }, right] }),
    /exact original declaration inventory/u);
  assert.throws(() => lower({ ...raw, memberUses: [{ ...left, arms: right.arms }, right] }),
    /actual selected member arm/u);
  assert.throws(() => lower({ ...raw, memberUses: [{ ...left, readDeclarations: right.readDeclarations }, right] }),
    /exact selected receiver declarations/u);
});
