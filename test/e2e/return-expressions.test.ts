import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected, type NodeRef } from "../reader/client.mjs";
import { evaluation, check, good } from "../fixtures/consumer.ts";

function first(text: string) {
    const result = check(text);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const source = program.source(program.root().module()).value();
    const entry = program.entry(program.entries().at(0)).value();
    const children = (node: NodeRef) => source.node(node).value().children();
    const use = (node: NodeRef) => program.use(node, entry.context()).value();
    const body = entry.body();
    const exit = program.exits(entry.scope(), entry.context()).value().at(0);
    assert.equal(exit.block().same(body), true);
    return { program, source, entry, children, use, body, exit };
}

test("explicit bare return differs from falling through, even with no returned value", () => {
    const empty = first(good);
    assert.equal(empty.exit.kind(), "Normal");
    assert.equal(empty.exit.source().same(empty.body), true);
    for (const end of [";", "", "\n", "/*\n*/", "\r\n;"]) {
        const text = "export function main(): void { return" + end + " }";
        const { children, body, source, use, entry, exit } = first(text);
        const statement = children(body).at(0);
        assert.equal(children(statement).count(), 0);
        assert.equal(exit.kind(), "Return");
        assert.equal(exit.source().same(statement), true);
        assert.equal(use(statement).kind(), "Return");
        assert.equal(use(statement).type().same(entry.resultType()), true);
        const span = source.node(statement).value().span();
        assert.equal(text.slice(span.start(), span.end()), end.includes(";") ? "return" + end : "return");
    }
});

test("a split return is rejected at the expression starter before binding or result checking", () => {
    for (const [gap, expression, token] of [
        ["\n", "true", "true"], ["\r", "false", "false"], ["\r\n", "value", "value"],
        ["\u2028", "f()", "f"], ["\u2029", "x = 1", "x"], ["/*\n*/", "(value)", "("],
        [" // reason\n  ", "using()", "using"], ["\n", "'word'", "'word'"], ["\n", "42", "42"],
        ["\n", "1.25", "1.25"], ["\n", "null", "null"], ["\n", "this.x", "this"],
        ["\n", "new Box()", "new"], ["\n", "await f()", "await"], ["\n", "!x", "!"],
        ["\n", "~x", "~"], ["\n", "+1", "+"], ["\n", "-1", "-"],
    ] as const) {
        const prefix = "function bad():void {return" + gap;
        const result = check(prefix + expression + ";}" + good);
        assert.equal(result.kind(), Rejected, expression);
        const issue = result.diagnostics().at(0);
        assert.equal(issue.code(), "SYN12", expression);
        assert.equal(issue.span().start(), prefix.length, expression);
        assert.equal(issue.span().end(), prefix.length + token.length, expression);
        assert.throws(() => result.program());
    }
    const split = "function bad():boolean {return\ntrue;}" + good;
    assert.equal(check(split).diagnostics().at(0).code(), "SYN12");
    const denied = check(split, new ProjectLimits(1, split.length, 100, 0, 100, 100, 100, evaluation));
    assert.equal(denied.kind(), Limited);
    assert.equal(denied.limit().site().operation(), "SYN12");
});

test("a return expression started on the same line can continue after a line break", () => {
    for (const value of ["(\n  x + 1\n)", "x\n  + 1", "/* same line */ x"]) {
        const result = check("function read(x:int32):int32 {return " + value + "\n}" + good);
        assert.equal(result.kind(), Accepted, value);
    }
});

