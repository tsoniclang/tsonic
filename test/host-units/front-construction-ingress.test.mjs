import { bodySummaries, observeAnalysis } from "./fixtures/analysis-observations.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";
import { captureSingleModule, loadFrontFixture, lowerSingleCheckedModule } from "./fixtures/front/checked-module.mjs";

test("a checked object spread keeps each evaluated source, not a property from the merged result", async () => {
  const fixture = await loadFrontFixture();
  const { checked } = fixture.checkedModuleOf(`
    type Item = {count:number; label:string};
    export function copy(first:Item, second:Item):Item { return {...second, ...first}; }
  `);
  const routine = checked.tree.statements.nodes[1];
  const parts = routine.body.statements.nodes[0].expression.properties.nodes;
  assert.deepEqual(parts.map(part => [part.kind, part.expression.text]), [["SpreadAssignment", "second"], ["SpreadAssignment", "first"]]);
  for (const [position, formal] of [1, 0].entries()) {
    const part = parts[position];
    assert.equal(part.expression.parent, part.id);
    assert.deepEqual(part.tsonic.keys, ["count", "label"]);
    assert.deepEqual(part.expression.tsonic.resolution.local, routine.parameters.nodes[formal].tsonic.declaration.local);
    assert.equal(part.expression.tsonic.value.views.read.kind, "available");
  }
});

test("a shorthand has its own source property, contextual declaration and lexical value", async () => {
  const fixture = await loadFrontFixture();
  const { checked } = fixture.checkedModuleOf(`
    interface Left { count:number; }
    interface Right { count:number; }
    export function left(count:number):Left { return {count}; }
    export function right(count:number):Right { return {count}; }
    const count:number = 9;
    export function outer<count>():Left { return {count}; }
  `);
  const [left, right, first, second, variable, outer] = checked.tree.statements.nodes;
  const selections = [];
  for (const [owner, routine] of [[left, first], [right, second]]) {
    const property = routine.body.statements.nodes[0].expression.properties.nodes[0];
    assert.equal(property.kind, "ShorthandPropertyAssignment");
    assert.deepEqual(property.tsonic.key.value, { kind: "text", value: "count" });
    assert.deepEqual(property.tsonic.origins.value, [{ kind: "source-member", occurrence: { body: routine.tsonic.body, node: property.id } }]);
    const declared = owner.members.nodes[0].tsonic.declaration.definition;
    assert.deepEqual(property.tsonic.objectMember.value, [{ kind: "declared", declaration: declared }]);
    assert.equal(property.name.parent, property.id);
    assert.deepEqual(property.name.tsonic.resolution.local, routine.parameters.nodes[0].tsonic.declaration.local);
    selections.push(declared);
  }
  assert.notEqual(selections[0], selections[1]);
  const operand = outer.body.statements.nodes[0].expression.properties.nodes[0].name;
  const declaration = variable.declarationList.declarations.nodes[0].tsonic.declaration;
  assert.equal(declaration.kind, "definition");
  assert.deepEqual(operand.tsonic.resolution, { kind: "declarations", definitions: [declaration.definition] });
});

