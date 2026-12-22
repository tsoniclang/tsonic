import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, EvaluationLimits, Limited, ModuleKey, ProjectLimits, ProjectRoot, Rejected,
    SourceInput, SourceProject } from "../reader/client.mjs";
import { check, generous, good, observe, root, source } from "../fixtures/consumer.ts";

function accepted(text: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Accepted, text.slice(0, 130));
    return result.program();
}

function value(text: string) {
    const { use, item } = observe(accepted(text));
    return use(item(0));
}

function denied(text: string, cause: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Rejected, text);
    assert.throws(() => result.program());
    const errors = result.diagnostics();
    assert.equal(errors.count(), 1, text);
    const error = errors.at(0);
    assert.equal(error.code(), cause, text);
    return error;
}

const square = "const result:uint32=comptime(square(8));function square(value:uint32):uint32{return value * value;}";

test("the actual selected definition supplies the result of a required source call", () => {
    const program = accepted(square);
    const { child, use, item } = observe(program);
    const request = child(item(0), 2);
    const call = child(request, 1);
    assert.equal(use(item(0)).constant().kind(), "UInt32");
    assert.equal(use(item(0)).constant().low(), 64);
    assert.equal(use(request).constant().low(), 64);
    assert.equal(use(call).kind(), "SourceCall");
    assert.equal(use(call).entry().same(use(item(1)).entry()), true);
    assert.throws(() => use(call).constant().low());
    assert.equal(program.entries().count(), 2);

    const imported = 'import {choose as pick} from "./other.js";export const value=pick("42");';
    const other = "export function choose(x:int32):int32{return 1/0;}export function choose(x:string):int32{return 42;}";
    const result = checkSource(new SourceProject(ProjectRoot.application(root()),
        [source(imported + good), new SourceInput(new ModuleKey("app", "other"), "other.ts", "src/other.ts", new TextEncoder().encode(other))], [], generous));
    assert.equal(result.kind(), Accepted);
    const client = observe(result.program());
    assert.equal(client.use(client.item(1)).constant().low(), 42);
});

test("recursive evaluation uses distinct scalar environments and no implementation-language recursion", () => {
    const deep = "const out=deep(5000);function deep(n:int32):int32{return n===0?1:deep(n-1)+1;}";
    assert.equal(value(deep).constant().low(), 5001);
    const mutual = "const out=f(12);function f(n:int32):int32{if(n===0)return 0;return g(n-1)+1;}" +
        "function g(n:int32):int32{return f(n);}";
    assert.equal(value(mutual).constant().low(), 12);
    const fact = "const out=fact(6)+fact(4);function fact(n:int32):int32{" +
        "const before=n;if(n===0)return 1;const tail=fact(n-1);return before*tail;}";
    assert.equal(value(fact).constant().low(), 744);
});

test("for step, while, local updates and exact transfers execute in the checked source order", () => {
    const sum = "const out=tri(10);function tri(n:int32):int32{let sum=0;" +
        "for(let i=1;i<=n;i+=1){if(i===5)continue;let j=0;while(j<i){j+=1;if(j>8)break;sum+=1;}}return sum;}";
    assert.equal(value(sum).constant().low(), 47);
    const fill = "const out=run(2);function run(n:int32):int32{let x:int32;if(n===2){x=2;}else{x=1;}" +
        "{const x=n+100;x;}for(;;){x+=1;if(x===5)break;}return x;}";
    assert.equal(value(fill).constant().low(), 5);
    const repeat = "const out=step(1)+step(2);function step(n:int32):int32{" +
        "let acc=0;for(let i=0;i<n;i+=1){const x=i+1;acc=acc+x;}return acc;}";
    assert.equal(value(repeat).constant().low(), 4);
    assert.equal(value("const out=run();function run():int32{main();return 4;}").constant().low(), 4);
});

test("only required execution may enter functions; immutable local inputs still need constant constituents", () => {
    const wrong = "function runtime():int32{return 7/0;}";
    accepted(wrong + "function ordinary():int32{return runtime();}");
    const hidden = "function previous():int32{return 2;}function read():int32{const n=previous();return comptime(n);}";
    denied(hidden, "CONST03");
    const explicit = "function read():int32{const n=comptime(previous());return comptime(n+1);}" +
        "function previous():int32{return 2;}";
    assert.equal(value("const result=read();" + explicit).constant().low(), 3);
    const typed = "function amount():uint32{return 32;}";
    accepted(typed + "function shift(n:int32):int32{return n<<amount();}");
    denied(typed + "function shift(n:int32):int32{return n<<comptime(amount());}", "NUM04");
    denied("const q=f();function f():int32{return missing;}", "BIND04");
    denied("const q=f();function f():int32{return false;}", "BODY02");
});

