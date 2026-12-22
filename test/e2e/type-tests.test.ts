import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, Limited, ProjectLimits, ProjectRoot, Rejected, SourceProject } from "../reader/client.mjs";
import { evaluation, check, generous, good, observe, root, source } from "../fixtures/consumer.ts";

const example = "class Box<T>{} type Wrap<T>=Box<T>; " +
    "function read(input:Box<Box<int32>> | Box<string>):boolean{return is<Wrap<Box<int32>>>(input);}" + good;

test("an exact applied pattern uses the resolved nominal type and reads its real subject once", () => {
    const program = check(example).program();
    const { child, use, item } = observe(program);
    const entry = program.entry(use(item(2)).entry()).value();
    const site = child(child(entry.body(), 0), 0);
    const testUse = use(site);
    assert.equal(testUse.kind(), "TypeTest");
    const target = use(testUse.callee());
    assert.equal(target.kind(), "PatternTarget");
    const core = testUse.core();
    assert.ok(core);
    assert.equal(program.core(core).value().name(), "is");
    assert.equal(target.core()?.same(core), true);
    assert.equal(target.patternType().same(testUse.patternType()), true);
    const list = child(site, 1);
    assert.equal(use(list).kind(), "TypeArguments");
    assert.equal(use(child(list, 0)).type().same(testUse.patternType()), true);
    const pattern = program.type(testUse.patternType()).value();
    assert.equal(pattern.nominalDeclaration().same(use(item(0)).declaration()), true);
    const inner = program.type(pattern.typeArgument(0)).value();
    assert.equal(inner.nominalDeclaration().same(pattern.nominalDeclaration()), true);
    assert.equal(program.type(inner.typeArgument(0)).value().kind(), "Int32");
    assert.equal(program.type(testUse.type()).value().kind(), "Boolean");
    assert.equal(testUse.argumentCount(), 1);
    assert.equal(testUse.argumentAt(0).same(child(site, 2)), true);
    const subject = use(testUse.argumentAt(0));
    assert.equal(subject.kind(), "ParameterRead");
    assert.equal(program.type(subject.type()).value().kind(), "Union");
    assert.equal(program.type(testUse.callableType()).value().parameterType(0).same(subject.type()), true);
    assert.equal(testUse.argumentAccess(0), "ReadArgument");
    assert.throws(() => testUse.entry());
    assert.throws(() => testUse.argumentAt(1), RangeError);
    assert.throws(() => subject.patternType());
});

test("pattern spelling does not confer a core operation or contextualize the subject", () => {
    const input = 'import {is as matches, int64} from "tsonic/core";' +
        "function is(value:boolean):boolean{return value;}" +
        "export function main():void{is(true); (matches)<int64>(3);}";
    const program = checkSource(new SourceProject(ProjectRoot.application(root()), [source(input)], [], generous, false)).program();
    const { child, use, item } = observe(program);
    const block = program.entry(use(item(2)).entry()).value().body();
    const shadowed = use(child(child(block, 0), 0));
    assert.equal(shadowed.kind(), "SourceCall");
    assert.equal(shadowed.core(), null);
    const selected = use(child(child(block, 1), 0));
    assert.equal(selected.kind(), "TypeTest");
    assert.equal(program.type(selected.patternType()).value().kind(), "Int64");
    assert.equal(program.type(use(selected.argumentAt(0)).type()).value().kind(), "Int32");
    assert.equal(checkSource(new SourceProject(ProjectRoot.application(root()),
        [source("export function main():void{is<boolean>(true);}")], [], generous, false)).kind(), Rejected);
});

test("type and value argument arities, void, and missing declarations are independent errors", () => {
    for (const [expression, code] of [
        ["is(true)", "SIG03"], ["is<boolean, string>(true)", "SIG03"], ["is<boolean>()", "CALL02"],
        ["is<boolean>(true, false)", "CALL02"], ["is<boolean>(main())", "CALL03"], ["is<void>(true)", "SIG01"],
        ["is<Missing>(true)", "BIND02"], ["is<boolean>(missing)", "BIND04"], ["main<boolean>()", "SIG03"],
        ["copy<boolean>(true)", "SIG03"],
    ] as const) {
        const outcome = check("export function main():void{" + expression + ";}");
        assert.equal(outcome.kind(), Rejected, expression);
        assert.equal(outcome.diagnostics().at(0).code(), code, expression);
    }
});

test("committed type lists obey the actual depth and node boundary with no speculative diagnostics", () => {
    for (const dimension of ["depth", "nodes"] as const) {
        let accepted = false;
        for (let limit = 0; limit < 100; limit++) {
            const result = check(example, new ProjectLimits(1, 1000, dimension === "nodes" ? limit : 100, 0,
                dimension === "depth" ? limit : 100, 10000, 0xffff_ffff, evaluation));
            if (result.kind() === Accepted) {
                accepted = true;
                break;
            }
            assert.equal(result.kind(), Limited);
            assert.equal(result.limit().dimension(), dimension);
        }
        assert.equal(accepted, true);
    }
});

test("lookahead does not publish a diagnostic or line from a discarded type parse", () => {
    const head = "function less(first:int32,second:int32):boolean{return first < /*\r\n🪶*/ ";
    const tail = "\\u0073econd;";
    const result = check(head + tail + "\nmissing();}" + good);
    assert.equal(result.kind(), Rejected);
    assert.equal(result.diagnostics().count(), 1);
    const issue = result.diagnostics().at(0);
    assert.deepEqual([issue.code(), issue.line(), issue.column()], ["BIND04", 2, 0]);
    const broken = check(head + "1_ ;}" + good, new ProjectLimits(1, 1000, 100, 1, 100, 10000, 0xffff_ffff, evaluation));
    assert.equal(broken.kind(), Rejected);
    assert.equal(broken.diagnostics().count(), 1);
    assert.equal(broken.diagnostics().at(0).code(), "SYN08");
});

test("type lists are not evaluated as actuals in the exclusive access pass", () => {
    const signature = "function change(value:mut<boolean>):boolean{return value;}";
    const legal = "function f():boolean{let state=true;return is<boolean>(change(state));}";
    assert.equal(check(signature + legal + good).kind(), Accepted);
    const illegal = legal.replace("let state", "const state");
    const result = check(signature + illegal + good);
    assert.equal(result.kind(), Rejected);
    assert.equal(result.diagnostics().at(0).code(), "ACCESS01");
});
