import assert from "node:assert/strict";
import { test } from "node:test";
import { accountFailure, chargeResultEntries, chargeWork, createAccount } from "../../packages/host/dist/dataflow/index.js";
import { InvocationAccount } from "../../packages/host/dist/dataflow/account.js";

import { analyzeTypedSource } from "../../packages/host/dist/pipeline/analysis-barrier.js";
import { observeAnalysis } from "./fixtures/analysis-observations.mjs";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { pipelineWiring } from "../../packages/host/dist/pipeline/wiring.js";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";

function nativeCodeInput(input, creation = "native-value", allocationFailure = input.snapshot.nativeFacts.allocationFailure) {
  return { ...input, snapshot: { ...input.snapshot, nativeFacts: {
    ...input.snapshot.nativeFacts, nativeCallableCreation: creation, allocationFailure,
  } } };
}

function stages(input) {
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, account);
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const { result: analyzed, inventory } = observeAnalysis(() => analyzeTypedSource(input, typed.value, account));
  assert.equal(analyzed.kind, "ok", analyzed.diagnostics[0]?.message);
  return { captured: captured.value, typed: typed.value, analyzed: analyzed.value, inventory };
}

test("calling an asserted present callback retains the actual evaluated callee operand", async () => {
  const fixture = await loadFrontFixture();
  for (const [parameter, statements] of [
    ["(flag:boolean)=>boolean", "return (fn!)(true);"],
    ["((flag:boolean)=>boolean)|undefined", "if(fn===undefined)return false; return fn!(true);"],
  ]) {
    const input = analysisInput(fixture, "sdk-minimal", `export function run(fn:${parameter}):boolean { ${statements} }`, ["run"]);
    const output = analyzeHostProgram(input);
    assert.equal(output.kind, "ok", output.diagnostics[0]?.message);
    const body = output.value.modules.flatMap(module => module.bodies).find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const expression = body.tir.root.statements.nodes.at(-1).expression;
    const calls = body.mir.blocks.map(block => block.terminator).filter(end => end.kind === "call");
    assert.deepEqual(calls.map(call => call.callee.kind), ["indirect"]);
    assert.equal(calls[0].callee.resolution.operand, expression.expression.id);
    assert.equal(body.mir.blocks.some(block => block.terminator.kind === "check"), false);
  }
});

test("an asserted optional invocation selects absence failure after evaluating its argument", async () => {
  const fixture = await loadFrontFixture();
  const source = "export function run(fn:((flag:boolean)=>boolean)|undefined, arg:()=>boolean):boolean { return fn!(arg()); }";
  const prepared = analysisInput(fixture, "sdk-minimal", source, ["run"]);
  for (const failure of ["abort", "unwind"]) {
    const snapshot = { ...prepared.snapshot, nativeFacts: { ...prepared.snapshot.nativeFacts, absentAccessFailure: failure } };
    const result = analyzeHostProgram({ ...prepared, snapshot });
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const { tir, mir } = result.value.modules.flatMap(module => module.bodies).find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const call = tir.root.statements.nodes[0].expression;
    const { operand, presence } = call.tsonic.application.decision.callee;
    assert.equal(operand, call.expression.id);
    assert.equal(call.expression.tsonic.narrowing, null);
    assert.equal(presence.failure, failure);
    const ends = mir.blocks.map(block => block.terminator);
    const argument = ends.find(end => end.kind === "call" && end.tir.node === call.arguments.nodes[0].id);
    const check = ends[argument.next];
    assert.equal(check.kind, "check");
    assert.equal(check.tir.node, call.id);
    assert.equal(check.unwind.kind, failure === "abort" ? "abort" : "escape");
    const invoke = ends[check.next];
    assert.equal(invoke.kind, "call");
    assert.equal(invoke.tir.node, call.id);
    assert.equal(invoke.callee.kind, "indirect");
    assert.deepEqual(invoke.callee.operand, { kind: "place", place: check.place });
    assert.equal(invoke.unwind.kind, "escape");
    const present = mir.places[check.place], saved = mir.places[present.base.place];
    assert.equal(present.storage, presence.result);
    assert.equal(saved.storage, presence.source);
    assert.equal(mir.locals[saved.base.local].role.kind, "temporary");
    assert.equal(ends.filter(end => end.kind === "check").length, 1);
  }
  const invalid = analyzeHostProgram(analysisInput(fixture, "sdk-minimal", source.replace("fn!(", "fn("), ["run"]));
  assert.equal(invalid.kind, "refused");
  assert.equal(invalid.diagnostics.some(row => row.code.rendered === "TS2722"), true);
});