test("forward source dependencies resume at the held call and do not commit provisional body work", () => {
    const pending = "const out=compute(2);function compute(n:int32):int32{let sum=0;" +
        "while(true){sum+=comptime(add(2));if(sum>n)break;}return sum;}function add(x:int32):int32{return x+1;}";
    assert.equal(value(pending).constant().low(), 3);
    const branch = "const out=compute();function compute():int32{if(flag)return 33;}const flag=ready();" +
        "function ready():boolean{if(inner)return true;return false;}const inner=true;";
    assert.equal(value(branch).constant().low(), 33);
    const stack = "const out=first();function first():int32{return second+third;}const second=next();" +
        "function next():int32{return 19;}const third=late();function late():int32{return 23;}";
    assert.equal(value(stack).constant().low(), 42);
    const waiting = "const a=b;const b=foo(false);function foo(run:boolean):boolean{if(run){if(b)return true;}return false;}";
    assert.equal(value(waiting).constant().boolean(), false);
    const cold = "const flag=true||comptime(later());function later():boolean{return false;}";
    assert.equal(value(cold).constant().boolean(), true);
    denied("const q=f();function f():int32{const x=missing;return comptime(g());}function g():int32{return 1;}", "BIND04");
});

test("cyclic values do not become ordinary recursive entries or missing operands", () => {
    for (const text of [
        "const out:int32=f();function f():int32{return out;}",
        "const out:boolean=f();function f():boolean{if(out)return true;return false;}",
        "const a=b;const b=f();function f():boolean{return comptime(b);}",
        "const a=b;const b=f();function f():boolean{if(c)return true;return false;}const c=b;",
        "function f():int32{return comptime(f());}",
        "function f():int32{return comptime(g());}function g():int32{return comptime(f());}",
    ]) denied(text, "CONST02");
    accepted("function f():int32{return f();}");
});

test("a reached arithmetic failure preserves caller, call chain, exact cause and original operation", () => {
    const text = "const out=first();function first():int32{return fail(3);}function fail(n:int32):int32{return 1/(n-3);}";
    const error = denied(text, "CONST04");
    assert.equal(error.actual(), "ZeroDivisor");
    assert.equal(error.span().start(), text.indexOf("out"));
    const related = error.related();
    assert.equal(related.count(), 3);
    for (const [slot, fragment] of ["first()", "fail(3)", "1/(n-3)"].entries()) {
        assert.equal(related.at(slot).span().start(), text.indexOf(fragment));
    }
    const shift = denied("const out=shift(32);function shift(n:uint32):int32{return 1<<n;}", "CONST04");
    assert.equal(shift.actual(), "ShiftRange");
    const bounded = "const out=f(127);function f(n:int8):int8{return checked(n+1);}";
    assert.equal(denied(bounded, "CONST04").actual(), "Overflow");
    assert.equal(value("const out=f(127);function f(n:int8):int8{return n+1;}").constant().low(), 128);
    assert.equal(value("const out=f(0);function f(n:int32):int32{return n===0?5:1/0;}").constant().low(), 5);
});

function run(text: string, steps: number, frames: number, bytes: number, work = 100000) {
    const limits = new ProjectLimits(1, 1000, 200, 10, 32, work, 10, new EvaluationLimits(steps, frames, bytes));
    return check(text + good, limits);
}

test("call inputs and retained cursors share the one project account; a missing producer is never a fallback", () => {
    for (const [text, steps, frames, bytes] of [
        [square, 8, 5, 592],
        ["const a=f();function f():int32{const x=comptime(4);return x;}", 9, 4, 480],
    ] as const) {
        assert.equal(run(text, steps, frames, bytes).kind(), Accepted);
        for (const [less, depth, storage, dimension] of [[steps - 1, frames, bytes, "evaluationSteps"],
            [steps, frames - 1, bytes, "evaluationFrames"], [steps, frames, bytes - 1, "evaluationBytes"]] as const) {
            const result = run(text, less, depth, storage);
            assert.equal(result.kind(), Limited);
            assert.equal(result.limit().dimension(), dimension);
            assert.throws(() => result.program());
        }
    }
    for (let work = 0; work < 120; work += 1) {
        const result = run(square, 8, 5, 592, work);
        assert.equal(result.kind(), Limited);
        assert.equal(result.limit().dimension(), "work");
    }
    assert.equal(run(square, 8, 5, 592, 120).kind(), Accepted);
});

test("recursion and empty endless loops exhaust the correct resource instead of the implementation stack", () => {
    const recursion = "const out=again();function again():int32{return again();}";
    const loop = "const out=again();function again():int32{for(;;){}}";
    for (const [text, dimension, used] of [[recursion, "evaluationFrames", 20], [loop, "evaluationSteps", 100]] as const) {
        const result = run(text, 100, 20, 1000000);
        assert.equal(result.kind(), Limited);
        assert.equal(result.limit().dimension(), dimension);
        assert.equal(result.limit().used(), used);
        assert.throws(() => result.program());
    }
});