test("readonly spread preserves source property order and native types without borrowing readonly result slots", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = await nativeInt32Input(fixture, `
    type Item = { z:Native; a:number };
    type View<T> = { readonly [K in keyof T]:T[K] };
    export function first(value:View<Item>):Item { return {...value}; }
    export function second(value:View<Item>):Item { return {...value}; }
  `, true, ["first", "second"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [first, second] = module.tree.statements.nodes.slice(-2);
  assert.notEqual(first.tsonic.body, second.tsonic.body);
  const typeOf = type => fixture.types.readType(captured.value.types, type);
  for (const routine of [first, second]) {
    const literal = routine.body.statements.nodes[0].expression;
    const [spread] = literal.properties.nodes;
    assert.deepEqual(spread.tsonic.keys, ["z", "a"]);
    const source = typeOf(spread.expression.tsonic.value.views.read.value);
    const result = typeOf(literal.tsonic.value.views.read.value);
    for (const [key, primitive] of [["a","float64"], ["z","int32"]]) {
      const before = source.members.find(member => member.key.value === key);
      const after = result.members.find(member => member.key.value === key);
      assert.equal(before.write, null);
      assert.equal(typeOf(before.read).primitive, primitive);
      assert.equal(typeOf(after.read).primitive, primitive);
      assert.equal(after.write, after.read);
      assert.deepEqual(after.origins, [{ kind:"spread", owner:{ kind:"body", value:{ body:routine.tsonic.body, node:literal.id } }, key:after.key }]);
    }
  }
});

test("object methods retain their own body and the checked contextual declaration, not a same-signature peer", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    interface Data { value:boolean; }
    interface Left { read():boolean; }
    interface Right { read():boolean; value:boolean; }
    export function choose(flag:boolean):boolean {
      const left:Data & Left = { value:true, read():boolean {return this.value;} };
      const right:Right = { read():boolean {return this.value;}, value:false };
      const own = { read():boolean {return true;} };
      return flag ? left.read() : right.read();
    }
  `, ["choose"]);
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok", source.diagnostics[0]?.message);
  const module = source.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [data, left, right, choose] = module.tree.statements.nodes;
  const [leftSlot, rightSlot] = [left, right].map(row => row.members.nodes[0].tsonic.definition);
  assert.notEqual(leftSlot, rightSlot);
  const literals = choose.body.statements.nodes.slice(0, 3).map(row => row.declarationList.declarations.nodes[0].initializer);
  const bodies = new Set();
  for (const [index, literal] of literals.entries()) {
    const field = literal.properties.nodes.find(member => member.kind === "PropertyAssignment");
    if (index < 2) {
      const slot = index === 0 ? data.members.nodes[0] : right.members.nodes[1];
      assert.deepEqual(field.tsonic.objectMember, { kind: "available",
        value: [{ kind: "declared", declaration: slot.tsonic.declaration.definition }] });
      assert.deepEqual(field.tsonic.origins.value.map(origin => [origin.kind, origin.occurrence.node]), [["source-member", field.id]]);
    }
    const method = literal.properties.nodes.find(member => member.kind === "MethodDeclaration");
    const selected = [leftSlot, rightSlot][index];
    assert.deepEqual(method.tsonic.objectMember, { kind: "available",
      value: selected === undefined ? [] : [{ kind: "declared", declaration: selected }] });
    assert.notEqual(method.tsonic.definition, selected);
    assert.equal(module.bodies.find(body => body.body === method.tsonic.body)?.root === method.body, true);
    bodies.add(method.tsonic.body);
  }
  assert.equal(bodies.size, 3);
});

test("a contextual field selects its actual declared storage independently of equal-number source properties", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const source = `
    interface Data { wide:number; exact:Native; }
    export function run():Native {
      const item:Data = { exact:(9 as Native), wide:9 as number };
      return item.exact;
    }`;
  for (const registered of [true, false]) {
    const input = await nativeInt32Input(fixture, source, registered, ["run"]);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
    const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const [, data, run] = module.tree.statements.nodes;
    const object = run.body.statements.nodes[0].declarationList.declarations.nodes[0].initializer;
    const read = type => fixture.types.readType(captured.value.types, type);
    const shape = read(object.tsonic.value.views.read.value);
    for (const [index, field] of object.properties.nodes.entries()) {
      const contract = data.members.nodes[1 - index];
      const own = shape.members.find(member => member.origins.some(origin =>
        origin.kind === "source-member" && origin.occurrence.node === field.id));
      const retained = field.tsonic.objectMember.value;
      assert.deepEqual(retained, [{ kind: "declared", declaration: contract.tsonic.declaration.definition }]);
      const expected = registered && index === 0 ? "int32" : "float64";
      const operand = field.initializer.kind === "ParenthesizedExpression" ? field.initializer.expression : field.initializer;
      assert.equal(operand.kind, "AsExpression");
      assert.equal(own.key.value, field.name.text);
      for (const [role, actual] of Object.entries({ declared: contract.type.tsonic.type.value, initializer: operand.tsonic.views.read.value }))
        assert.deepEqual(read(actual), { kind: "primitive", primitive: expected }, field.name.text + ":" + role);
    }
  }
});

test("an object literal keeps the native arguments of its own written destination, not of its initializer", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = await nativeInt32Input(fixture, `
    interface Box<T> { value:T; }
    export function run(next:Native):Box<Native> {
      const exact:Box<Native> = { value:next };
      const wide:Box<number> = { value:next };
      return ({ value:next });
    }`, true, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [, box, run] = module.tree.statements.nodes;
  const [first, second, returned] = run.body.statements.nodes;
  const read = type => fixture.types.readType(captured.value.types, type);
  const cases = [first, second].map(statement => {
    const local = statement.declarationList.declarations.nodes[0];
    return [local.initializer, local.tsonic.declaredType.value];
  });
  cases.push([returned.expression.expression, run.type.tsonic.type.value]);
  for (const [index, [literal, destination]] of cases.entries()) {
    const { contextual, read: source } = literal.tsonic.value.views;
    assert.equal(read(source.value).kind, "shape");
    assert.equal(contextual.value, destination);
    const applied = read(destination);
    assert.equal(applied.definition, box.tsonic.definition);
    assert.deepEqual(applied.arguments.map(read), [{ kind: "primitive", primitive: index === 1 ? "float64" : "int32" }]);
  }
});

test("a fresh structural object allocates before either initializer and stores only after each normal call", async () => {
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const raw = analysisInput(fixture, "sdk-minimal", `
    type Pair = {early:number; late:boolean};
    function first():boolean {return true;}
    function second():number {return 1.5;}
    export function make():Pair {return {late:first(), early:second()};}
  `, ["make"]);
  for (const allocationFailure of ["abort", "observable"]) {
    const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, allocationFailure } } };
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const module = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const body = module.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";make]"));
    const object = body.tir.root.statements.nodes[0].expression;
    const initializers = object.properties.nodes.map(field => field.initializer.id);
    const operations = [];
    let receiver;
    let current = body.mir.entries[0].block;
    const visited = new Set();
    for (;;) {
      assert.ok(!visited.has(current));
      visited.add(current);
      const block = body.mir.blocks[current];
      for (const statement of block.statements) if (statement.kind === "initialize-property") {
        assert.equal(statement.receiver, receiver);
        assert.equal(statement.slot.kind, "property");
        operations.push(["store", statement.slot.name, statement.tir.node]);
      }
      const end = block.terminator;
      if (end.kind === "return") break;
      if (end.kind === "allocate-reference") {
        assert.equal(end.formation, "literal");
        assert.equal(end.unwind.kind, allocationFailure === "abort" ? "abort" : "escape");
        receiver = end.destination;
        operations.push(["allocate", end.tir.node]);
      } else if (end.kind === "call") operations.push(["call", end.tir.node]);
      else assert.equal(end.kind, "goto");
      current = end.kind === "goto" ? end.target : end.next;
    }
    assert.deepEqual(operations, [["allocate", object.id], ["call", initializers[0]], ["store", "late", initializers[0]],
      ["call", initializers[1]], ["store", "early", initializers[1]]]);
  }
});

test("authored allocation and both super branches retain exact construction placements and receiver", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { walkSyntaxTree } = await import("../../packages/host/dist/ir-hir/index.js");
  const source = `
    class Base { base:boolean = true; constructor(value:boolean = true) {} }
    class Inherited extends Base { inherited:boolean = false; }
    class Written extends Base {
      written:boolean = false;
      constructor(flag:boolean) {
        if (flag) { super(); } else { super(false); }
      }
    }
    export function implicit():Inherited { return new Inherited; }
    export function explicit(flag:boolean):Written { return new Written(flag); }
  `;
  for (const policy of ["before-base", "after-base"]) {
    const raw = analysisInput(fixture, "sdk-minimal", source, ["implicit", "explicit"]);
    const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, derivedFieldInitialization: policy } } };
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
    const checkedModule = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const [base, inherited, written] = checkedModule.tree.statements.nodes;
    const chapter = typed.value.modules.get(input.snapshot.entryPoint);
    const types = fixture.types.viewTypes(captured.value.types);
    const [baseField, baseConstructor] = base.members.nodes;
    const inheritedField = inherited.members.nodes[0];
    const [writtenField, writtenConstructor] = written.members.nodes;
    const selected = chapter.bodies.filter(body => body.bindings.kind === "instantiated" && body.root.kind === "Block");
    const allocations = selected.flatMap(body => {
      const statement = body.root.statements.nodes[0];
      return statement?.kind === "ReturnStatement" && statement.expression?.kind === "NewExpression"
        ? [{ body, node: statement.expression }] : [];
    });
    assert.equal(allocations.length, 2);
    const checked = (member, node) => ({ owner: member.tsonic.declaration.definition, node: node.id });
    const roles = plan => plan.steps.map(step => step.kind === "initialize-field" ? step.declaration : step.execution.provided);
    const ordered = (outer, provided) => policy === "before-base" ? [outer, checked(baseField, baseField), provided]
      : [checked(baseField, baseField), provided, outer];
    const implicit = allocations.find(row => row.node.arguments === null);
    const explicit = allocations.find(row => row.node.arguments !== null);
    assert.ok(implicit && explicit);
    const implicitPlan = implicit.node.tsonic.classConstruction;
    const explicitPlan = explicit.node.tsonic.classConstruction;
    assert.equal(implicitPlan.receiver.declaration.owner, inherited.tsonic.definition);
    assert.equal(explicitPlan.receiver.declaration.owner, written.tsonic.definition);
    assert.equal(implicitPlan.decision.execution.kind, "allocation");
    assert.deepEqual(roles(implicitPlan), ordered(checked(inheritedField, inheritedField), 0));
    assert.deepEqual(roles(explicitPlan), [1]);
    assert.equal(implicitPlan.arguments[0].value.instance.body, baseConstructor.parameters.nodes[0].tsonic.initializer);
    const ctor = selected.find(body => body.body === writtenConstructor.tsonic.body);
    assert.ok(ctor);
    const branch = ctor.root.statements.nodes[0];
    const superCalls = [branch.thenStatement, branch.elseStatement].map(block => block.statements.nodes[0].expression);
    for (const [provided, node] of superCalls.entries()) {
      const plan = node.tsonic.classConstruction;
      assert.equal(plan.receiver.storage, ctor.classReceiver.storage);
      assert.deepEqual(plan.receiver.declaration, ctor.classReceiver.declaration);
      assert.equal(node.expression.tsonic.role, "super");
      assert.equal(plan.decision.execution.kind, "base-initialization");
      assert.deepEqual(roles(plan), ordered(checked(writtenField, writtenField), provided));
      assert.deepEqual(types.terms[plan.decision.execution.completion], { kind: "intrinsic", intrinsic: "void" });
    }
  }
});

test("generic super verifies the exact bound images of one authored base and offer", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { accountFailure, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Base<T> { constructor(value:T) {} }
    class Derived<T> extends Base<T> { constructor(value:T) { super(value); } }
    export function first(value:boolean):Derived<boolean> { return new Derived<boolean>(value); }
    export function second(value:string):Derived<string> { return new Derived<string>(value); }
  `, ["first", "second"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const checkedModule = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const constructor = checkedModule.tree.statements.nodes[1].members.nodes[0];
  const chapter = typed.value.modules.get(input.snapshot.entryPoint);
  const source = constructor.body.statements.nodes[0].expression;
  const implementations = chapter.bodies.filter(body => body.body === constructor.tsonic.body && body.bindings.kind === "instantiated");
  const open = implementations.filter(body => typed.value.declarationCodeOf(body) !== null);
  assert.equal(open.length, 1);
  assert.equal(open[0].bindings.bindings.classBindings[0].kind, "rigid");
  const rows = implementations.filter(body => typed.value.declarationCodeOf(body) === null)
    .map(body => ({ body, node: body.root.statements.nodes[0].expression }));
  assert.equal(rows.length, 2);
  const [first, second] = rows;
  const left = first.node.tsonic.classConstruction.decision;
  const right = second.node.tsonic.classConstruction.decision;
  assert.deepEqual(left.selection.targetClass, right.selection.targetClass);
  assert.notEqual(left.selection.instance, right.selection.instance);
  assert.notEqual(left.appliedSignature, right.appliedSignature);
  assert.notEqual(left.selection.instance, source.tsonic.application.value.selection.instance);
});

test("actual generic construction syntax distinguishes absent arguments from authored empty parentheses", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Pair<Left, Right> {}
    export function absent(): Pair<boolean, string> { return new Pair<boolean, string>; }
    export function empty(): Pair<boolean, string> { return new Pair<boolean, string>(); }
  `, ["absent", "empty"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const chapter = typed.value.modules.get(input.snapshot.entryPoint);
  const spellings = new Set();
  for (const body of chapter.bodies) {
    if (body.bindings.kind !== "instantiated" || body.root.kind !== "Block") continue;
    const expression = body.root.statements.nodes[0]?.expression;
    if (expression?.kind !== "NewExpression") continue;
    assert.equal(expression.typeArguments.nodes.length, 2);
    assert.equal(expression.tsonic.classConstruction.decision.target.kind, "implicit");
    assert.equal(expression.tsonic.classConstruction.arguments.length, 0);
    spellings.add(expression.arguments === null ? "absent" : "empty");
  }
  assert.deepEqual(spellings, new Set(["absent", "empty"]));
});

test("public implicit construction allocates one reference with its exact native failure and returned origin", async () => {
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  for (const allocationFailure of ["abort", "observable"]) {
    const raw = analysisInput(fixture, "sdk-minimal", `
      class Base {}
      class Derived extends Base {}
      export function make():Derived { return new Derived; }
    `, ["make"]);
    const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, allocationFailure } } };
    const { result, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const { index, modules } = result.value;
    const module = modules.find(row => row.module === input.snapshot.entryPoint);
    const selected = module.bodies.find(row => row.kind === "selected" && row.tir.root.kind === "Block"
      && row.tir.root.statements.nodes[0]?.expression?.kind === "NewExpression");
    assert.ok(selected);
    const expression = selected.tir.root.statements.nodes[0].expression;
    const plan = expression.tsonic.classConstruction;
    assert.equal(plan.steps.length, 0);
    assert.equal(expression.arguments, null);
    const allocations = selected.mir.blocks.map(block => block.terminator).filter(row => row.kind === "allocate-reference");
    assert.equal(allocations.length, 1);
    const [allocation] = allocations;
    assert.deepEqual(allocation.tir, { body: selected.instance.body, node: expression.id });
    assert.equal(allocation.unwind.kind, allocationFailure === "abort" ? "abort" : "escape");
    assert.equal(selected.mir.places[allocation.destination].storage, plan.receiver.storage);
    assert.deepEqual(selected.mir.blocks[allocation.next].terminator.value, { kind: "place", place: allocation.destination });
    const [facts] = bodySummaries(resultSummaries, selected.instance);
    const producers = facts.arena.producers.filter(row => row.kind === "allocation");
    assert.equal(producers.length, 1);
    assert.deepEqual(producers[0].at, { kind: "node", node: { kind: "body", value: allocation.tir } });
    const summary = resultSummaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === selected.instance.body);
    assert.ok(summary.returns);
    assert.equal(summary.unwinds, allocationFailure === "observable");
    const returned = summary.arena.origins[summary.result];
    assert.equal(returned.kind, "complete");
    assert.equal(returned.includesAbsence, false);
    assert.equal(returned.producers.length, 1);
    const producer = summary.arena.producers[summary.arena.boundProducers[returned.producers[0]].producer];
    assert.deepEqual(producer.at, producers[0].at);
  }
});

test("placed class reference results distinguish fresh, borrowed and mixed origins", async () => {
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { instanceKey } = await import("../../packages/host/dist/ir-types/index.js");
  const { checkActualBodyRoundCuts } = await import("./fixtures/body-round-cuts.mjs");
  const reached = await checkActualBodyRoundCuts(async () => {
    const cases = [
      ["fresh", "", "new Cell()", ["created-call-result"]],
      ["borrowed", "", "other", ["parameter"]],
      ["mixed", "function choose(other:Cell, fresh:boolean):Cell { if (fresh) return new Cell(); return other; }",
        "choose(other, fresh)", ["created-call-result", "parameter"]],
    ];
    for (const [name, declaration, expression, expected] of cases) {
      const input = analysisInput(fixture, "sdk-minimal", `
        class Cell {}
        ${declaration}
        export function run_${name}(other:Cell, fresh:boolean):Cell {
          const result:Cell = ${expression};
          return result;
        }
      `, [`run_${name}`]);
      const { result, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
      assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
      const { index, modules } = result.value;
      const module = modules.find(row => row.module === input.snapshot.entryPoint);
      const selected = module.bodies.filter(row => row.kind === "selected");
      const caller = selected.find(row => row.tir.root.kind === "Block"
        && row.tir.root.statements.nodes[0]?.kind === "VariableStatement");
      assert.ok(caller, name);
      const block = caller.mir.blocks.find(row => row.terminator.kind === "call" && row.terminator.callee.kind === "body");
      assert.ok(block, name);
      const call = block.terminator;
      const initializer = selected.find(row => instanceKey(row.instance) === instanceKey(call.callee.instance));
      assert.ok(initializer, name);
      assert.equal(initializer.tir.root.kind, name === "fresh" ? "NewExpression" : name === "borrowed" ? "Identifier" : "CallExpression");
      assert.equal(caller.mir.blocks.some(row => row.terminator.kind === "allocate-reference"), false);
      assert.equal(initializer.mir.blocks.filter(row => row.terminator.kind === "allocate-reference").length, name === "fresh" ? 1 : 0);
      const projected = (arena, origins) => arena.origins[origins].producers
        .map(bound => arena.producers[arena.boundProducers[bound].producer]);
      assert.notEqual(call.destination, null);
      const summary = resultSummaries.find(row => row.key.kind === "body"
        && instanceKey(row.key.execution.instance) === instanceKey(caller.instance));
      const returned = projected(summary.arena, summary.result);
      assert.deepEqual(returned.map(row => row.kind).sort(), expected, name);
      const created = returned.find(row => row.kind === "created-call-result");
      if (name !== "borrowed") {
        assert.deepEqual(created.at, call.tir);
        assert.deepEqual(created.callee, { kind: "direct", definition: initializer.tir.owner });
      } else assert.equal(summary.arena.producers.some(row => row.kind === "created-call-result"), false);
    }
  }, ({ tir }) => tir.root.kind === "Block" && tir.root.statements.nodes[0]?.kind === "VariableStatement");
  assert.equal(reached.length, 3);
});

test("written construction and super apply the exact provided entry on one physical receiver", async () => {
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { instanceKey } = await import("../../packages/host/dist/ir-types/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Base { constructor(value:boolean = true) {} }
    class Derived extends Base { constructor(value:boolean) { super(value); } }
    export function supplied():Derived { return new Derived(false); }
    export function omitted():Base { return new Base(); }
  `, ["supplied", "omitted"]);
  const { result, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const { index, modules } = result.value;
  const module = modules.find(row => row.module === input.snapshot.entryPoint);
  const selected = module.bodies.filter(row => row.kind === "selected");
  const bodyOf = instance => selected.find(row => instanceKey(row.instance) === instanceKey(instance));
  const checkCall = (row, expression, provided) => {
    const [block] = row.mir.blocks.filter(block => block.terminator.kind === "call"
      && block.terminator.callee.kind === "construction" && block.terminator.tir.node === expression.id);
    assert.ok(block);
    const call = block.terminator;
    const plan = expression.tsonic.classConstruction;
    assert.deepEqual(call.callee.execution, plan.steps[call.callee.placement].execution);
    assert.equal(call.callee.execution.provided, provided);
    assert.equal(call.receiver.kind, "place");
    assert.equal(call.arguments.length, 1);
    assert.equal(call.arguments[0].kind, provided === 0 ? "omitted" : "value");
    assert.equal(call.destination, null);
    return { block, call, target: bodyOf(call.callee.execution.instance) };
  };
  const roots = selected.filter(row => row.tir.root.kind === "Block"
    && row.tir.root.statements.nodes[0]?.expression?.kind === "NewExpression");
  assert.equal(roots.length, 2);
  const [omitted, supplied] = roots.toSorted((left, right) =>
    left.tir.root.statements.nodes[0].expression.arguments.nodes.length - right.tir.root.statements.nodes[0].expression.arguments.nodes.length);
  for (const [provided, row] of [omitted, supplied].entries()) {
    const expression = row.tir.root.statements.nodes[0].expression;
    const verified = checkCall(row, expression, provided);
    const [allocation] = row.mir.blocks.filter(block => block.terminator.kind === "allocate-reference");
    assert.equal(allocation.terminator.destination, verified.call.receiver.place);
    assert.equal(allocation.terminator.next, verified.block.id);
    assert.deepEqual(row.mir.blocks[verified.call.next].terminator.value, verified.call.receiver);
    const [summary] = bodySummaries(resultSummaries, row.instance);
    const origins = summary.arena.origins[summary.result];
    assert.equal(origins.producers.length, 1);
    const bound = summary.arena.boundProducers[origins.producers[0]];
    assert.equal(summary.arena.producers[bound.producer].kind, "allocation");
    if (provided === 0) {
      const entry = verified.target.mir.entries.find(entry => entry.provided === 0);
      const initializer = verified.target.mir.blocks[entry.block].terminator;
      assert.equal(initializer.kind, "call");
      assert.equal(initializer.callee.kind, "body");
      assert.equal(initializer.callee.instance.body, verified.target.tir.params[0].tsonic.initializer);
      assert.equal(verified.target.mir.locals[verified.target.mir.places[initializer.receiver.place].base.local].role.kind, "receiver");
    } else {
      const base = verified.target.tir.root.statements.nodes[0].expression;
      const initialized = checkCall(verified.target, base, 1);
      assert.equal(verified.target.mir.blocks.some(block => block.terminator.kind === "allocate-reference"), false);
      assert.equal(verified.target.mir.locals[verified.target.mir.places[initialized.call.receiver.place].base.local].role.kind, "receiver");
      assert.deepEqual(initialized.target.instance, bodyOf(checkCall(omitted,
        omitted.tir.root.statements.nodes[0].expression, 0).call.callee.execution.instance).instance);
    }
  }
});