test("an inferred singleton-returning callable can be invoked through a boolean-result formal", async () => {
  const fixture = await loadFrontFixture();
  for (const creation of ["native-value", "allocated-reference"]) {
    const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", `
      function through(code: () => boolean): boolean { return code(); }
      export function main(): boolean { return through(() => true) && !through(() => false); }
    `, ["main"]), creation);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  }
});

test("a generic call settles its callback input from the supplied operand, not the callback's own result", async () => {
  const fixture = await loadFrontFixture();
  const source = `
    function select<T>(callback: (value: T) => T, value: T): T { return callback(value); }
    export function truth(flag: boolean): boolean { const next = !flag; return select(input => !input, next); }
    export function text(value: string): string { return select(input => input, value); }
  `;
  const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", source, ["truth", "text"]));
  const program = analyzeHostProgram(input);
  assert.equal(program.kind, "ok", program.diagnostics[0]?.message);
  const chapter = program.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const calls = chapter.bodies.filter(row => row.kind === "selected" && row.mir.blocks.some(block =>
    block.terminator.kind === "call" && block.terminator.callee.kind === "indirect"));
  assert.equal(calls.length, 2);
  assert.equal(calls[0].instance.body, calls[1].instance.body);
  assert.notEqual(calls[0].mir.result, calls[1].mir.result);
  for (const row of calls) assert.equal(row.instance.bindings.bindings.methodBindings[0].type, row.mir.result);
});

test("one generic declaration has distinct reached integer and explicitly floating specializations", async () => {
  const fixture = await loadFrontFixture();
  const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", `
    function identity<T>(x:T):T{return x;}
    export function integral(){return identity(42);}
    export function explicit(){return identity<number>(42);}
  `, ["integral", "explicit"]));
  const program = analyzeHostProgram(input);
  assert.equal(program.kind, "ok", program.diagnostics[0]?.message);
  const chapter = program.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const selected = chapter.bodies.filter(row => row.kind === "selected" && row.instance.bindings.bindings.methodBindings.length !== 0);
  assert.equal(selected.length, 2);
  assert.equal(selected[0].instance.body, selected[1].instance.body);
  assert.notEqual(selected[0].mir.result, selected[1].mir.result);
  for (const row of selected) assert.equal(row.instance.bindings.bindings.methodBindings[0].type, row.mir.result);
});

test("a selected singleton result remains a value through storage and another generic call", async () => {
  const fixture = await loadFrontFixture();
  const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", `
    function exact():42 {return 42;}
    function identity<T>(value:T):T {return value;}
    export function main(){const value=exact();return identity((value));}
  `, ["main"]));
  const program = analyzeHostProgram(input);
  assert.equal(program.kind, "ok", program.diagnostics[0]?.message);
  const chapter = program.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const generic = chapter.bodies.find(row => row.kind === "selected" && row.instance.bindings.bindings.methodBindings.length === 1);
  const result = generic.mir.result;
  assert.equal(generic.instance.bindings.bindings.methodBindings[0].type, result);
  const term = program.value.index.types.terms[result];
  assert.equal(term.kind, "literal");
  assert.equal(term.value.kind, "number");
  assert.deepEqual(program.value.index.types.terms[term.base], { kind: "primitive", primitive: "float64" });
});

test("native code delivered to one physical formal invokes only the reached capture-free child", async () => {
  const fixture = await loadFrontFixture();
  const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", `
    class Held<T> {
      constructor(readonly value: T) {}
      map<U>(code: (value: T) => U): Held<U> { return new Held(code(this.value)); }
    }
    export function main(flag: boolean): boolean {
      const first = new Held(flag).map(value => value).value;
      const second = new Held(flag).map(value => !value).value;
      return first || second;
    }
  `, ["main"]));
  const { captured, inventory } = stages(input);
  const module = captured.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [held, main] = module.tree.statements.nodes;
  const through = held.members.nodes[1];
  const distinct = main.body.statements.nodes.slice(0, 2).map(statement =>
    statement.declarationList.declarations.nodes[0].initializer.expression.arguments.nodes[0].tsonic.body);
  const occurrence = through.body.statements.nodes[0].expression.arguments.nodes[0];
  const edges = inventory.dependencies.filter(edge => edge.reason === "code" && edge.at.body === through.tsonic.body
    && edge.at.node === occurrence.id);
  assert.deepEqual(edges.map(edge => edge.target.execution.instance.body), distinct);
  assert.equal(held.kind, "ClassDeclaration");
  assert.equal(edges.every(edge => edge.dependent.provided === 1 && edge.target.execution.provided === 1
    && edge.dependent.environment.formals[0].kind === "code" && edge.dependent.environment.formals[0].formal === 0
    && edge.target.execution.instance.bindings.kind === "instantiated"), true);
  const { result: program, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(program.kind, "ok", program.diagnostics[0]?.message);
  const chapter = program.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const body = chapter.bodies.find(row => row.kind === "selected" && row.instance.body === through.tsonic.body);
  assert.deepEqual(body.mir.entries.map(row => row.provided), [1]);
  const executions = summaries.filter(row => row.key.kind === "body" && row.key.execution.instance.body === through.tsonic.body)
    .map(row => row.key.execution);
  assert.equal(executions.length, 2);
  const call = body.mir.blocks.find(block => block.terminator.kind === "call" && block.terminator.tir.node === occurrence.id).terminator;
  assert.equal(call.callee.kind, "indirect");
  assert.equal(call.callee.operand.kind, "place");
  assert.equal(executions.every(execution => edges.some(edge =>
    fixture.types.executionKey(edge.dependent) === fixture.types.executionKey(execution)
    && edge.target.execution.instance.body === execution.environment.formals[0].reached.instance.body)), true);
});

test("invoking a saved factory result uses the operand ABI rather than rebinding the factory's lexical receiver", async () => {
  const fixture = await loadFrontFixture();
  for (const resultAnnotation of ["", ": () => boolean"]) {
    const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", `
      class Holder {
        flag: boolean = true;
        make()${resultAnnotation} { return () => this.flag; }
      }
      export function main(): boolean {
        const object = new Holder();
        const read = object.make();
        object.flag = false;
        return !read();
      }
    `, ["main"]), "allocated-reference");
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  }
});

test("a returned arrow reads the selected generic receiver field in each actual instantiation", async () => {
  const fixture = await loadFrontFixture();
  for (const annotation of ["", ": () => Right"]) {
    const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", `
      class Pair<Left, Right> {
        constructor(readonly left: Left, readonly right: Right) {}
        readRight()${annotation} { return () => this.right; }
      }
      export function text(flag: boolean, value: string): string {
        const pair = new Pair<boolean, string>(flag, value);
        const read = pair.readRight();
        return read();
      }
      export function truth(flag: boolean, value: string): boolean {
        const pair = new Pair<string, boolean>(value, flag);
        const read = pair.readRight();
        return read();
      }
    `, ["text", "truth"]), "allocated-reference");
    const program = analyzeHostProgram(input);
    assert.equal(program.kind, "ok", program.diagnostics[0]?.message);
    const chapter = program.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const closures = chapter.bodies.filter(row => row.kind === "selected" && row.tir.receiver?.role === "bound-closure");
    assert.equal(closures.length, 2);
    assert.equal(closures[0].instance.body, closures[1].instance.body);
    assert.notEqual(closures[0].mir.result, closures[1].mir.result);
    for (const row of closures) {
      const bindings = row.instance.bindings.bindings.capturedBindings;
      assert.equal(bindings.length, 2);
      assert.equal(bindings[1].kind, "bound");
      assert.equal(row.mir.result, bindings[1].type);
      assert.notEqual(row.mir.result, bindings[0].type);
    }
  }
});

test("callee grouping and postfix assertion preserve selected declarations, local closures and supplied code", async () => {
  const fixture = await loadFrontFixture();
  const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", `
    function named(flag:boolean, flip:boolean=false):boolean { return flip ? !flag : flag; }
    function through(code:(flag:boolean)=>boolean, flag:boolean):boolean { return ((code!)!)(flag); }
    export function run(flag:boolean):boolean {
      const saved=(value:boolean):boolean=>!value;
      return (named!)((saved!)(flag)) && (through!)(value=>value, flag);
    }
  `, ["run"]));
  const { captured, inventory } = stages(input);
  const module = captured.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [named, through, run] = module.tree.statements.nodes;
  const [local, returned] = run.body.statements.nodes;
  const { left, right } = returned.expression;
  const calls = [
    [run, left, "call", named.tsonic.body, 1],
    [run, left.arguments.nodes[0], "code", local.declarationList.declarations.nodes[0].initializer.tsonic.body, 1],
    [run, right, "call", through.tsonic.body, 2],
    [through, through.body.statements.nodes[0].expression, "code", right.arguments.nodes[0].tsonic.body, 1],
  ];
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  for (const [caller, call, reason, target, provided] of calls) {
    const reached = inventory.dependencies.filter(edge => edge.at.body === caller.tsonic.body && edge.at.node === call.id && edge.reason === reason);
    assert.deepEqual(reached.map(edge => [edge.target.execution.instance.body, edge.target.execution.provided]), [[target, provided]]);
    const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.body === caller.tsonic.body);
    const end = body.mir.blocks.map(block => block.terminator).find(end => end.tir.node === call.id && end.kind === "call");
    assert.equal(end.callee.kind, reason === "code" ? "indirect" : "direct");
    if (reason === "code") assert.equal(end.callee.resolution.operand, call.expression.id);
  }
  assert.equal(inventory.dependencies.some(edge => edge.reason === "activation"
    && (edge.target.execution.instance?.body === named.tsonic.body || edge.target.execution.instance?.body === through.tsonic.body)), false);
});

test("an indirect call through an initialized local reaches its own closure, not a same-signature peer", async () => {
  const fixture = await loadFrontFixture();
  const source = `export function run(flag:boolean):boolean {
    const first=(value:boolean):boolean=>value;
    const second=(value:boolean):boolean=>!value;
    return first(flag) && second(false);
  }`;
  for (const creation of ["allocated-reference", "native-value"]) {
    const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", source, ["run"]), creation);
    const { captured, inventory } = stages(input);
    const module = captured.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const [run] = module.tree.statements.nodes;
    const [first, second, returned] = run.body.statements.nodes;
    const expected = [first, second].map(statement => statement.declarationList.declarations.nodes[0].initializer.tsonic.body);
    for (const [index, call] of [returned.expression.left, returned.expression.right].entries()) {
      const edges = inventory.dependencies.filter(edge => edge.at.body === run.tsonic.body && edge.at.node === call.id && edge.reason === "code");
      assert.deepEqual(edges.map(edge => [edge.target.execution.instance.body, edge.target.execution.provided]), [[expected[index], 1]]);
    }
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const selected = result.value.modules.flatMap(module => module.bodies).find(row => row.kind === "selected" && row.instance.body === run.tsonic.body);
    assert.equal(selected.mir.blocks.filter(block => block.terminator.kind === "call" && block.terminator.callee.kind === "indirect").length, 2);
  }
});

test("a receiver-bound callable supplied to one formal dispatches on each actual receiver class", async () => {
  const fixture = await loadFrontFixture();
  const raw = analysisInput(fixture, "sdk-minimal", `
    function invoke(code:()=>boolean):boolean {return code();}
    class Base {
      read():boolean{return false;}
      test():boolean{return invoke(()=>this.read());}
      plain():boolean{return invoke(():boolean=>true);}
    }
    class Left extends Base {override read():boolean{return true;}}
    class Right extends Base {override read():boolean{return false;}}
    export function left():boolean {const value:Base=new Left();return value.test() && value.plain();}
    export function right():boolean {const value:Base=new Right();return value.test() && value.plain();}`, ["left", "right"]);
  const input = nativeCodeInput({ ...raw, snapshot: { ...raw.snapshot, nativeFacts: {
    ...raw.snapshot.nativeFacts, nominalReferenceView: "preserve-reference",
  } } }, "allocated-reference");
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const tree = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree;
  const [invoke, base, leftClass, rightClass, left, right] = tree.statements.nodes;
  const method = base.members.nodes[1];
  const child = method.body.statements.nodes[0].expression.arguments.nodes[0];
  const edges = typed.value.required.dependencies;
  for (const [caller, klass] of [[left, leftClass], [right, rightClass]]) {
    const entry = edges.find(row => row.reason === "dispatch" && row.at.body === caller.tsonic.body
      && row.target.execution.instance.body === method.tsonic.body).target.execution;
    const receiver = entry.environment.receiver;
    const formation = edges.find(row => row.reason === "formation" && row.dependent === entry);
    assert.equal(formation.target.execution.environment.receiver, receiver);
    const call = edges.find(row => row.reason === "code" && row.at.body === invoke.tsonic.body
      && row.dependent.environment.formals[0].reached.receiver === receiver);
    assert.equal(call.target.execution.instance.body, child.tsonic.body);
    assert.equal(call.target.execution.environment.receiver, receiver);
    const targets = edges.filter(row => row.reason === "dispatch" && row.at.body === child.tsonic.body
      && row.dependent.environment.receiver === receiver);
    assert.deepEqual(targets.map(row => row.target.execution.instance.body), [klass.members.nodes[0].tsonic.body]);
  }
  assert.equal(edges.some(row => row.at.body === child.tsonic.body && row.target.execution.instance.body === base.members.nodes[0].tsonic.body), false);
  const plain = base.members.nodes[2].body.statements.nodes[0].expression.arguments.nodes[0].tsonic.body;
  const unbound = edges.filter(row => row.reason === "code" && row.target.execution.instance.body === plain);
  assert.equal(unbound.length, 1);
  assert.equal(unbound[0].dependent.environment.formals[0].reached.receiver, null);
  assert.equal(unbound[0].target.execution.environment, undefined);
});

test("a returned bound callable keeps its receiver from formation through both selected factories", async () => {
  const fixture = await loadFrontFixture();
  const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", `
    class Holder {flag:boolean=true; make():()=>boolean{return ()=>this.flag;}}
    function save(holder:Holder):()=>boolean{return holder.make();}
    export function main():()=>boolean{return save(new Holder());}`, ["main"]), "allocated-reference");
  const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const bodies = summaries.filter(row => row.key.kind === "body");
  const reached = name => bodies.find(row => row.key.execution.instance.body.endsWith(`;${name}];function;0]`));
  const subject = (summary, origins) => {
    const row = summary.arena.origins[origins];
    assert.equal(row.kind, "complete");
    assert.equal(row.producers.length, 1);
    return summary.arena.producers[summary.arena.boundProducers[row.producers[0]].producer];
  };
  for (const [name, produced, receiver] of [["Holder/make", "immutable-operation-result", "receiver"],
    ["save", "stored-call-value", "parameter"], ["main", "stored-call-value", "allocation"]]) {
    const summary = reached(name);
    const value = subject(summary, summary.result);
    assert.equal(value.kind, produced, name);
    const target = subject(summary, value.callableReceiver);
    assert.equal(target.kind, receiver, name);
    if (target.kind === "parameter") assert.equal(target.index, 0);
  }
});

test("returned delegates read and write the saved object's fields, not another object's fields", async () => {
  const fixture = await loadFrontFixture();
  const holder = "class Box{flag:boolean; read():()=>boolean{return ()=>this.flag;} write():()=>boolean{return ()=>this.set();}set():boolean{this.flag=true;return this.flag;}}";
  for (const [actions, failedRead] of [
    ["const read=first.read();second.flag=true;return read();", "this.flag"],
    ["const read=first.read();first.flag=true;return read();", null],
    ["const write=first.write();write();return first.flag;", null],
    ["const write=second.write();write();return first.flag;", "first.flag"],
    ["first.flag=false;second.flag=true;const a=first.read();const b=second.read();return !a()&&b();", null],
  ]) {
    const source = holder + "export function main():boolean{const first=new Box();const second=new Box();" + actions + "}";
    const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", source, ["main"]), "allocated-reference");
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, failedRead === null ? "ok" : "refused", actions);
    assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site.origin.start, row.site.origin.length]),
      failedRead === null ? [] : [["TSONIC_READ_BEFORE_INITIALIZATION", source.indexOf(failedRead), failedRead.length]], actions);
  }
});

test("the result of a bound field reader is the value written after formation", async () => {
  const fixture = await loadFrontFixture();
  const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", `
    class Box {value:string; constructor(first:string){this.value=first;} read():()=>string{return ()=>this.value;}}
    export function main(first:string,second:string):string {
      const box=new Box(first);const read=box.read();box.value=second;return read();
    }`, ["main"]), "allocated-reference");
  const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const main = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body.endsWith(";main];function;0]"));
  const row = main.arena.origins[main.result];
  assert.equal(row.kind, "complete");
  assert.deepEqual(row.producers.map(id => {
    const source = main.arena.producers[main.arena.boundProducers[id].producer];
    return [source.kind, source.index, source.path];
  }), [["parameter", 1, null]]);
});

test("placed and immediate factory results invoke their own closures, not another return of the same ABI", async () => {
  const fixture = await loadFrontFixture();
  const source = `
    function identity():(v:boolean)=>boolean {return (v:boolean):boolean=>v;}
    function invert():(v:boolean)=>boolean {return (v:boolean):boolean=>!v;}
    export function run(flag:boolean):boolean {
      const left=identity(); return left(flag) && (invert())(false);
    }`;
  for (const law of ["native-value", "allocated-reference"]) {
    const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", source, ["run"]), law);
    const { captured, inventory } = stages(input);
    const tree = captured.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree;
    const [identity, invert, run] = tree.statements.nodes;
    const returned = run.body.statements.nodes.at(-1).expression;
    for (const [call, factory] of [[returned.left, identity], [returned.right, invert]]) {
      const edges = inventory.dependencies.filter(edge => edge.at.body === run.tsonic.body && edge.at.node === call.id && edge.reason === "code");
      assert.deepEqual(edges.map(edge => [edge.target.execution.instance.body, edge.target.execution.provided]),
        [[factory.body.statements.nodes[0].expression.tsonic.body, 1]]);
    }
  }
});

test("a managed closure carries a scalar through a placed initializer and its selected code edge", async () => {
  const fixture = await loadFrontFixture();
  const source = `export function run():boolean { const limit:boolean=true; const value = ():boolean => limit; return value(); }`;
  const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", source, ["run"]), "allocated-reference");
  const { result, inventory } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const bodies = result.value.modules.flatMap(module => module.bodies).filter(row => row.kind === "selected");
  const formations = bodies.flatMap(row => row.mir.blocks.flatMap(({ terminator }) =>
    terminator.kind === "invoke" && terminator.operation.decision.operation.kind === "closure-allocate"
      ? [{ creator: row, terminator }] : []));
  assert.equal(formations.length, 1);
  const [{ creator, terminator }] = formations;
  const { instance } = terminator.operation.decision.operation;
  const child = bodies.find(row => row.instance.body === instance.body);
  assert.deepEqual(child.instance, instance);
  assert.equal(child.tir.captures.length, 1);
  assert.equal(child.tir.captures[0].capture, "captured-value");
  assert.deepEqual(child.tir.captures, creator.tir.captures);
  assert.equal(terminator.operands.length, 1);
  const place = creator.mir.places[terminator.operands[0].place];
  assert.equal(place.base.kind, "local");
  assert.equal(creator.mir.locals[place.base.local].mode, "captured-value");
  assert.deepEqual(terminator.operation.decision.operands, [place.storage]);
  const edges = inventory.dependencies.filter(edge => edge.target.kind === "body" && edge.target.execution.instance.body === instance.body);
  assert.deepEqual(edges.map(edge => edge.reason).sort(), ["code", "formation"]);
  const mutable = source.replace("const limit", "let limit").replace("return value()", "limit = false; return value()");
  const changed = analyzeHostProgram(nativeCodeInput(analysisInput(fixture, "sdk-minimal", mutable, ["run"]), "allocated-reference"));
  assert.equal(changed.kind, "ok", changed.diagnostics[0]?.message);
  const selected = changed.value.modules.flatMap(module => module.bodies).filter(row => row.kind === "selected");
  const reader = selected.find(row => row.instance.body === instance.body);
  assert.equal(reader.tir.captures[0].capture, "captured-location");
  assert.deepEqual(reader.tir.captures[0].local, child.tir.captures[0].local);
  assert.throws(() => stages(nativeCodeInput(analysisInput(fixture, "sdk-minimal", source, ["run"]))),
    /not decided yet: a selected native captured environment/);
});

test("a placed callback call relays only its actual writable lexical location, including through an immutable alias", async () => {
  const fixture = await loadFrontFixture();
  for (const invoke of ["replace()", "alias()"]) {
    const source = `export function run(): boolean {
      let current: boolean = true;
      const replace = (): boolean => { current = false; return true; };
      const alias = replace;
      const compared = ${invoke};
      return compared && !current;
    }`;
    const result = analyzeHostProgram(nativeCodeInput(analysisInput(fixture, "sdk-minimal", source, ["run"]), "allocated-reference"));
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const bodies = result.value.modules.flatMap(module => module.bodies).filter(row => row.kind === "selected");
    const call = bodies.find(row => row.tir.root.kind === "CallExpression");
    const alias = bodies.find(row => row.tir.root.kind === "Identifier");
    const creator = bodies.find(row => row.tir.root.kind === "ArrowFunction");
    assert.deepEqual(alias.tir.captures.map(row => row.capture), ["captured-value"]);
    assert.deepEqual(call.tir.captures.map(row => row.capture), ["captured-value", "captured-location"]);
    assert.deepEqual(call.tir.captures[1], creator.tir.captures[0]);
    const cell = call.mir.locals.find(local => local.mode === "captured-location");
    assert.deepEqual(cell.source, creator.tir.captures[0].local);
    assert.ok(call.mir.places.some(place => place.base.kind === "local" && place.base.local === cell.id));
  }
});

test("allocated callable code is required without calling it; only formation takes the selection's allocation exit", async () => {
  const fixture = await loadFrontFixture();
  const source = `
    export function make(): (value: boolean) => boolean { return value => !value; }
    export function discard(): boolean { (function (value: boolean): boolean { return value; }); return true; }
  `;
  for (const [law, edge] of [["observable", "escape"], ["abort", "abort"]]) {
    const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", source, ["make", "discard"]), "allocated-reference", law);
    const { result, inventory, summaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    for (const entry of result.value.index.initialization.external) {
      const creator = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner === entry.definitions[0]);
      const [allocated] = creator.mir.blocks.flatMap(block => block.terminator.kind === "invoke"
        && block.terminator.operation.decision.operation.kind === "closure-allocate" ? [block.terminator] : []);
      assert.equal(allocated.unwind.kind, edge);
      const { instance, provided } = allocated.operation.decision.operation;
      const [dependency] = inventory.dependencies.filter(row => row.dependent.instance.body === creator.instance.body);
      assert.equal(dependency.reason, "formation");
      assert.deepEqual(dependency.at, allocated.tir);
      assert.equal(dependency.target.kind, "body");
      assert.deepEqual(dependency.target.execution, { instance, provided });
      assert.deepEqual(chapter.bodies.find(row => row.kind === "selected" && row.instance.body === instance.body).mir.entries
        .map(row => row.provided), [1]);
      const creation = summaries.find(summary => summary.key.kind === "body" && summary.key.execution.instance.body === creator.instance.body);
      const code = summaries.find(summary => summary.key.kind === "body" && summary.key.execution.instance.body === instance.body);
      assert.equal(creation.returns, true);
      assert.equal(creation.unwinds, law === "observable");
      assert.equal(code.returns, true);
      assert.equal(code.unwinds, false);
    }
  }
});

test("WT-2 publishes both bound generic callbacks and its independently reached interface implementation", async () => {
  const fixture = await loadFrontFixture();
  const source = `import type {int32, float64} from "native-fixture";
interface Shape { area(): float64; }
class Square implements Shape { constructor(readonly side: float64) {} area(): float64 { return this.side * this.side; } }
class Tagged<T> { constructor(readonly value: T) {} map<U>(f: (value: T) => U): Tagged<U> { return new Tagged(f(this.value)); } }
function pick(value: int32): int32;
function pick(value: string): string;
function pick(value: int32 | string): int32 | string { return value; }
export function run(shape: Shape): float64 {
  const n = new Tagged(pick(3)).map(x => x + 1).value;
  const s = new Tagged(pick("a")).map(x => x.length).value;
  return shape.area() + n + s;
}
export function main(): float64 {
  return run(new Square(2));
}
`;
  const prepared = analysisInput(fixture, "sdk-minimal", source, ["main"]);
  const root = "/project/node_modules/native-fixture";
  const reference = { package: fixture.packageOf("/semantics"), version: "1", moduleSpecifier: "./plugin.js", exportId: "semantics" };
  const semantics = { moduleSpecifier: "native-fixture", packageName: "native-fixture", packageVersion: "1.0.0", capabilities: ["primitive"],
    exports: [fixture.sdk.sourcePrimitive("int32", "int32", "number", true, 32),
      fixture.sdk.sourcePrimitive("float64", "float64", "number", true, 64)] };
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source }, externalEntries: prepared.snapshot.contributions.externalEntries,
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "\ninterface String { readonly length: number; }" }],
    providerPackages: [{ root: "/semantics", name: "semantics" }], semanticModules: [reference],
    otherPackages: [{ root, name: "native-fixture", modules: { "index.d.ts": ["declaration", "export type int32 = number; export type float64 = number;", true] } }],
    extraFiles: { [root + "/package.json"]: '{"name":"native-fixture","version":"1.0.0","types":"index.d.ts"}' } });
  const input = nativeCodeInput({ ...prepared, snapshot: { ...snapshot, nativeFacts: { ...snapshot.nativeFacts,
    nominalReferenceView: "preserve-reference",
    integerOverflow: [{ carrier: "int32", operation: "add", result: "int32", law: "wrap" },
      ...snapshot.nativeFacts.integerOverflow.filter(row => row.carrier !== "int32" || row.operation !== "add")],
    stringExtent: { unit: "utf16-code-unit", result: "float64", maximumCodeUnits: 9007199254740991 },
  } }, extensions: fixture.front.createCheckerExtensions([{ reference, outputs: [{ kind: "semantics-module", value: semantics }] }]) });
  const { captured, analyzed, inventory } = stages(input);
  const checked = captured.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [, , square, tagged, , , pick, run] = checked.tree.statements.nodes;
  const map = tagged.members.nodes[1];
  const callbacks = run.body.statements.nodes.slice(0, 2).map(statement =>
    statement.declarationList.declarations.nodes[0].initializer.expression.arguments.nodes[0].tsonic.body);
  const edges = inventory.dependencies;
  const reached = edges.filter(edge => edge.reason === "code" && edge.at.body === map.tsonic.body);
  assert.deepEqual(reached.map(edge => edge.target.execution.instance.body), callbacks);
  assert.equal(reached[0].dependent.instance.bindings.bindings.classBindings[0].type
    !== reached[1].dependent.instance.bindings.bindings.classBindings[0].type, true);
  assert.equal(reached[0].dependent.instance.bindings.bindings.methodBindings[0].type
    !== reached[1].dependent.instance.bindings.bindings.methodBindings[0].type, true);
  assert.deepEqual(edges.filter(edge => edge.reason === "dispatch" && edge.at.body === run.tsonic.body
    && edge.target.execution.instance.body === square.members.nodes[1].tsonic.body).map(edge => edge.target.execution.provided), [0]);
  const program = analyzeHostProgram(input);
  assert.equal(program.kind, "ok", program.diagnostics[0]?.message);
  const chapter = program.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const enforced = chapter.bodies.filter(row => row.kind === "selected" && row.instance.body === map.tsonic.body);
  assert.equal(enforced.length, 2);
  assert.equal(enforced.every(row => row.mir.entries.length === 1 && row.mir.blocks.some(block =>
    block.terminator.kind === "call" && block.terminator.callee.kind === "indirect")), true);
  const overloads = run.body.statements.nodes.slice(0, 2).flatMap(statement => {
    const declaration = statement.declarationList.declarations.nodes[0];
    const initializer = chapter.bodies.find(row => row.kind === "selected" && row.instance.body === declaration.tsonic.initializer);
    return initializer.mir.blocks.flatMap(block => block.terminator.kind === "call" && block.terminator.callee.kind === "direct"
      && block.terminator.callee.resolution.activation?.body === pick.tsonic.body ? [block.terminator.callee.resolution.decision] : []);
  });
  assert.equal(overloads.length, 2);
  assert.equal(overloads[0].advertised.declaration !== overloads[1].advertised.declaration, true);
  assert.equal(overloads.every(row => row.api.role === "api-body" && row.api.declaration === pick.tsonic.definition), true);
});

const directSource = `
    class Held { constructor(readonly flag: boolean) {} }
    export function through(flag: boolean, code: (value: boolean) => boolean): boolean {
      const held = new Held(flag);
      return code(held.flag) && held.flag;
    }
    export function main(flag: boolean): boolean {
      return through(flag, value => value) || through(flag, value => !value);
    }
  `;

test("the actual receiverless callable supplies its callback formal without assuming the callable environment", async () => {
  const fixture = await loadFrontFixture();
  const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", directSource, ["main"]));
  const { captured, analyzed, inventory } = stages(input);
  const checked = captured.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [, through, main] = checked.tree.statements.nodes;
  const returned = main.body.statements.nodes[0].expression;
  const callbacks = [returned.left, returned.right].map(row => row.arguments.nodes[1].tsonic.body);
  const direct = inventory.dependencies.filter(edge => edge.reason === "code" && edge.at.body === through.tsonic.body);
  assert.deepEqual(direct.map(edge => edge.target.execution.instance.body), callbacks);
  assert.equal(direct.every(edge => edge.dependent.environment.receiver === null
    && edge.dependent.environment.formals[0].kind === "code" && edge.dependent.environment.formals[0].formal === 1), true);
  assert.equal(analyzeHostProgram(input).kind, "ok");
  const unknown = nativeCodeInput(analysisInput(fixture, "sdk-minimal", directSource, ["through"]));
  const open = observeAnalysis(() => analyzeHostProgram(unknown));
  assert.equal(open.result.kind, "ok", open.result.diagnostics[0]?.message);
  const chapter = open.result.value.modules.find(row => row.module === unknown.snapshot.entryPoint);
  const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.body === through.tsonic.body);
  assert.ok(body);
  const sourceCall = body.tir.root.statements.nodes.at(-1).expression.left;
  const call = body.mir.blocks.find(block => block.terminator.kind === "call" && block.terminator.tir.node === sourceCall.id)?.terminator;
  assert.equal(call?.callee.kind, "indirect");
  const [argument] = call.arguments;
  assert.equal(argument.operand.kind, "place");
  assert.deepEqual(open.result.value.index.types.terms[body.mir.places[argument.operand.place].storage],
    { kind: "primitive", primitive: "bool" });
  assert.equal(open.inventory.dependencies.some(edge => edge.reason === "code" && edge.at.body === body.tir.body), false);
  const summary = open.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === body.tir.body);
  assert.equal(summary?.arena.boundaries.some(row => row.kind === "opaque-invocation"
    && row.at.node.kind === "body" && row.at.node.value.node === sourceCall.id), true);
});

test("a callback formal follows the actual immutable argument and leaves the external entry open", async () => {
  const fixture = await loadFrontFixture();
  const source = `
    export function invoke(next: () => string): string { return next(); }
    export function run(): string { const next = (): string => "ready"; return invoke(next); }
    export function other(): string { const next = (): string => "other"; const saved = next; return invoke(saved); }
  `;
  for (const creation of ["native-value", "allocated-reference"]) {
    const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", source, ["invoke", "run", "other"]), creation);
    const { captured, inventory } = stages(input);
    const checked = captured.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const [invoke, run, other] = checked.tree.statements.nodes;
    const bodies = [run, other].map(row => row.body.statements.nodes[0].declarationList.declarations.nodes[0].initializer.tsonic.body);
    const edges = inventory.dependencies.filter(edge => edge.reason === "code" && edge.at.body === invoke.tsonic.body);
    assert.deepEqual(edges.map(edge => edge.target.execution.instance.body).sort(), bodies.sort(), creation);
    assert.equal(edges.every(edge => edge.dependent.environment?.formals[0]?.reached.instance.body === edge.target.execution.instance.body
      && edge.dependent.environment.formals[0].formal === 0), true, creation);
    const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const body = result.value.modules.flatMap(row => row.bodies).find(row => row.kind === "selected" && row.instance.body === invoke.tsonic.body);
    assert.deepEqual(body.mir.blocks.filter(row => row.terminator.kind === "call").map(row => row.terminator.callee.kind), ["indirect"]);
    const open = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === invoke.tsonic.body
      && row.key.execution.environment === undefined);
    assert.equal(open?.arena.boundaries.some(row => row.kind === "opaque-invocation"), true, creation);
  }
});

test("a helper relays the actual external callback and argument, not a same-signature peer", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    function through(code:(value:string)=>string, value:string):string { return code(value); }
    export function run(unused:(value:string)=>string, actual:(value:string)=>string,
      first:string, second:string):string { return through(actual,second); }
  `, ["run"]);
  const { result, summaries, inventory } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const body = result.value.modules.flatMap(module => module.bodies).find(row =>
    row.kind === "selected" && row.tir.owner.endsWith(";run]"));
  const summary = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === body.tir.body);
  const producerOf = bound => summary.arena.producers[summary.arena.boundProducers[bound].producer];
  const [callback] = summary.callbacks;
  assert.equal(summary.callbacks.length, 1);
  assert.equal(callback.kind, "known");
  assert.equal(producerOf(callback.subject.producer).kind, "parameter");
  assert.equal(producerOf(callback.subject.producer).index, 1);
  const context = summary.arena.contexts[callback.context];
  assert.equal(context.arguments.length, 1);
  assert.equal(context.arguments[0].kind, "provided");
  const [argument] = summary.arena.origins[context.arguments[0].origins].producers;
  assert.equal(producerOf(argument).kind, "parameter");
  assert.equal(producerOf(argument).index, 3);
  assert.equal(callback.result, summary.result);
  assert.equal(callback.thrown, summary.thrown);
  assert.notEqual(callback.result, callback.thrown);
  assert.equal(summary.initialization.points.some(point => point.kind === "before"
    && point.subject.producer === callback.subject.producer), true);
  assert.equal(inventory.dependencies.some(edge => edge.reason === "code"), false);
});

