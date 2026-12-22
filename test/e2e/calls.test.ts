import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, type CheckedProgram, Limited, ModuleKey, type NodeRef, ProjectLimits,
    ProjectRoot, Rejected, SourceInput, SourceProject } from "../reader/client.mjs";
import { evaluation, check, generous, good } from "../fixtures/consumer.ts";

function inspect(program: CheckedProgram, index: number) {
    const entry = program.entry(program.entries().at(index)).value();
    const declaration = program.declaration(entry.declaration()).value();
    const unit = program.source(declaration.module()).value();
    const use = (node: NodeRef) => program.use(node, entry.context()).value();
    const children = (node: NodeRef) => unit.node(node).value().children();
    const statements = children(entry.body());
    const exit = program.exits(entry.scope(), entry.context()).value().at(0);
    const expression = (position: number) => use(children(statements.at(position)).at(0));
    return { entry, unit, use, children, statements, exit, expression };
}

test("a recursive module pair links both actual source endpoints before either callee body is needed", () => {
    const left = new ModuleKey("app", "left");
    const right = new ModuleKey("app", "right");
    const encoder = new TextEncoder();
    const first = new SourceInput(left, "left.ts", "left.ts", encoder.encode(
        'import { second as next } from "./right.js"; ' +
        "export function first(flag: boolean): boolean { return flag && next(!flag); } " +
        "export function main(): void { first(true); }"));
    const second = new SourceInput(right, "right.ts", "right.ts", encoder.encode(
        'import { first } from "./left.js"; export function second(value: boolean): boolean { return first(value); }'));
    for (const rows of [[first, second], [second, first]]) {
        const result = checkSource(new SourceProject(ProjectRoot.application(left), rows, [], generous));
        assert.equal(result.kind(), Accepted);
        const program = result.program();
        const caller = inspect(program, 0);
        const startup = inspect(program, 1);
        const peer = inspect(program, 2);
        const conjunction = caller.expression(0);
        assert.equal(conjunction.kind(), "AndThen");
        const call = caller.use(caller.children(conjunction.node()).at(1));
        assert.equal(call.kind(), "SourceCall");
        assert.equal(call.entry().same(program.entries().at(2)), true);
        assert.equal(call.declaration().same(peer.entry.declaration()), true);
        assert.equal(call.callableType().same(peer.entry.callableType()), true);
        assert.equal(call.type().same(peer.entry.resultType()), true);
        const target = caller.use(call.callee());
        assert.equal(target.kind(), "FunctionTarget");
        assert.equal(target.declaration().same(call.declaration()), true);
        assert.equal(target.entry().same(call.entry()), true);
        assert.equal(caller.unit.node(target.node()).value().name(), "next");
        assert.equal(call.argumentCount(), 1);
        assert.equal(call.argumentAccess(0), "ReadArgument");
        assert.equal(caller.use(call.argumentAt(0)).kind(), "Not");
        const back = peer.expression(0);
        assert.equal(back.entry().same(program.entries().at(0)), true);
        assert.equal(peer.use(back.argumentAt(0)).kind(), "ParameterRead");
        assert.equal(program.use(call.callee(), peer.entry.context()).issue().code(), "REF04");
        assert.equal(startup.exit.kind(), "Normal");
        assert.equal(startup.expression(0).entry().same(back.entry()), true);
        assert.equal(startup.use(startup.statements.at(0)).kind(), "Discard");
    }
});

test("invoking a callable value retains its own use, not a declaration inferred from one caller", () => {
    const text = "function run(f: (arg: boolean) => boolean, flag: boolean): boolean { return f(flag); }" +
        "function invert(arg:boolean):boolean {return !arg;}" +
        "function keep(arg:boolean):boolean {return arg;}" +
        "export function main():void {run(invert, true); run(keep, false);}";
    const program = check(text).program();
    const runner = inspect(program, 0);
    const invoke = runner.expression(0);
    assert.equal(invoke.kind(), "ValueCall");
    assert.throws(() => invoke.declaration());
    assert.throws(() => invoke.entry());
    assert.equal(runner.use(invoke.callee()).parameterPosition(), 0);
    assert.equal(runner.use(invoke.callee()).type().same(invoke.callableType()), true);
    assert.equal(runner.use(invoke.argumentAt(0)).parameterPosition(), 1);
    assert.equal(runner.use(invoke.argumentAt(0)).kind(), "ParameterRead");
    assert.equal(invoke.argumentAccess(0), "ReadArgument");
    assert.equal(program.type(invoke.callableType()).value().resultType().same(invoke.type()), true);
    const startup = inspect(program, 3);
    for (const slot of [0, 1]) {
        const call = startup.expression(slot);
        assert.equal(call.entry().same(program.entries().at(0)), true);
        const supplied = startup.use(call.argumentAt(0));
        assert.equal(supplied.kind(), "FunctionValue");
        assert.equal(supplied.entry().same(program.entries().at(slot + 1)), true);
        assert.equal(startup.use(call.argumentAt(1)).kind(), slot === 0 ? "True" : "False");
        assert.throws(() => supplied.callee());
        assert.throws(() => supplied.argumentCount());
        for (const outside of [-1, 0.5, 2, Number.NaN]) {
            assert.throws(() => call.argumentAt(outside), RangeError);
            assert.throws(() => call.argumentAccess(outside), RangeError);
        }
    }
});