test("instance field placement uses the exact ready result and selected base order on one receiver", async () => {
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { instanceKey } = await import("../../packages/host/dist/ir-types/index.js");
  for (const derivedFieldInitialization of ["before-base", "after-base"]) {
    const raw = analysisInput(fixture, "sdk-minimal", `
      class Base { base:boolean = false; constructor(flag:boolean) {} }
      class Derived extends Base { own = true; constructor(flag:boolean) { super(flag); } }
      export function make(): Derived { return new Derived(false); }
    `, ["make"]);
    const snapshot = { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, derivedFieldInitialization } };
    const input = { ...raw, snapshot };
    const { result, summaries: resultSummaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const { index, modules } = result.value;
    const module = modules.find(row => row.module === snapshot.entryPoint);
    const bodyOf = instance => module.bodies.find(row => row.kind === "selected" && instanceKey(row.instance) === instanceKey(instance));
    const caller = module.bodies.find(row => row.kind === "selected" && row.tir.root.kind === "Block"
      && row.tir.root.statements.nodes[0]?.expression?.kind === "NewExpression");
    const outer = caller.mir.blocks.find(block => block.terminator.kind === "call" && block.terminator.callee.kind === "construction").terminator;
    const derived = bodyOf(outer.callee.execution.instance);
    const [baseClass, derivedClass] = module.tree.root.statements.nodes.map(row => row.node);
    const order = derivedFieldInitialization === "before-base" ? [derivedClass, baseClass, null] : [baseClass, null, derivedClass];
    assert.equal(derived.mir.blocks.some(block => block.terminator.kind === "allocate-reference"), false);
    const baseCall = derived.tir.root.statements.nodes[0].expression;
    const [facts] = bodySummaries(resultSummaries, derived.instance);
    let block = derived.mir.blocks.find(block => block.terminator.kind === "call" && block.terminator.callee.kind === "construction"
      && block.terminator.callee.placement === 0);
    let physical = null;
    let firstField;
    for (const [placement, owner] of order.entries()) {
      const { terminator } = block;
      assert.equal(terminator.callee.kind, "construction");
      assert.equal(terminator.callee.placement, placement);
      assert.equal(terminator.tir.node, baseCall.id);
      assert.equal(terminator.receiver.kind, "place");
      physical ??= terminator.receiver.place;
      assert.equal(terminator.receiver.place, physical);
      const bound = bodyOf(terminator.callee.execution.instance);
      if (owner === null) {
        assert.equal(terminator.destination, null);
        assert.equal(terminator.callee.execution.provided, 1);
      } else {
        const field = owner.members.nodes.find(member => member.kind === "PropertyDeclaration");
        const destination = derived.mir.places[terminator.destination];
        firstField ??= { destination, owner };
        assert.deepEqual(destination.base, { kind: "place", place: physical, tir: terminator.tir,
          projection: { kind: "initialization-field", field: { owner: field.tsonic.definition, node: field.id }, placement } });
        assert.equal(destination.storage, bound.tir.completion);
        const type = index.types.terms[destination.storage];
        if (owner === derivedClass) assert.deepEqual(type.value, { kind: "boolean", value: true });
        else assert.deepEqual(type, { kind: "primitive", primitive: "bool" });
        assert.equal(terminator.callee.execution.provided, 0);
      }
      block = derived.mir.blocks[terminator.next];
    }
    assert.equal(block.terminator.kind, "return");
    const returned = resultSummaries.find(row => row.key.kind === "body" && instanceKey(row.key.execution.instance) === instanceKey(caller.instance));
    const returnedFields = returned.completionCells.map(row => {
      const member = returned.arena.projections[row.path].projection.member;
      const source = returned.arena.cells[row.cell].occurrence.source;
      assert.equal(source.kind, "application");
      assert.equal(returned.contentsOnReturn.some(value => value.target === row.cell), true);
      return member.decision.key.value;
    });
    assert.deepEqual(returnedFields.sort(), ["base", "own"]);
  }
});