test("a diagnostic before a cold request wins before evaluation, even when the body can suspend", () => {
    const text = "function prior():void{missing;comptime(1);}" + good;
    const result = check(text, new ProjectLimits(1, 512, 100, 0, 50, 4000, 4, new EvaluationLimits(0, 1, 512)));
    assert.equal(result.kind(), Limited);
    assert.equal(result.limit().dimension(), "diagnostics");
    assert.equal(result.limit().site().operation(), "BIND04");
    const waiting = "function f():int32{missing;return comptime(g());}function g():int32{return 1;}" + good;
    const once = check(waiting, new ProjectLimits(1, 512, 100, 1, 50, 4000, 4, new EvaluationLimits(100, 30, 8192)));
    assert.equal(once.kind(), Rejected);
    assert.equal(once.diagnostics().count(), 1);
    assert.equal(once.diagnostics().at(0).code(), "BIND04");
});

const advance = "function next(n:mut<int32>):int32{n+=1;return n;}";

test("writable arguments borrow only evaluation-owned storage through nested and recursive calls", () => {
    const nested = "const out=test();" + advance + "function forward(n:mut<int32>):int32{return next((n));}" +
        "function test():int32{let n=0;const first=forward(n);const second=forward(n);return first*100+second*10+n;}";
    assert.equal(run(nested, 47, 10, 2928).kind(), Accepted);
    assert.equal(value(nested).constant().low(), 122);
    for (const [steps, depth, bytes, dimension] of [[46, 10, 2928, "evaluationSteps"],
        [47, 9, 2928, "evaluationFrames"], [47, 10, 2927, "evaluationBytes"]] as const) {
        const result = run(nested, steps, depth, bytes);
        assert.equal(result.kind(), Limited);
        assert.equal(result.limit().dimension(), dimension);
    }
    const recursive = "const out=f();function f():int32{let x=3;loop(x,3000);return x;}" +
        "function loop(n:mut<int32>,limit:int32):void{if(limit>0){n+=1;loop(n,limit-1);}}";
    assert.equal(value(recursive).constant().low(), 3003);
    const independent = "const out=f();function f():int32{let x=3;let y=0;sum(x,y);return x*10+y;}" +
        "function sum(a:mut<int32>,b:mut<int32>):void{a+=2;b=a;}";
    assert.equal(value(independent).constant().low(), 55);
    const conflict = independent.replace("sum(x,y)", "sum(x,x)");
    denied(conflict, "ACCESS03");
});

test("a writable parameter can replace the whole union or change only the proven scalar payload", () => {
    const payload = "const out=f();function f():int32{let x:int32|null=7;if(x!==null){next((x));return x;}return 0;}";
    assert.equal(value(payload + advance).constant().low(), 8);
    const whole = "const out=f();function f():int32{let x:int32|null=7;clear(x);return x??4;}" +
        "function clear(n:mut<int32|null>):void{n=null;}";
    assert.equal(value(whole).constant().low(), 4);
    const narrowed = whole.replace("x:int32|null=7", "x:int32=7");
    denied(narrowed, "ACCESS02");
});

test("eligibility does not excuse an illegal grant or import a caller's runtime storage", () => {
    for (const program of [
        "const result=true || next(1)===2;",
        "const result=true || comptime(true || next(1)===2);",
        "function f():boolean{return comptime(true || next(1)===2);}",
        "function f():int32{const x=2;return comptime(next(x));}",
        "const out=f(1);function f(x:int32):int32{return next(x);}",
    ]) denied(program + advance, "ACCESS01");
    denied("function run():int32{let x=1;return comptime(next(x));}" + advance, "CONST03");
    const overlapping = "function test(a:mut<int32>,b:mut<int32>):boolean{return true;}" +
        "function run():boolean{let x=1;return comptime(true||test(x,x));}";
    denied(overlapping, "ACCESS03");
    accepted("function run():boolean{let x=1;return comptime(true||next(x)===1);}" + advance);
});

test("required scalar type tests use the selected partition and preserve exact member domains", () => {
    const choose = "function choose(x:int32|string):int32{if(is<int32>(x))return x;return 7;}";
    assert.equal(value('const out=choose(3)+choose("a");' + choose).constant().low(), 10);
    for (const [argument, matching] of [["int8(5)", true], ["true", true], ["false", true],
        ["uint8(5)", false], ["5", false], ["null", false], ['"5"', false]] as const) {
        assert.equal(value("const out=comptime(is<int8|boolean>(" + argument + "));").constant().boolean(), matching);
    }
    assert.equal(value("const out=is<null>(null);").constant().boolean(), true);
});

test("a selected static method has no runtime class qualifier to execute", () => {
    const simple = "const out=MathBox.sum(4,6);class MathBox{static sum(a:int32,b:int32):int32{return a+b;}}";
    assert.equal(value(simple).constant().low(), 10);
    const setter = "const out=f();function f():int32{let x:int32=0;return MathBox.inc(x);}" +
        "class MathBox{static inc(n:mut<int32>):int32{n+=2;return n;}}";
    assert.equal(value(setter).constant().low(), 2);
    denied(simple.replace("a+b", "a/0"), "CONST04");
});