test("calls bind tighter than prefix and infix; grouping, trailing comma and statement exits survive", () => {
    const text = "function test(flag:boolean):boolean {" +
        "factory()(flag); return !(check)(flag ? check(true) : false,) === false; check(false); }" +
        "function factory(): (item: boolean) => boolean { return check; }" +
        "function check(item: boolean): boolean {return item;}" + good;
    const program = check(text).program();
    const context = inspect(program, 0);
    const first = context.expression(0);
    assert.equal(first.kind(), "ValueCall");
    assert.equal(context.use(first.callee()).kind(), "SourceCall");
    assert.equal(context.use(first.callee()).argumentCount(), 0);
    assert.equal(context.exit.kind(), "Return");
    assert.equal(context.exit.source().same(context.statements.at(1)), true);
    const comparison = context.expression(1);
    assert.equal(comparison.kind(), "Equal");
    const not = context.use(context.children(comparison.node()).at(0));
    assert.equal(not.kind(), "Not");
    const call = context.use(context.children(not.node()).at(0));
    assert.equal(call.kind(), "SourceCall");
    const range = context.unit.node(call.node()).value().span();
    assert.equal(text.slice(range.start(), range.end()), "(check)(flag ? check(true) : false,)");
    assert.equal(context.use(call.callee()).kind(), "Group");
    assert.equal(context.use(call.argumentAt(0)).kind(), "Conditional");
    assert.equal(context.expression(2).kind(), "SourceCall");
});

test("overloads prefer a unique pointwise winner, independent of order and return context", () => {
    const first = "function choose(a:boolean,b:string,c:boolean|string):string {return 'first';}";
    const second = "function choose(a:boolean|string,b:boolean|string,c:boolean):boolean {return false;}";
    const best = "function choose(a:boolean,b:string,c:boolean):boolean {return true;}";
    const main = "function use():boolean {return choose(true, 'x', true);}" + good;
    for (const order of [[first, second], [second, first]]) {
        const tied = check(order.join("") + main);
        assert.equal(tied.kind(), Rejected);
        assert.equal(tied.diagnostics().count(), 1);
        assert.equal(tied.diagnostics().at(0).code(), "CALL04");
        for (const position of [0, 1, 2]) {
            const choices = order.slice();
            choices.splice(position, 0, best);
            const program = check(choices.join("") + main).program();
            const call = inspect(program, 3).expression(0);
            assert.equal(call.entry().same(program.entries().at(position)), true);
            const invalid = check(choices.join("") + main.replace("use():boolean", "use():string"));
            assert.equal(invalid.diagnostics().at(0).code(), "BODY02");
        }
    }
});

test("refusals identify the actual callee, arity or argument; independent errors survive", () => {
    const definition = "function take(flag:boolean):void {}";
    for (const [statement, code, token, expected, actual] of [
        ["true()", "CALL01", "true", "Callable", "Boolean"],
        ["take()", "CALL02", "take()", 1, 0],
        ["take(false,true)", "CALL02", "take(false,true)", 1, 2],
        ["take('wrong')", "CALL03", "'wrong'", "Boolean", "String"],
        ["take(take(true))", "CALL03", "take(true)", "Boolean", "Void"],
    ]) {
        const input = definition + "export function main():void {" + statement + ";}";
        const result = check(input);
        assert.equal(result.kind(), Rejected);
        const issues = result.diagnostics();
        assert.equal(issues.count(), 1);
        const issue = issues.at(0);
        assert.equal(issue.code(), code);
        assert.equal(input.slice(issue.span().start(), issue.span().end()), token);
        assert.equal(issue.expected(), expected);
        assert.equal(issue.actual(), actual);
        if (code === "CALL03") assert.equal(issue.related().at(0).span().start(), definition.indexOf("flag"));
    }
    const independent = check("export function main():void { missing(left, right); }").diagnostics();
    assert.equal(independent.count(), 3);
    assert.deepEqual([0, 1, 2].map(index => independent.at(index).spelling()), ["missing", "left", "right"]);
    const hidden = check(definition + "function local(take: boolean):void { take(false); }" + good);
    assert.equal(hidden.diagnostics().at(0).code(), "CALL01");
    const missing = check(definition + "function failed():boolean {take(true);}" + good);
    assert.equal(missing.diagnostics().at(0).code(), "BODY01");
    const invalid = check("function apply(cb: (x:boolean) => void):void {cb(); cb('bad');}" + good);
    assert.equal(invalid.diagnostics().at(0).code(), "CALL02");
    assert.equal(invalid.diagnostics().at(1).code(), "CALL03");
});