test("precedence, left associativity, and short-circuit roles are available without source reparsing", () => {
    const text = "function decide(flag: boolean, text: string): boolean {" +
        "return !flag === false !== true || flag && (text === 'a\\u{1F640}');}" + good;
    const { program, source, entry, children, use, exit } = first(text);
    const expression = children(exit.source()).at(0);
    const left = children(expression).at(0);
    const right = children(expression).at(1);
    const same = children(left).at(0);
    const negated = children(same).at(0);
    const group = children(right).at(1);
    const equal = children(group).at(0);
    assert.deepEqual([expression, left, right, same, negated, group, equal].map(node => use(node).kind()),
        ["OrElse", "NotEqual", "AndThen", "Equal", "Not", "Group", "Equal"]);
    const accesses = [children(negated).at(0), children(right).at(0), children(equal).at(0)];
    assert.deepEqual(accesses.map(site => use(site).parameterPosition()), [0, 0, 1]);
    for (const site of accesses) assert.equal(use(site).kind(), "ParameterRead");
    const textNode = children(equal).at(1);
    const literal = source.node(textNode).value();
    assert.equal(use(textNode).kind(), "String");
    assert.equal(literal.stringValue(), "a🙀");
    assert.equal(text.slice(literal.span().start(), literal.span().end()), "'a\\u{1F640}'");
    assert.throws(() => source.node(right).value().stringValue());
    assert.equal(use(expression).type().same(entry.resultType()), true);
    const main = program.entry(program.root().entry()).value();
    assert.equal(program.use(textNode, main.context()).issue().code(), "REF04");
    assert.equal(program.exits(entry.scope(), main.context()).issue().code(), "REF04");
});

test("a choice uses its real result context, resolves parameter shadowing and injects only declared alternatives", () => {
    const text = "type Answer = null | string | boolean;" +
        "function pick(flag:boolean, other:boolean, undefined:string):Answer {" +
        "return flag ? (undefined) : other ? false : null}" + good;
    const { program, entry, children, use, exit } = first(text);
    const choice = children(exit.source()).at(0);
    const firstArm = children(choice).at(1);
    const second = children(choice).at(2);
    assert.equal(use(choice).kind(), "Conditional");
    assert.equal(use(second).kind(), "Conditional");
    assert.equal(use(choice).type().same(entry.resultType()), true);
    assert.equal(program.type(use(choice).type()).value().alternativeCount(), 3);
    const copy = use(children(firstArm).at(0));
    assert.equal(copy.kind(), "ParameterCopy");
    assert.equal(copy.parameterPosition(), 2);
    assert.equal(program.type(copy.type()).value().kind(), "String");
    assert.equal(use(children(second).at(1)).kind(), "False");
    assert.equal(use(children(second).at(2)).kind(), "Absence");
    const absence = first("function absent():null {return undefined}" + good);
    assert.equal(absence.use(absence.children(absence.exit.source()).at(0)).kind(), "Absence");
    const widened = first("function widen(input:string | boolean):Answer {return input}" + text);
    const narrow = widened.use(widened.children(widened.exit.source()).at(0));
    assert.equal(narrow.kind(), "ParameterCopy");
    assert.equal(widened.program.type(narrow.type()).value().alternativeCount(), 2);
    assert.equal(widened.program.type(widened.entry.resultType()).value().alternativeCount(), 3);
});

test("a bare function value names its real executable target, without pretending it was invoked", () => {
    const text = "function factory(): () => string { return undefined; }" +
        "function undefined():string {return 'ok'}" + good;
    const { program, children, use, exit } = first(text);
    const target = program.entry(program.entries().at(1)).value();
    const reference = use(children(exit.source()).at(0));
    assert.equal(reference.kind(), "FunctionValue");
    assert.equal(reference.declaration().same(target.declaration()), true);
    assert.equal(reference.entry().same(program.entries().at(1)), true);
    assert.equal(reference.type().same(target.callableType()), true);
    assert.equal(reference.parameterPosition(), null);
    assert.equal(reference.context().same(target.context()), false);
    assert.equal(program.use(reference.node(), target.context()).issue().code(), "REF04");
    for (const input of ["function f<T>():void {}", "function f():void {}function f(x:string):void {}"]) {
        const sample = input + "function factory():()=>void {return f;}" + good;
        const result = check(sample);
        assert.equal(result.kind(), Rejected);
        const problem = result.diagnostics().at(0);
        assert.equal(problem.code(), "BODY05");
        assert.equal(problem.span().start(), sample.indexOf("return f") + 7);
        assert.equal(problem.related().at(0).span().start(), input.indexOf(" f") + 1);
    }
});