test("two callback sites keep distinct outcomes and argument contexts across a second helper", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    type Code=(v:string)=>string;
    function choose(flag:boolean, a:Code, b:Code, x:string, y:string):string { return flag ? a(x) : b(y); }
    function relay(flag:boolean, a:Code, b:Code, x:string, y:string):string { return choose(flag,b,a,x,y); }
    export function run(flag:boolean, left:Code, right:Code, first:string, last:string):string {
      return relay(flag,left,right,last,first);
    }
  `, ["run"]);
  const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const body = result.value.modules.flatMap(module => module.bodies).find(row =>
    row.kind === "selected" && row.tir.owner.endsWith(";run]"));
  const summary = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === body.tir.body);
  const subjectOf = id => summary.arena.producers[summary.arena.boundProducers[id].producer];
  const pair = callback => {
    const subject = subjectOf(callback.subject.producer);
    const [value] = summary.arena.contexts[callback.context].arguments;
    const [argument] = summary.arena.origins[value.origins].producers;
    const boundary = summary.arena.boundaries[summary.arena.origins[callback.thrown].boundaries[0]];
    const [thrown] = summary.arena.origins[callback.thrown].producers;
    assert.equal(boundary.context, callback.context);
    assert.equal(boundary.subject, subjectOf(thrown).id);
    assert.equal(subject.kind, "parameter");
    assert.equal(subjectOf(argument).kind, "parameter");
    return [subject.index, subjectOf(argument).index];
  };
  assert.deepEqual(summary.callbacks.map(pair).sort(([left], [right]) => left - right), [[1,3], [2,4]]);
  assert.equal(new Set(summary.callbacks.map(row => row.context)).size, 2);
  assert.equal(summary.arena.origins[summary.result].producers.length, 2);
  assert.equal(summary.arena.origins[summary.thrown].producers.length, 2);
  assert.equal(summary.arena.origins[summary.result].producers.some(id => summary.arena.origins[summary.thrown].producers.includes(id)), false);
});

test("reached code discovery returns the actual sticky stop before opening its typed operands", async tester => {
  const original = pipelineWiring.summaries.dependenciesOf;
  let dimension;
  let calls = 0;
  tester.mock.method(pipelineWiring.summaries, "dependenciesOf", (deps, request) =>
    original({ ...deps, codeAt: (at, call, application, code) => {
      const { limits, work, entries } = InvocationAccount.stateOf(deps.account);
      const unread = value => new Proxy(value, { get() { assert.fail("The code demand must not open input after its first stop."); } });
      const operands = [at, unread(call), unread(application), unread(code)];
      let stop;
      if (dimension === "work") {
        assert.equal(chargeWork(deps.account, limits.maximumWork - work), null);
        stop = deps.codeAt(...operands);
      } else stop = chargeResultEntries(deps.account, limits.maximumResultEntries - entries + 1);
      assert.equal(stop.kind, "resource-limit");
      assert.equal(stop.dimension, dimension);
      assert.equal(deps.codeAt(...operands) === stop, true);
      assert.equal(accountFailure(deps.account) === stop, true);
      calls += 1;
      return stop;
    } }, request));
  const fixture = await loadFrontFixture();
  for (dimension of ["work", "result-entries"]) {
    const input = nativeCodeInput(analysisInput(fixture, "sdk-minimal", directSource, ["main"]));
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
    const result = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
    assert.equal(result.kind, "refused");
    assert.equal(result.diagnostics.length, 1);
  }
  assert.equal(calls, 2);
});