test("argument lists are not tuples, holes or grouping parentheses", () => {
    for (const expression of ["f(,)", "f(true,,false)", "f(true false)", "f((true,false))", "f((true)", "f(!)", "f(true,!)"]) {
        const result = check("export function main():void {" + expression + ";}");
        assert.equal(result.kind(), Rejected, expression);
        assert.equal(result.diagnostics().at(0).code(), "SYN03", expression);
    }
});

test("nested calls use explicit stacks and debit candidate checks at the authored invocation", () => {
    const depth = 4096;
    const header = "function same(value:boolean):boolean {return value;}";
    const prefix = header + "export function main():void {";
    const deep = prefix + "same(".repeat(depth) + "true" + ")".repeat(depth) + ";}";
    const limits = (nodes: number, maxDepth: number, work: number) => new ProjectLimits(1, deep.length, nodes, 0, maxDepth, work, 0xffff_ffff, evaluation);
    assert.equal(check(deep, limits(0xffff_ffff, depth, 0xffff_ffff)).kind(), Accepted);
    const stop = check(deep, limits(0xffff_ffff, depth - 1, 0xffff_ffff)).limit();
    assert.equal(stop.dimension(), "depth");
    assert.equal(stop.site().span()?.start(), deep.indexOf("true") - 1);
    const sample = prefix + "same(true);}";
    const program = check(sample).program();
    const nodes = program.source(program.root().module()).value().nodes().count();
    const exact = nodes * 4 + 3 + 4;
    assert.equal(check(sample, limits(nodes, 1, exact)).kind(), Accepted);
    for (let work = 0; work < exact; work += 1) {
        const result = check(sample, limits(nodes, 1, work));
        assert.equal(result.kind(), Limited);
        const denied = result.limit();
        assert.equal(denied.dimension(), "work");
        if (work === nodes * 3 || work === nodes * 3 + 1) {
            assert.equal(denied.site().operation(), "candidate");
            assert.equal(denied.site().span()?.start(), prefix.length);
        }
    }
});

test("a call with no normal result prevents fallthrough only on mandatory execution paths", () => {
    const header = "function stop():never {return stop();} function take(value:boolean):boolean {return value;}";
    const chosen = [
        "stop();", "return stop();", "take(stop());", "stop(); return true;",
        "flag ? stop() : stop();", "stop() ? true : false;", "stop() && flag;", "flag && stop(); stop();",
    ];
    for (const statement of chosen) {
        const result = check(header + "function test(flag:boolean):boolean {" + statement + "}" + good);
        assert.equal(result.kind(), Accepted, statement);
        const { exit, statements } = inspect(result.program(), 2);
        assert.equal(exit.kind(), "NoReturn");
        assert.equal(exit.source().same(statements.at(statement.startsWith("flag &&") ? 1 : 0)), true);
    }
    for (const statement of ["flag ? stop() : false;", "flag && stop();", "flag || stop();"]) {
        const result = check(header + "function test(flag:boolean):boolean {" + statement + "}" + good);
        assert.equal(result.kind(), Rejected, statement);
        assert.equal(result.diagnostics().count(), 1);
        assert.equal(result.diagnostics().at(0).code(), "BODY01");
    }
    const later = check(header + "function test():boolean {stop(); missing();}" + good);
    assert.equal(later.diagnostics().count(), 1);
    assert.equal(later.diagnostics().at(0).code(), "BIND04");
});

test("a procedure has no value to test for absence", () => {
    for (const expression of ["action() === null", "undefined !== action()"]) {
        const result = check("function action():void {} function run():boolean {return " + expression + ";}" + good);
        assert.equal(result.kind(), Rejected);
        const error = result.diagnostics().at(0);
        assert.equal(error.code(), "BODY03");
        assert.equal(error.actual(), "Void");
    }
});
