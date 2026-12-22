import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, EvaluationLimits, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

function accept(text: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Accepted, text);
    return result.program();
}

function refusal(text: string, cause: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Rejected, text);
    assert.throws(() => result.program());
    const findings = result.diagnostics();
    assert.equal(findings.count(), 1);
    assert.equal(findings.at(0).code(), cause);
    return findings.at(0);
}

const calls = "const a=outer<int32>();const b=outer<string>();const c=outer<int32>();";
const functions = "function outer<T>():boolean{return comptime(inner<T>());}" +
    "function inner<U>():boolean{return comptime(is<U>(1));}";

test("same call signature but distinct generic arguments resolve requests in their own contexts", () => {
    for (const text of [calls, calls.replaceAll("int32", "boolean").replace("string", "int32")]) {
        const program = accept(text + functions);
        const { child, use, item } = observe(program);
        assert.equal(program.entries().count(), 5);
        const first = use(child(item(0), 1)).entry();
        for (const index of [2, 1, 0]) {
            const expected = (index === 1) !== (text === calls);
            assert.equal(use(item(index)).constant().boolean(), expected);
            const call = use(child(item(index), 1));
            assert.equal(call.entry().same(first), index !== 1);
            const outer = program.entry(call.entry()).value();
            const request = child(child(outer.body(), 0), 0);
            const contexts = program.contexts(request).value();
            assert.equal(contexts.count(), 3);
            const template = program.use(request, contexts.at(0)).value();
            assert.equal(template.kind(), "Comptime");
            assert.throws(() => template.constant().kind());
            assert.equal(program.use(request, outer.context()).value().constant().boolean(), expected);
            const invocation = program.use(child(request, 1), outer.context()).value();
            const inner = program.entry(invocation.entry()).value();
            assert.equal(inner.typeArgument(0).same(call.typeArgument(0)), true);
            const site = child(child(inner.body(), 0), 0);
            assert.equal(program.use(site, inner.context()).value().constant().boolean(), expected);
            assert.equal(program.use(site, outer.context()).ok(), false);
        }
    }
});

test("execution preserves definition-time selection, actual input slots and effects on each call", () => {
    const family = 'function tag<T>(x:T):string{return "generic";}function tag(x:int32):string{return "integer";}';
    const display = "function display<T>(x:T):string{return tag(x);}";
    const label = observe(accept("const label=display<int32>(2);" + family + display));
    assert.equal(label.use(label.item(0)).constant().text(), "generic");
    const source = "const result=run();function run():int32{let x=1;Ops.add<int32>(x);Ops.add<int32>(x);" +
        "Ops.add<string>(x);return id(x);}" +
        "function id<T extends ImplicitlyCopyable>(x:T):T{return x;}" +
        "class Ops{static add<T>(value:mut<int32>):void{if(is<T>(value))value+=2;}}";
    const actual = observe(accept(source));
    assert.equal(actual.use(actual.item(0)).constant().low(), 5);
    const recursive = "const out=step<int32>(3000);" +
        "function step<T>(n:int32):int32{return n===0?7:step<T>(n-1);}";
    const result = observe(accept(recursive));
    assert.equal(result.use(result.item(0)).constant().low(), 7);
});

test("requests wait for actual later producers; failures never yield partial instances", () => {
    const waiting = "const out=flag<int32>();" +
        "function flag<T>():boolean{return comptime(comptime(is<T>(1))&&comptime(next<T>()));}" +
        "function next<U>():boolean{return comptime(is<U>(later));}const later=1;";
    const actual = observe(accept(waiting));
    assert.equal(actual.use(actual.item(0)).constant().boolean(), true);
    refusal(waiting.replace("later=1;", "later=1/0;"), "CONST04");
    refusal(waiting.replace("later=1;", "later=out;"), "CONST02");
    refusal("const out=f<int32>();function f<T>():int32{return comptime(f<T>());}", "CONST02");
    refusal("function use():int32{return f<int32>(0);}function f<T>(n:int32):int32{return comptime(n);}", "CONST03");
    refusal("function bad<T>():int32{return comptime(1+true);}", "BODY03");
    const runtime = "function f<T>():int32{return 1/0;}";
    accept("function use():int32{return f<int32>();}" + runtime);
    refusal("const out=f<int32>();" + runtime, "CONST04");
});

test("a failed specialization identifies the operand or request and the call that selected it", () => {
    const shift = "function run(n:int32):int32{return f<string>(n)+f<boolean>(n);}" +
        "function f<T>(n:int32):int32{return n<<comptime(is<T>(true)?32:0);}";
    const error = refusal(shift, "NUM04");
    assert.equal(error.span().start(), shift.indexOf("comptime"));
    assert.equal(error.actual(), 32);
    assert.equal(error.related().at(0).span().start(), shift.indexOf("n<<"));
    assert.equal(error.related().at(1).span().start(), shift.indexOf("f<boolean>"));
    const divide = "function use():int32{return f<string>()+f<int32>();}" +
        "function f<T>():int32{return comptime(is<T>(0)?1/0:7);}";
    const fault = refusal(divide, "CONST04");
    assert.equal(fault.span().start(), divide.indexOf("comptime"));
    assert.equal(fault.related().at(0).span().start(), divide.indexOf("1/0"));
    assert.equal(fault.related().at(1).span().start(), divide.indexOf("f<int32>"));
    const deferred = observe(accept(divide.slice(divide.indexOf("function f"))));
    assert.equal(deferred.use(deferred.item(0)).kind(), "FunctionTemplate");
});

test("a paused generic demand retains its evaluation frames and charges each concrete key once", () => {
    const text = calls + functions + good;
    const run = (instances: number, work: number, steps: number, depth: number, bytes: number) =>
        check(text, new ProjectLimits(1, text.length, 200, 10, 100, work, instances, new EvaluationLimits(steps, depth, bytes)));
    assert.equal(run(5, 403, 28, 6, 1424).kind(), Accepted);
    for (const [name, limit] of [["instances", 5], ["work", 403], ["evaluationSteps", 28],
        ["evaluationFrames", 6], ["evaluationBytes", 1424]] as const) {
        for (let cut = 0; cut < limit; cut += 1) {
            const result = run(name === "instances" ? cut : 5, name === "work" ? cut : 403,
                name === "evaluationSteps" ? cut : 28, name === "evaluationFrames" ? cut : 6,
                name === "evaluationBytes" ? cut : 1424);
            assert.equal(result.kind(), Limited, name + " " + cut);
            assert.equal(result.limit().dimension(), name);
            assert.equal(result.limit().ceiling(), cut);
            assert.throws(() => result.program());
        }
    }
});
