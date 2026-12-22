import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, EvaluationLimits, Limited, ProjectLimits, ProjectRoot, Rejected, SourceProject } from "../reader/client.mjs";
import { check, generous, good, observe, root, source } from "../fixtures/consumer.ts";

function rejected(text: string, code: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Rejected, text);
    assert.throws(() => result.program());
    const issues = result.diagnostics();
    assert.equal(issues.count(), 1, text);
    assert.equal(issues.at(0).code(), code, text);
    return issues.at(0);
}

test("an explicit scalar request has one selected core owner, argument and typed value, not a call entry", () => {
    const text = 'import {comptime as now, uint64} from "tsonic/core";' +
        'function width():uint64{return (now)(18446744073709551615);}' + good;
    const result = checkSource(new SourceProject(ProjectRoot.application(root()), [source(text)], [], generous, false));
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { child, use, unit } = observe(program);
    assert.equal(program.entries().count(), 2);
    const body = program.entry(program.entries().at(0)).value().body();
    const site = child(child(body, 0), 0);
    const evaluated = use(site);
    const name = use(child(child(site, 0), 0));
    assert.equal(evaluated.kind(), "Comptime");
    assert.equal(name.kind(), "ComptimeTarget");
    assert.equal(evaluated.type().same(use(child(site, 1)).type()), true);
    const core = evaluated.core();
    assert.ok(core);
    assert.equal(name.core()?.same(core), true);
    assert.equal(program.core(core).value().name(), "comptime");
    assert.equal(program.core(core).value().kind(), "ComptimeOperation");
    assert.equal(program.link(child(child(unit.root(), 0), 0)).value().valueCore()?.same(core), true);
    assert.equal(evaluated.constant().kind(), "UInt64");
    assert.equal(evaluated.constant().high(), 0xffff_ffff);
    assert.equal(evaluated.constant().low(), 0xffff_ffff);
    assert.throws(() => evaluated.constant().text());
    assert.throws(() => name.constant().kind());
    assert.throws(() => evaluated.entry());
    const absent = checkSource(new SourceProject(ProjectRoot.application(root()), [source("const flag=comptime(true);" + good)], [], generous, false));
    assert.equal(absent.kind(), Rejected);
    assert.equal(absent.diagnostics().at(0).code(), "BIND04");
});

test("scalar requests preserve context, conversion, exact signed bits, and forward module dependencies", () => {
    const text = `const narrow:uint8=comptime(254+1);
const min:int32=comptime(-(2147483648));
const zero:float64=comptime(-0.0);
const label=comptime(ok ? "present" : "absent");
const nested=comptime(comptime(float32(3)) === float32(3));
const missing=comptime(null);
const ok:boolean=comptime(later);
const later=true;
function value():int32{const x=1;const y=x+x;return comptime(y+y);}`;
    const result = check(text + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { use, item, child } = observe(program);
    assert.equal(use(item(0)).constant().kind(), "UInt8");
    assert.equal(use(item(0)).constant().low(), 0xff);
    assert.equal(use(item(1)).constant().low(), 0x8000_0000);
    assert.equal(use(item(2)).constant().high(), 0x8000_0000);
    assert.equal(use(item(3)).constant().text(), "present");
    assert.equal(use(item(4)).constant().boolean(), true);
    assert.equal(use(item(5)).constant().kind(), "Absence");
    const body = program.entry(use(item(8)).entry()).value().body();
    assert.equal(use(child(child(body, 2), 0)).constant().low(), 4);
});

test("the spelling alone has no power and neither type parameters nor missing or extra inputs are accepted", () => {
    const shadow = check("function comptime(x:boolean):boolean{return !x;}function f():boolean{return comptime(true);}" + good);
    assert.equal(shadow.kind(), Accepted);
    const program = shadow.program();
    const { use, item, child } = observe(program);
    const body = program.entry(use(item(1)).entry()).value().body();
    const call = use(child(child(body, 0), 0));
    assert.equal(call.kind(), "SourceCall");
    assert.equal(call.core(), null);
    assert.throws(() => call.constant().boolean());
    rejected("const x=comptime();", "CALL02");
    rejected("const x=comptime(1,2);", "CALL02");
    rejected("const x=comptime<int32>(1);", "SIG03");
});

test("immutable statically known input is not an invitation to run an arbitrary earlier initializer", () => {
    for (const body of ["return comptime(input);", "let x=true;return comptime(x);",
        "const x=true||input;return comptime(x);", "const x=true||input;if(x){}return comptime(x);",
        "const x=1/0;return comptime(x===0);", "const x=1/0;if(x===0){}return comptime(x===0);"]) {
        rejected("function f(input:boolean):boolean{" + body + "}", "CONST03");
    }
    const valid = "function f():int32{if(comptime(true||1/0===0))return 7;}";
    assert.equal(check(valid + good).kind(), Accepted);
    rejected("const a=comptime(true||missing);", "BIND04");
    rejected("const a=comptime(false&&1);", "BODY03");
    rejected("function f(x:int32):int32{return x<<comptime(31+1);}", "NUM04");
    rejected("const a=comptime(1<<32);", "NUM04");
});

test("requests have their own failure boundary, including under an unchosen runtime branch", () => {
    for (const text of ["const fault=true||comptime(1/0===0);", "function f():boolean{return true||comptime(1/0===0);}"]) {
        const error = rejected(text, "CONST04");
        assert.equal(error.actual(), "ZeroDivisor");
        assert.equal(error.span().start(), text.indexOf("comptime"));
        assert.equal(error.related().at(0).span().start(), text.indexOf("1/0"));
    }
    rejected("const bad=comptime(checked(int8(127)+1));", "CONST04");
    rejected("const bad:int32=comptime(bad);", "CONST02");
    rejected("const x:int32=missing;function f():int32{return comptime(x);}", "BIND04");
    rejected("const x:int32=7/0;function f():int32{return comptime(x);}", "CONST04");
    rejected("const x:int32=false;function f():int32{return comptime(x);}", "BODY02");
});

test("explicit requests stop at the actual charged operand and cannot become a runtime expression", () => {
    const text = "function value():int32{return comptime(1+2);}" + good;
    const run = (steps: number, frames: number, bytes: number) =>
        check(text, new ProjectLimits(1, 100, 100, 4, 32, 10000, 2, new EvaluationLimits(steps, frames, bytes)));
    assert.equal(run(4, 3, 400).kind(), Accepted);
    for (const [steps, frames, bytes, dimension] of [[3, 3, 400, "evaluationSteps"], [4, 2, 400, "evaluationFrames"],
        [4, 3, 399, "evaluationBytes"]] as const) {
        const result = run(steps, frames, bytes);
        assert.equal(result.kind(), Limited);
        assert.throws(() => result.program());
        assert.equal(result.limit().dimension(), dimension);
        assert.equal(result.limit().site().request()?.span()?.start(), text.indexOf("comptime"));
    }
});
