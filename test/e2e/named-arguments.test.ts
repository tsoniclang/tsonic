import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, EvaluationLimits, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const width = "function width<N extends comptime<uint32>>():uint32{return N;}";

function accept(text: string) {
    const result = check(text + width + good);
    assert.equal(result.kind(), Accepted, text);
    return result.program();
}

function refuse(text: string, expected: string) {
    const result = check(text + width + good);
    assert.equal(result.kind(), Rejected, text);
    assert.throws(() => result.program());
    assert.equal(result.diagnostics().count(), 1, text);
    const issue = result.diagnostics().at(0);
    assert.equal(issue.code(), expected, text);
    return issue;
}

test("static selection chooses the correct namespace even with a same-named type and value", () => {
    const program = accept("type size=string;const size=uint32(3);const ordinary=test<size>();const named=width<size>();" +
        'function test<T>():boolean{return is<T>("text");}');
    const { use, item, child } = observe(program);
    const ordinary = use(child(child(child(item(2), 1), 1), 0));
    const named = use(child(child(child(item(3), 1), 1), 0));
    assert.equal(ordinary.kind(), "TypeName");
    assert.equal(ordinary.declaration().same(use(item(0)).declaration()), true);
    assert.equal(named.kind(), "StaticArgument");
    assert.equal(named.declaration().same(use(item(1)).declaration()), true);
    assert.throws(() => named.local());
    assert.equal(use(item(2)).constant().boolean(), true);
    assert.equal(use(item(3)).constant().low(), 3);
    accept("interface size{}const size:uint32=4;const out=width<size>();");
    accept("type size<T extends Copyable>=T;const size:uint32=4;const out=width<size>();");
    const overload = "function width<T>():uint32{return uint32(1);}";
    refuse("type size=boolean;const size=uint32(3);const result=width<size>();" + overload, "CALL04");
    const bad = "const size:int32=3;const result=width<size>();";
    const issue = refuse(bad, "KIND03");
    assert.equal(issue.span().start(), bad.lastIndexOf("size"));
});

test("immutable local inputs retain lexical identity and require constant constituents", () => {
    const text = "const extent=uint32(9);const out=read();" +
        "function read():uint32{const extent=uint32(1);const total=extent+2;return width<total>();}";
    const program = accept(text);
    const { use, item, child } = observe(program);
    assert.equal(use(item(1)).constant().low(), 3);
    const body = program.entry(use(item(2)).entry()).value().body();
    const call = child(child(body, 2), 0);
    const argument = use(child(child(call, 1), 0));
    assert.equal(argument.kind(), "StaticArgument");
    assert.equal(argument.local().same(child(body, 1)), true);
    assert.throws(() => argument.declaration());
    assert.equal(argument.type().same(use(call).typeArgument(0)), true);
    assert.equal(program.type(argument.type()).value().staticLow(), 3);
    const request = "const value=read();function read():uint32{const extent=comptime(width<8>());return width<extent>();}";
    const checked = observe(accept(request));
    assert.equal(checked.use(checked.item(0)).constant().low(), 8);
    refuse(request.replace("comptime(width<8>())", "width<8>()"), "KIND03");
    refuse(text.replace("const extent=uint32(1)", "let extent=uint32(1)"), "KIND03");
    refuse("const extent:uint32=9;function f(extent:uint32):uint32{return width<extent>();}", "KIND03");
    refuse("function f(arg:uint32):uint32{const size=true?uint32(4):arg;return width<size>();}", "KIND03");
    const template = "function read<N extends comptime<uint32>>():uint32{const alias=N;return width<alias>();}";
    const forward = observe(accept("const left=read<3>();const right=read<8>();" + template));
    assert.equal(forward.use(forward.item(0)).constant().low(), 3);
    assert.equal(forward.use(forward.item(1)).constant().low(), 8);
});

test("type and value dependencies report only genuine request sites and preserve unrelated producer errors", () => {
    const cycle = "const out=width<size>();const size=width<out>();";
    const issue = refuse(cycle, "CONST02");
    assert.equal(issue.span().start(), cycle.indexOf("out"));
    assert.equal(issue.related().count(), 2);
    assert.equal(issue.related().at(0).span().start(), cycle.indexOf("size"));
    assert.equal(issue.related().at(1).span().start(), cycle.lastIndexOf("out"));
    const nested = "const out=width<extent>();const extent=comptime(helper());function helper():uint32{return out;}";
    const trace = refuse(nested, "CONST02").related();
    assert.equal(trace.count(), 3);
    assert.equal(trace.at(0).span().start(), nested.indexOf("extent"));
    assert.equal(trace.at(1).span().start(), nested.indexOf("helper"));
    assert.equal(trace.at(2).span().start(), nested.lastIndexOf("out"));
    const supplied = "const out:uint32=width<x>();const x:uint32=true?3:out;";
    const lazy = observe(accept(supplied));
    assert.equal(lazy.use(lazy.item(0)).constant().low(), 3);
    const delayed = "const out:uint32=helper();function helper():uint32{const slot:uint32=true?uint32(3):out;return width<slot>();}";
    const selected = observe(accept(delayed));
    assert.equal(selected.use(selected.item(0)).constant().low(), 3);
    refuse(delayed.replace("true?", "false?"), "CONST02");
    refuse("const out=width<slot>();const slot=side();function side():uint32{const result=width<out>();return uint32(3);}", "CONST02");
    refuse("const out:uint32=helper(false);function helper(flag:boolean):uint32{if(flag)return width<out>();return uint32(1);}", "CONST02");
    refuse("const out=width<extent>();const extent:uint32=1/0;", "CONST04");
    refuse("const out=width<extent>();const extent:uint32=true;", "BODY02");
    refuse("const out=width<extent>();const extent:uint32=missing;", "BIND04");
});

test("an initializer can wait for a value which needs a body which needs another initializer", () => {
    const text = "const out=width<extent>();const extent:uint32=helper();function helper():uint32{const result=other;return result;}const other=width<value>();const value=uint32(5);" + width + good;
    const run = (work: number, steps: number, frames: number, bytes: number) =>
        check(text, new ProjectLimits(1, text.length, 300, 10, 100, work, 3, new EvaluationLimits(steps, frames, bytes)));
    const result = run(289, 17, 7, 960);
    assert.equal(result.kind(), Accepted);
    const view = observe(result.program());
    assert.equal(view.use(view.item(0)).constant().low(), 5);
    assert.equal(result.program().entries().count(), 3);
    for (const [name, limit] of [["work", 289], ["evaluationSteps", 17], ["evaluationFrames", 7], ["evaluationBytes", 960]] as const) {
        for (let cut = 0; cut < limit; cut += 1) {
            const outcome = run(name === "work" ? cut : 289, name === "evaluationSteps" ? cut : 17,
                name === "evaluationFrames" ? cut : 7, name === "evaluationBytes" ? cut : 960);
            assert.equal(outcome.kind(), Limited, name + " " + cut);
            assert.equal(outcome.limit().dimension(), name);
            assert.equal(outcome.limit().ceiling(), cut);
            assert.throws(() => outcome.program());
        }
    }
});

test("deep forward named input chains do not grow the host call stack", () => {
    const count = 2500;
    const links = Array.from({ length: count }, (_, index) => `const n${index}=width<n${index + 1}>();`);
    const program = accept(links.join("") + `const n${count}=uint32(3);`);
    const { use, item } = observe(program);
    assert.equal(use(item(0)).constant().low(), 3);
    assert.equal(program.entries().count(), 2);
});