test("unreachable statements and unchosen operands are checked, not silently dropped", () => {
    const cases: [string, string, string][] = [
        ["function bad():void {return true;}", "BODY02", "true"],
        ["function bad():boolean {return;}", "BODY02", "return;"],
        ["function bad():boolean {return false;return 'other';}", "BODY02", "'other'"],
        ["function bad():boolean {return false && missing;}", "BIND04", "missing"],
        ["function bad():boolean {return false && 'x';}", "BODY03", "'x'"],
        ["function bad():boolean {return true ? true : missing;}", "BIND04", "missing"],
        ["function bad():string {return null ? 'y' : 'n';}", "BODY03", "null"],
        ["function bad():boolean {return !'text';}", "BODY03", "'text'"],
        ["function bad():boolean {return 'x' === true;}", "BODY03", "true"],
        ["function bad():boolean {return true ? false : 's';}", "BODY03", "'s'"],
        ["function bad<T>(x:T):T {return (x);}", "BODY04", "x"],
        ["function bad(x: boolean | string):string {return x;}", "BODY02", "x"],
        ["function bad(x:string):boolean {return x === 's' 'other';}", "SYN03", "'other'"],
        ["function bad():boolean {return !;}", "SYN03", ";"],
        ["function bad():boolean {return true ? false;}", "SYN03", ";"],
        ["function bad():boolean {return (true;}", "SYN03", ";"],
    ];
    for (const [sample, code, site] of cases) {
        const result = check(sample + good);
        assert.equal(result.kind(), Rejected, sample);
        const first = result.diagnostics().at(0);
        assert.equal(first.code(), code, sample);
        assert.equal(sample.slice(first.span().start(), first.span().end()), site, sample);
    }
    const multiple = check("function f():boolean {return missing || absent;}" + good).diagnostics();
    assert.equal(multiple.count(), 2);
    assert.equal(multiple.at(0).spelling(), "missing");
    assert.equal(multiple.at(1).spelling(), "absent");
});

test("bounded descent, source order and union expansion consume actual reachable budgets", () => {
    const depth = 8192;
    const nested = "function f():boolean {return " + "!(".repeat(depth) + "false" + ")".repeat(depth) + ";}" + good;
    const limits = (level: number) => new ProjectLimits(1, nested.length, 0xffff_ffff, 0, level, 0xffff_ffff, 0xffff_ffff, evaluation);
    assert.equal(check(nested, limits(2 * depth)).kind(), Accepted);
    const refusal = check(nested, limits(2 * depth - 1)).limit();
    assert.equal(refusal.dimension(), "depth");
    assert.equal(refusal.site().operation(), "expression");
    assert.equal(refusal.site().span()?.start(), nested.indexOf("false") - 1);
    const unread = "function f():boolean {return !'unterminated";
    for (const nodes of [1, 2]) {
        const request = check(unread, new ProjectLimits(1, unread.length, nodes, 0, 1, 0xffff_ffff, 0xffff_ffff, evaluation)).limit();
        assert.equal(request.dimension(), "nodes");
        assert.equal(request.site().operation(), nodes === 1 ? "statement" : "expression");
    }
    const text = "function widen(value:boolean|string):null|boolean|string {return value;}" + good;
    const result = check(text).program();
    const count = result.source(result.root().module()).value().nodes().count();
    const total = 4 * count + 7 + 5 + 8 + 7 + 5 + 8 + 1;
    const run = (work: number) => check(text, new ProjectLimits(1, text.length, count, 0, 0, work, 0xffff_ffff, evaluation));
    assert.equal(run(total).kind(), Accepted);
    const sites = new Set<string>();
    for (let work = 0; work < total; work++) {
        const attempt = run(work);
        assert.equal(attempt.kind(), Limited);
        sites.add(attempt.limit().site().operation());
    }
    assert.deepEqual([...sites], ["binding", "headers", "alternatives", "ordering", "bodies", "relation", "storage", "publication", "selection"]);
});