test("a caller can use two independent bindings of the same instance field initializer", async () => {
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { instanceKey } = await import("../../packages/host/dist/ir-types/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Cell<T> { flag:boolean = true; }
    export function make(flag:boolean):boolean {
      if (flag) { new Cell<boolean>(); } else { new Cell<string>(); }
      return flag;
    }
  `, ["make"]);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const module = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const selected = module.bodies.filter(row => row.kind === "selected");
  const caller = selected.find(row => row.mir.blocks.filter(block => block.terminator.kind === "allocate-reference").length === 2);
  const calls = caller.mir.blocks.map(block => block.terminator).filter(call => call.kind === "call" && call.callee.kind === "construction");
  assert.equal(calls.length, 2);
  const [first, second] = calls.map(call => call.callee.execution.instance);
  assert.equal(first.body, second.body);
  assert.notEqual(instanceKey(first), instanceKey(second));
  const slots = calls.map(call => {
    const typed = selected.find(row => instanceKey(row.instance) === instanceKey(call.callee.execution.instance)).tir;
    const place = caller.mir.places[call.destination];
    assert.equal(place.storage, typed.completion);
    assert.equal(caller.mir.places[call.receiver.place].storage, typed.classReceiver.storage);
    return place;
  });
  assert.equal(slots[0].storage, slots[1].storage);
  assert.notEqual(slots[0].base.place, slots[1].base.place);
  assert.deepEqual(slots[0].base.projection.field, slots[1].base.projection.field);
});

test("specialized field access borrows only its own independently projected member inventory", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { instanceKey } = await import("../../packages/host/dist/ir-types/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Cell<T> { first:boolean = true; next:boolean = this.first; }
    export function left():Cell<boolean> { return new Cell<boolean>(); }
    export function right():Cell<string> { return new Cell<string>(); }
  `, ["left", "right"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const rows = typed.value.modules.get(input.snapshot.entryPoint).bodies.filter(body => body.root.kind === "PropertyAccessExpression");
  const template = rows.find(body => body.bindings.kind === "parametric");
  const open = rows.filter(body => typed.value.declarationCodeOf(body) !== null);
  assert.equal(open.length, 1);
  assert.equal(open[0].bindings.bindings.classBindings[0].kind, "rigid");
  assert.equal(typed.value.required.entriesByInstance.has(instanceKey({ body: open[0].body, bindings: open[0].bindings })), false);
  const bound = rows.filter(body => body.bindings.kind === "instantiated" && typed.value.declarationCodeOf(body) === null);
  assert.equal(bound.length, 2);
  assert.ok(bound.every(body => body.body === template.body));
  const selection = body => body.root.tsonic.selection.decision.decision;
  const original = selection(template);
  const types = fixture.types.viewTypes(captured.value.types);
  assert.equal(types.terms[template.classReceiver.storage].kind, "self");
  assert.notEqual(bound[0].classReceiver.storage, bound[1].classReceiver.storage);
  for (const body of bound) {
    const selected = selection(body);
    assert.equal(selected.primary, original.primary);
    assert.equal(selected.bindings.selfBindings.at(-1).type, body.classReceiver.storage);
  }

});

test("an inherited parameter property uses the actual applied base without rebasing its receiver", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
  const { publishHostProgram } = await import("../../packages/host/dist/pipeline/publication.js");
  const { accountFailure, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { InvocationAccount } = await import("../../packages/host/dist/dataflow/account.js");
  const { instanceKey } = await import("../../packages/host/dist/ir-types/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Base<T> { constructor(public stored: T) {} }
    class Mid<U> extends Base<U> { constructor(value: U) { super(value); } }
    class Leaf<V> extends Mid<V> { constructor(value: V) { super(value); } }
    export function first(flag: boolean): boolean { const receiver = new Leaf(flag); return receiver.stored; }
    export function second(value: number): number { const receiver = new Leaf(value); return receiver.stored; }
  `, ["first", "second"]);
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok", source.diagnostics[0]?.message);
  const checked = source.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [baseClass, , leafClass] = checked.tree.statements.nodes;
  const baseSlot = leafClass.heritageClauses.nodes[0];
  const suppliedBase = {
    admit: () => null, check: () => null, invalid: reason => reason, root: () => "root",
    base: (clause, operand) => clause === baseSlot && operand === baseSlot.types.nodes[0] ? "actual" : "crossed",
  };
  assert.equal(fixture.hir.checkedClassBaseSourceOf(leafClass, suppliedBase), "actual");
  const duplicate = { ...baseSlot, get types() { assert.fail("a second extends clause must not open its operand"); } };
  const crossedClass = { ...leafClass, heritageClauses: { ...leafClass.heritageClauses, nodes: [baseSlot, duplicate] } };
  assert.equal(fixture.hir.checkedClassBaseSourceOf(crossedClass, suppliedBase), "base");
  const constructor = baseClass.members.nodes.find(member => member.kind === "Constructor");
  const property = constructor.parameters.nodes[0];
  const checkedBody = checked.bodies.find(body => body.body === constructor.tsonic.body);
  const fieldDefinition = checkedBody.locals[property.tsonic.declaration.local.local].declaration.value.owner;
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, source.value, account);
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const typedChapter = typed.value.modules.get(input.snapshot.entryPoint);
  const types = fixture.types.viewTypes(source.value.types);
  const [first, second] = ["first", "second"].map(name => {
    const body = typedChapter.bodies.find(row => row.bindings.kind === "instantiated" && row.owner.endsWith(`;${name}]`));
    const access = body.root.statements.nodes.at(-1).expression;
    const selected = access.tsonic.selection.decision.decision;
    assert.equal(selected.primary, fieldDefinition);
    const binding = selected.bindings.classBindings[0];
    const receiver = types.terms[access.expression.tsonic.convertedType];
    assert.equal(receiver.definition, leafClass.tsonic.definition);
    assert.equal(binding.type, receiver.arguments[0]);
    return { body, binding };
  });
  assert.notEqual(first.binding.type, second.binding.type);
  const analysis = analyzeTypedSource(input, typed.value, account);
  assert.equal(analysis.kind, "ok", analysis.diagnostics[0]?.message);
  const published = publishHostProgram(input, typed.value, analysis.value, account);
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
  const chapter = published.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const finalBody = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner === first.body.owner);
  const field = finalBody.mir.places.find(place => place.base.kind === "place" && place.base.projection.kind === "field");
  const physicalReceiver = finalBody.mir.places[field.base.place];
  const physicalType = published.value.index.types.terms[physicalReceiver.storage];
  assert.equal(physicalType.definition, leafClass.tsonic.definition);
  assert.equal(field.base.projection.member.decision.primary, fieldDefinition);
});

test("a non-returning instance field initializer does not store or activate later fields", async () => {
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { instanceKey } = await import("../../packages/host/dist/ir-types/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    function fail():boolean { throw true; }
    class C { first:boolean = fail(); later:boolean = true; }
    export function run():C { return new C(); }
  `, ["run"]);
  const { result: answer, summaries: answerSummaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(answer.kind, "ok", answer.diagnostics[0]?.message);
  const { index, modules } = answer.value;
  const module = modules.find(row => row.module === input.snapshot.entryPoint);
  const caller = module.bodies.find(row => row.kind === "selected" && row.tir.root.kind === "Block"
    && row.tir.root.statements.nodes[0]?.expression?.kind === "NewExpression");
  assert.ok(caller);
  const expression = caller.tir.root.statements.nodes[0].expression;
  const steps = expression.tsonic.classConstruction.steps;
  assert.equal(steps.length, 2);
  const first = caller.mir.blocks.find(block => block.terminator.kind === "call"
    && block.terminator.callee.kind === "construction" && block.terminator.callee.placement === 0);
  assert.deepEqual(first.terminator.callee.execution.instance, steps[0].initializer);
  const failed = answerSummaries.find(row => row.key.kind === "body"
    && instanceKey(row.key.execution.instance) === instanceKey(steps[0].initializer));
  assert.equal(failed.returns, false);
  assert.equal(failed.unwinds, true);
  assert.notEqual(steps[0].initializer.body, steps[1].initializer.body);
  const summary = answerSummaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === caller.instance.body);
  assert.equal(summary.returns, false);
  assert.equal(summary.unwinds, true);
});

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

test("placed local initializers use the actual enclosing class receiver", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { lowerToMir } = await import("../../packages/host/dist/lower-mir/index.js");
  const { instanceKey } = await import("../../packages/host/dist/ir-types/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box {
      flag:boolean = true;
      constructor() {
        const first = this.flag;
        const second = this.flag;
        first; second;
      }
    }
    export function run():boolean { new Box(); return true; }
  `, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const { checked } = captured.value;
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const reader = typed.value.modules.get(input.snapshot.entryPoint);
  const selected = reader.bodies.filter(body => body.bindings.kind === "instantiated");
  const types = fixture.types.viewTypes(captured.value.types);
  const constructor = selected.find(body => types.signatures[body.signature].kind === "construct");
  assert.ok(constructor);
  const actual = checked.bodies.get(constructor.body);
  const placed = actual.root.statements.nodes.slice(0, 2).map(statement => {
    const declaration = statement.declarationList.declarations.nodes[0];
    return checked.bodies.get(declaration.tsonic.initializer);
  });
  const itemOf = definition => checked.nodeOf(checked.declarationSourceOf(definition));
  const ownerOf = (body, admit = () => true) => fixture.hir.checkedClassReceiverOwnerOf(body, constructor.classReceiver.declaration.owner, itemOf, admit);
  assert.equal(ownerOf(placed[0]).owner === itemOf(constructor.classReceiver.declaration.owner), true);
  assert.equal(ownerOf(placed[0]).role, "local-initializer");
  assert.equal(ownerOf(placed[0]).member, constructor.owner);
  assert.equal(ownerOf({ ...placed[0], root: placed[1].root }), false);
  assert.equal(ownerOf(placed[0], () => false), null);
  const bodyOf = instance => typed.value.bodies.get(instanceKey(instance)) ?? null;
  const internal = placed.map(source => {
    const body = selected.find(row => row.body === source.body);
    assert.deepEqual(body.classReceiver, { ...constructor.classReceiver, role: "local-initializer", member: constructor.owner });
    assert.equal(body.params.length, 0);
    return { instance: { body: body.body, bindings: body.bindings }, captures: body.captures,
      signature: body.signature, classReceiver: body.classReceiver };
  });
  const completionSelector = types.terms.findIndex(term => term.kind === "primitive" && term.primitive === "int32");
  const exceptionStorage = types.terms.findIndex(term => term.kind === "intrinsic" && term.intrinsic === "unknown");
  const lowered = lowerToMir({ defs: { completionSelector, exceptionStorage }, typeOf: id => types.terms[id],
    signatureOf: id => types.signatures[id], limits: input.limits.lowering,
    fieldInitializerOf: () => assert.fail("this constructor's local read needs no allocation or field placement"),
    unit: { request: { query: "lowerMir", key: constructor.body }, position: { kind: "result" } } }, constructor, internal, [0]);
  assert.equal(lowered.kind, "ok");
  const mir = lowered.value;
  const calls = mir.blocks.filter(({ terminator }) => terminator.kind === "call" && terminator.callee.kind === "body");
  assert.deepEqual(calls.map(row => row.terminator.callee.instance.body), placed.map(body => body.body));
  for (const { terminator } of calls) {
    assert.equal(terminator.receiver.kind, "place");
    const root = mir.places[terminator.receiver.place].base;
    assert.equal(root.kind, "local");
    assert.equal(mir.locals[root.local].role.kind, "receiver");
  }

});

test("a specialized class body lowers its physical receiver without an authored formal or allocation", async () => {
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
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
  const reader = typed.value.modules.get(input.snapshot.entryPoint);
  const compiled = analyzeHostProgram(input);
  assert.equal(compiled.kind, "ok", JSON.stringify(compiled.diagnostics));
  const { index, modules } = compiled.value;
  const module = modules.find(row => row.module === input.snapshot.entryPoint);
  const [box, other] = module.tree.root.statements.nodes.map(row => row.node);
  const declaration = { owner: box.tsonic.definition, node: box.id };
  const nominal = index.types.terms.findIndex(type => type.kind === "declared" && type.facet === "instance"
    && type.definition === declaration.owner);
  assert.ok(nominal >= 0);
  for (const member of box.members.nodes.filter(node => node.kind === "Constructor" || node.kind === "MethodDeclaration")) {
    const id = member.tsonic.template.body;
    const source = module.bodies.find(row => row.kind === "template" && row.tir.body === id).tir;
    const admitted = reader.bodies.find(row => row.body === id && row.bindings.kind === "parametric");
    assert.deepEqual(source.classReceiver, admitted.classReceiver);
    assert.notEqual(source.classReceiver.declaration.owner, other.tsonic.definition);
    assert.deepEqual(source.classReceiver.declaration, declaration);
    assert.deepEqual(index.types.terms[source.classReceiver.storage], { kind: "self", owner: declaration.owner });
    assert.equal(index.types.signatures[source.signature].receiver, null);
    if (member.kind === "Constructor") {
      assert.deepEqual(index.types.terms[source.completion], { kind: "intrinsic", intrinsic: "void" });
      assert.equal(index.types.signatures[source.signature].result, nominal);
    }

    assert.equal(source.params.length, member.parameters.nodes.length);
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
});

test("Checked heritage retains each actual base declaration and native application", async () => {
  const fixture = await loadFrontFixture();
  const { checked } = fixture.checkedModuleOf(`
    class Base<T> { value?: T; }
    class Other<T> { value?: T; }
    class Actual extends Base<boolean> {}
    class Peer extends Other<boolean> {}
    class OtherApplication extends Base<string> {}
  `);
  const [base, other, actual, peer, applied] = checked.tree.statements.nodes;
  const selection = node => node.heritageClauses.nodes[0].types.nodes[0].tsonic;
  assert.deepEqual(selection(actual).declarations.value, [base.tsonic.definition]);
  assert.deepEqual(selection(peer).declarations.value, [other.tsonic.definition]);
  assert.deepEqual(selection(applied).declarations.value, [base.tsonic.definition]);
  assert.notDeepEqual(selection(actual).type, selection(applied).type);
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
      parts: [], contextual: [] }, unit, source.checked.cuts);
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
  assert.equal(receiver.kind, "declared");
  const description = raw.types.classDescriptions.find(row => row.facet === "instance"
    && row.owner.node === receiver.declaration.node && row.owner.module === receiver.declaration.module);
  const template = raw.types.types[description.template];
  assert.equal(description.owner.node, box.id);
  const inventory = raw.types.members[template.form.value.inventory];
  assert.equal(inventory.component, template.component);
  assert.deepEqual(inventory.members.map(row => row.name), ["selected"]);
});

test("a parameter property keeps the actual constructor formal through independent Typed transport", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { lowerToMir } = await import("../../packages/host/dist/lower-mir/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { constructor(public flag: boolean, ordinary: boolean) {} }
    class Child extends Box {
      constructor(public saved: boolean, ordinary: boolean) { super(saved, ordinary); }
    }
    export function build(flag: boolean) { new Child(flag, flag); }
  `, ["build"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [owner, derived] = module.tree.statements.nodes;
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const reader = typed.value.modules.get(input.snapshot.entryPoint);
  for (const [declaration, placement] of [[owner, "entry"], [derived, "after-base"]]) {
    const [constructor] = declaration.members.nodes;
    const constructorBodies = reader.bodies.filter(body => body.body === constructor.tsonic.body);
    assert.deepEqual(constructorBodies.map(body => body.bindings.kind).sort(), ["instantiated", "parametric"]);
    for (const body of constructorBodies) {
      const [property, ordinary] = body.params;
      assert.deepEqual(body.params.map(formal => formal.id), constructor.parameters.nodes.map(formal => formal.id));
      assert.equal(property.tsonic.receiverField, placement);
      assert.equal(ordinary.tsonic.receiverField, undefined);
      if (body.bindings.kind !== "instantiated") continue;
      const types = fixture.types.viewTypes(captured.value.types);
      const completionSelector = types.terms.findIndex(type => type.kind === "primitive" && type.primitive === "int32");
      const exceptionStorage = types.terms.findIndex(type => type.kind === "intrinsic" && type.intrinsic === "unknown");
      const lowered = lowerToMir({
        defs: { completionSelector, exceptionStorage }, limits: input.limits.lowering, typeOf: index => types.terms[index],
        signatureOf: index => types.signatures[index], fieldInitializerOf: () => assert.fail("There is no separately placed initializer."),
        unit: { request: { query: "lowerMir", key: body.body }, position: { kind: "result" } },
      }, body, [], [2]);
      assert.equal(lowered.kind, "ok", JSON.stringify(lowered.diagnostics));
      const mir = lowered.value;
      const block = placement === "entry" ? mir.blocks[0]
        : mir.blocks[mir.blocks.find(block => block.terminator.kind === "call" && block.terminator.callee.kind === "construction").terminator.next];
      const action = block.statements[0];
      assert.equal(action.kind, "assign");
      assert.equal(action.tir.node, property.id);
      const base = mir.places[action.place].base;
      assert.deepEqual(base.projection, { kind: "initialization-field", placement: "formal",
        field: { owner: property.tsonic.declaration, node: property.id } });
      assert.equal(mir.locals[mir.places[base.place].base.local].role.kind, "receiver");
      const held = mir.locals[mir.places[action.value.operand.place].base.local].source;
      assert.deepEqual(held, property.tsonic.local);
    }
  }
  const program = analyzeHostProgram(input);
  assert.equal(program.kind, "ok", JSON.stringify(program.diagnostics));
  const chapter = program.value.modules.find(row => row.module === module.module);
  for (const [declaration, placement] of [[owner, "entry"], [derived, "after-base"]]) {
    const [constructor] = declaration.members.nodes;
    const row = chapter.bodies.find(row => row.kind === "selected" && row.instance.body === constructor.tsonic.body);
    const [property] = row.tir.params;
    const store = row.mir.blocks.flatMap(block => block.statements).find(statement => statement.kind === "assign" && statement.tir.node === property.id
      && row.mir.places[statement.place].base.projection?.kind === "initialization-field");
    assert.equal(row.mir.places[store.place].base.projection.placement, "formal");
    assert.equal(property.id, constructor.parameters.nodes[0].id);
    assert.equal(property.tsonic.receiverField, placement);
  }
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

test("an inferred immutable allocation supplies its own checked field holding", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Base {}
    class Child extends Base { flag:boolean = true; }
    export function read():boolean {
      const peer = new Child();
      const child = (new Child());
      const alias = child;
      return alias.flag;
    }
  `, ["read"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const { checked, modules, types, bindingOf } = captured.value;
  const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [, owner, callable] = module.tree.statements.nodes;
  const body = checked.bodies.get(callable.tsonic.body);
  const [peer, child, , returned] = body.root.statements.nodes;
  const peerDeclaration = peer.declarationList.declarations.nodes[0];
  const childDeclaration = child.declarationList.declarations.nodes[0];
  assert.equal(childDeclaration.type, null);
  const allocation = childDeclaration.tsonic.initializer;
  const placed = checked.bodies.get(allocation);
  const crossed = checked.bodies.get(peerDeclaration.tsonic.initializer);
  const access = returned.expression;
  const field = module.items.find(row => row.node === owner.members.nodes[0].id).definition;
  const bodyOf = id => checked.bodies.get(id) ?? null;
  const readers = { bodyOf, nodeOf: checked.nodeOf, bindingOf,
    itemOf: definition => checked.nodeOf(checked.declarationSourceOf(definition)),
    typeOf: type => fixture.types.readType(types, type) };
  let work = 0;
  let records = 0;
  let placedAt = 0;
  const measure = fixture.hir.checkedSourceObjectFieldsOf(body, {
    ...readers,
    admit: (units, retained) => { work += units; records += retained; return true; },
    bodyOf: id => { if (id === allocation) placedAt = work; return bodyOf(id); },
  });
  assert.equal(measure.field(access)?.field, field);
  assert.equal(measure.ready(access.id)?.declaration, owner.tsonic.definition);
  assert.ok(placedAt > 0 && records > 0);
  for (const substitute of [crossed, { ...placed, root: crossed.root }]) {
    const opposite = fixture.hir.checkedSourceObjectFieldsOf(body, {
      ...readers, admit: () => true, bodyOf: id => id === allocation ? substitute : bodyOf(id),
    });
    assert.equal(opposite.field(access), null);
    assert.equal(opposite.ready(access.id), null);
  }
  for (const [maximumWork, maximumRecords] of [[placedAt - 1, records], [work, records - 1], [work, records]]) {
    let remainingWork = maximumWork;
    let remainingRecords = maximumRecords;
    let stopped = false;
    const proof = fixture.hir.checkedSourceObjectFieldsOf(body, {
      ...readers,
      bodyOf: id => { if (maximumWork < placedAt) assert.notEqual(id, allocation); return bodyOf(id); },
      admit: (units, retained) => {
        if (stopped || units > remainingWork || retained > remainingRecords) { stopped = true; return false; }
        remainingWork -= units;
        remainingRecords -= retained;
        return true;
      },
    });
    const complete = maximumWork === work && maximumRecords === records;
    assert.equal(proof.field(access)?.field ?? null, complete ? field : null);
    assert.equal(proof.ready(access.id)?.field ?? null, complete ? field : null);
  }
});

test("a field on a parenthesized allocation uses its own qualified construction and declaration", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Cell { constructor(readonly value:boolean) {} }
    class Peer { constructor(readonly value:boolean) {} }
    export function first(flag:boolean):boolean { return (new Cell(flag)).value; }
    export function second(flag:boolean):boolean { return (new Peer(flag)).value; }
  `, ["first", "second"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const { checked, modules, types, bindingOf } = captured.value;
  const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [cell, peer, first, second] = module.tree.statements.nodes;
  const body = checked.bodies.get(first.tsonic.body);
  const access = body.root.statements.nodes[0].expression;
  const other = checked.bodies.get(second.tsonic.body).root.statements.nodes[0].expression;
  const allocation = access.expression.expression;
  const readers = { bodyOf: id => checked.bodies.get(id) ?? null, nodeOf: checked.nodeOf, bindingOf,
    itemOf: definition => checked.nodeOf(checked.declarationSourceOf(definition)),
    typeOf: type => fixture.types.readType(types, type), admit: () => true };
  const selected = fixture.hir.checkedSourceObjectFieldsOf(body, readers).field(access);
  assert.equal(selected.field, module.items.find(row => row.node === cell.members.nodes[0].parameters.nodes[0].id).definition);
  assert.equal(selected.kind, "application-result");
  assert.deepEqual(selected.at, { body: body.body, node: access.expression.id });
  assert.equal(selected.declaration, cell.tsonic.definition);
  assert.equal(selected.receiver, allocation.tsonic.application.value.selection.instance);
  for (const opposite of [
    { nodeOf: at => at.kind === "body" && at.value.body === body.body && at.value.node === allocation.id
      ? other.expression.expression : checked.nodeOf(at) },
    { itemOf: definition => definition === cell.tsonic.definition ? peer : readers.itemOf(definition) },
  ]) {
    const fields = fixture.hir.checkedSourceObjectFieldsOf(body, { ...readers, ...opposite });
    assert.equal(fields.field(access), null);
    assert.equal(fields.ready(access.id), null);
  }
});

test("mapped reads and writes use the value of this mapping at this receiver", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = await nativeInt32Input(fixture, `
    type Slots<Key extends string, Value> = { [P in Key]:Value };
    type Fixed = { [P in "id"]:Native };
    type Replaced<T> = { [P in keyof T]:number };
    type Named = Slots<"id",Native>;
    type Width = Native;
    type MaybeWidth = (Width | null);
    type Defaults<Key extends string, Value=Native, Stored=Value> = { [P in Key]:Stored };
    interface Model { id:Native; }
    interface Other { id:number; }
    type Copy<T> = { [P in keyof T]:T[P] };
    type Maybe<T> = { [P in keyof T]?:T[P] };
    type FromOther = { [P in keyof Model]:Other[P] };
    export function use(exact:Slots<"id",Native>, wide:Slots<"id",number>,
      fixed:Fixed, replaced:Replaced<Model>, named:Named, omitted:Defaults<"id">,
      copy:Copy<Model>, other:FromOther, optional:Maybe<Model>, wrapped:Slots<"id",Width>,
      nullable:Slots<"id",Native | undefined>, namedNullable:Slots<"id",MaybeWidth>, wideNullable:Slots<"id",number | undefined>):void {
      exact.id = exact.id; wide.id = wide.id; fixed.id = fixed.id; replaced.id = replaced.id;
      named.id = named.id; omitted.id = omitted.id;
      copy.id = copy.id; other.id = other.id;
      optional.id = optional.id;
      wrapped.id = wrapped.id;
      nullable.id = nullable.id; namedNullable.id = namedNullable.id; wideNullable.id = wideNullable.id;
    }`, true, ["use"]);
  const result = captureSourceBarrier(input);
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const { checked, types, modules } = result.value;
  const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
  const callable = module.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration");
  const expected = new Map([["exact", "int32"], ["wide", "float64"], ["fixed", "int32"], ["replaced", "float64"],
    ["named", "int32"], ["omitted", "int32"], ["copy", "int32"], ["other", "float64"], ["optional", "int32"], ["wrapped", "int32"],
    ["nullable", "int32"], ["namedNullable", "int32"], ["wideNullable", "float64"]]);
  const check = (id, name, role) => {
    const selected = fixture.types.readType(types, id);
    const optional = ["optional", "nullable", "namedNullable", "wideNullable"].includes(name);
    if (optional) assert.equal(selected.kind, "optional", role);
    const value = optional ? fixture.types.readType(types, selected.value) : selected;
    assert.deepEqual(value, { kind: "primitive", primitive: expected.get(name) }, name + ":" + role);
  };
  for (const parameter of callable.parameters.nodes) {
    const shape = fixture.types.readType(types, parameter.type.tsonic.type.value);
    assert.equal(shape.kind, "shape");
    assert.equal(shape.members.length, 1);
    for (const operation of ["read", "write"]) check(shape.members[0][operation], parameter.name.text, operation);
  }
  const body = checked.bodies.get(callable.tsonic.body);
  const accesses = fixture.hir.walkSyntaxTree(body.root, []).filter(node => node.kind === "PropertyAccessExpression");
  assert.equal(accesses.length, 26);
  for (const access of accesses) {
    const selected = access.tsonic.role === "assignment-target" ? access.tsonic.place.value.write : access.tsonic.value.views.read;
    check(selected.value, access.expression.text, access.tsonic.role);
  }
});

test("checked class field access retains the native primitive of its actual declaration", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { nativeInt32Input } = await import("./fixtures/native-int32-input.mjs");
  const input = await nativeInt32Input(fixture, `
    class Box {
      marked:Native = 1;
      plain:number = 1;
      static shared:Native = 2;
      constructor(public argument:Native) {}
    }
    export function update(value:Box, next:Native):Native {
      value.marked = next;
      value.plain = 1;
      value.argument = next;
      Box.shared = next;
      value.plain;
      return value.marked + value.argument + Box.shared;
    }
  `, true, ["update"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const { checked, modules, types } = captured.value;
  const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
  const owner = module.tree.statements.nodes.find(node => node.kind === "ClassDeclaration");
  const callable = module.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration");
  const [marked, plain, shared, constructor] = owner.members.nodes;
  const [argument] = constructor.parameters.nodes;
  const definitions = new Map([marked, plain, shared, argument].map(declaration => [declaration.name.text, {
    field: module.items.find(row => row.node === declaration.id).definition,
    type: declaration.tsonic.declaredType.value,
  }]));
  const body = checked.bodies.get(callable.tsonic.body);
  const accesses = fixture.hir.walkSyntaxTree(body.root, []).filter(node => node.kind === "PropertyAccessExpression");
  assert.equal(accesses.length, 8);
  for (const access of accesses) {
    const fact = access.tsonic;
    const declaration = definitions.get(access.name.text);
    assert.deepEqual(fact.origins.value, [{ kind: "declared", declaration: declaration.field }]);
    const selected = fact.role === "assignment-target" ? fact.place.value.write : fact.value.views.read;
    assert.equal(selected.kind, "available");
    assert.equal(selected.value, declaration.type, access.name.text);
    assert.deepEqual(fixture.types.readType(types, selected.value),
      { kind: "primitive", primitive: access.name.text === "plain" ? "float64" : "int32" });
  }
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
    assert.equal(Object.hasOwn(application, "signatureArguments"), false);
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
    assert.equal(applied.receiverBindings.kind, "class");
    assert.deepEqual(applied.receiverBindings.owner, { module, node: owner.id });
    assert.deepEqual(classBinding.classOwner, applied.receiverBindings.owner);
    assert.deepEqual(applied.receiver, { module, node: constructor.id });
    assert.equal(Object.hasOwn(classBinding, "signatureArguments"), false);
    assert.deepEqual(applied.signatureArguments.map(row => row.parameter), [methodParameter]);
    assert.deepEqual(applied.receiverBindings.arguments.map(row => row.parameter), [classParameter]);
    assert.deepEqual(classBinding.classArguments.map(row => row.parameter), [classParameter]);
    assert.equal(applied.signatureArguments[0].explicitTypeNode?.node ?? null, writtenTypes ? call.typeArguments.nodes[0].id : null);
    assert.equal(classBinding.classArguments[0].explicitTypeNode?.node ?? null, writtenTypes ? constructor.typeArguments.nodes[0].id : null);
  }
  const defaulted = get(omitted.body.statements.nodes[0].expression);
  assert.deepEqual(defaulted.classArguments[0].defaultTypeNode, { module, node: owner.typeParameters.nodes[0].defaultType.id });
});

test("a generic class value contributes no instance bindings to its selected static method", async () => {
  const fixture = await loadFrontFixture();
  const source = `
    class Box<Item> {
      constructor(item:Item) {}
      static choose<Value>(value:Value):Value { return value; }
      choose(value:Item):Item { return value; }
    }
    export function direct(flag:boolean):boolean { return Box.choose<boolean>(flag); }
    export function held(box:typeof Box, value:string):string { return box.choose<string>(value); }
    export function instance(box:Box<boolean>, flag:boolean):boolean { return box.choose(flag); }
  `;
  const { raw, checked, interner, definitions, exports: exported } = fixture.checkedModuleOf(source);
  const [owner, direct, held, instance] = checked.tree.statements.nodes;
  const [, staticMethod, instanceMethod] = owner.members.nodes;
  const binder = fixture.types.readSignature(interner, staticMethod.tsonic.signatures[0].signature).typeParameters[0].declaration;
  const at = callable => {
    const node = callable.body.statements.nodes[0].expression;
    const application = node.tsonic.application.value;
    const rawCall = raw.calls.find(row => row.invocation.node === node.id);
    const selected = raw.types.candidates[rawCall.candidates].candidates[0];
    const original = checked.bodies.find(body => body.body === callable.tsonic.body).candidateLists[application.candidates.value].candidates[0];
    assert.deepEqual(selected.application.receiver, { module: checked.module, node: node.expression.expression.id });
    assert.equal(application.receiver, node.expression.expression.id);
    return { node, application, rawCall, selected, original };
  };
  const statics = [at(direct), at(held)];
  const actualInstance = at(instance);
  const values = statics.map(({ node, application, selected, original }) => {
    assert.deepEqual(selected.application.receiverBindings, { kind: "class",
      owner: { module: checked.module, node: owner.id }, application: null, arguments: [] });
    assert.equal(selected.application.signatureArguments[0].explicitTypeNode.node, node.typeArguments.nodes[0].id);
    assert.equal(original.declaration, staticMethod.tsonic.definition);
    assert.equal(original.bindings.kind, "available");
    const { classBindings, methodBindings, selfBindings } = original.bindings.value;
    assert.deepEqual(classBindings, []);
    assert.deepEqual(selfBindings, []);
    assert.deepEqual(methodBindings, [{ kind: "bound", parameter: binder, type: application.typeArguments[0] }]);
    const receiver = fixture.types.readType(interner, node.expression.expression.tsonic.value.views.read.value);
    assert.deepEqual([receiver.kind, receiver.facet, receiver.definition], ["declared", "value", owner.tsonic.definition]);
    return application.typeArguments[0];
  });
  assert.notEqual(values[0], values[1]);
  assert.equal(actualInstance.original.declaration, instanceMethod.tsonic.definition);
  assert.equal(actualInstance.selected.application.receiverBindings.arguments.length, 1);
  const instanceArgument = actualInstance.selected.application.receiverBindings.arguments[0];
  assert.deepEqual(instanceArgument.parameter, { module: checked.module, node: owner.typeParameters.nodes[0].id });
  const instanceReceiver = fixture.types.readType(interner, actualInstance.node.expression.expression.tsonic.value.views.read.value);
  assert.deepEqual([instanceReceiver.kind, instanceReceiver.facet, instanceReceiver.definition, instanceReceiver.arguments],
    ["declared", "instance", owner.tsonic.definition, [values[0]]]);

  const first = statics[0];
  const misplaced = { ...first.selected.application, receiverBindings: { ...first.selected.application.receiverBindings,
    arguments: new Proxy(actualInstance.selected.application.receiverBindings.arguments, {
      get(target, key, receiver) {
        if (key === "0") assert.fail("a value facet must not open an instance binding row");
        return Reflect.get(target, key, receiver);
      },
    }) } };
  const crossed = { ...raw, types: { ...raw.types, candidates: raw.types.candidates.map(list => list.id !== first.rawCall.candidates
    ? list : { ...list, candidates: [{ ...first.selected, application: misplaced }] }) } };
  const deps = fixture.lowerDepsFor(definitions, fixture.types.createTypeInterner(), source);
  assert.throws(() => lowerSingleCheckedModule(fixture.front, { ...deps, exportsOf: () => exported }, crossed),
    /actual checked receiver argument inventory/u);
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

test("Checked class predicates retain the exact authored operand and nominal declaration", async () => {
  const fixture = await loadFrontFixture();
  const { checked } = fixture.checkedModuleOf(`
    class Failure { constructor(readonly flag: boolean) {} }
    class Peer { constructor(readonly flag: boolean) {} }
    export function isFailure(value: unknown): boolean { return value instanceof Failure; }
    export function isPeer(value: unknown): boolean { return value instanceof Peer; }
  `);
  const decoded = structuredClone(checked);
  for (const artifact of [checked, decoded]) {
    const [failure, peer, failureTest, peerTest] = artifact.tree.statements.nodes;
    assert.notEqual(failure.tsonic.definition, peer.tsonic.definition);
    for (const [callable, target] of [[failureTest, failure], [peerTest, peer]]) {
      const test = callable.body.statements.nodes[0].expression;
      assert.equal(test.kind, "BinaryExpression");
      assert.equal(test.operatorToken.kind, "InstanceOfKeyword");
      assert.equal(test.tsonic.role, "comparison");
      assert.equal(test.left.tsonic.resolution.kind, "local");
      assert.equal(test.left.tsonic.resolution.local.body, callable.tsonic.body);
      assert.deepEqual(test.right.tsonic.resolution, { kind: "declarations", definitions: [target.tsonic.definition] });
    }
  }
});
