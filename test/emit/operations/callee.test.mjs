import assert from "node:assert/strict";
import { test } from "node:test";
import { load, field, Program, target } from "../../program/build.mjs";
import { run } from "../../program/run.mjs";

test.before(load);

// Calls of function values and what a closure captures, as LLD 06 of the frontend describes them. A capture is a slot
// after the inputs. A call takes a loan of the place with the function, or a temporary.
function start() {
    const program = new Program(), { int32 } = program;
    return { program, int32, maps: program.callable([int32], int32) };
}
const value = (code, place, type) => code.copy(code.temporary(type ?? code.types[place[0]]), place);
const add = (code, left, right) => code.compute(code.temporary(code.program.int32), "Add", left, right);
function finish(code, name, from) {
    const out = code.output(code.types[from]);
    code.leave(out, from);
    return code.done(name, out);
}
// (b) => a + b
function adder(program) {
    const { int32 } = program, code = program.code(), b = code.input(int32), a = code.captured(int32), out = code.output(int32);
    code.leave(out, add(code, [a], [b]));
    return code.doneClosure(out);
}
// (b) => a = a + b, which gives the new number. With a loan of the number, or with a number of its own.
function counter(program, content) {
    const { int32 } = program, code = program.code(), b = code.input(int32), a = code.captured(int32, content), out = code.output(int32);
    const place = content === "value" ? [a] : [a, target(int32)];
    code.write(place, add(code, place, [b]));
    code.leave(out, value(code, place, int32));
    return code.doneClosure(out);
}
// Calls the function in a place, as the frontend writes it.
function invoke(code, place, inputs, content = "read") {
    const step = place.at(-1), type = place.length === 1 ? code.types[place[0]] : step[2] ?? step[1], { int32 } = code.program;
    return code.callValue(code.lend(code.temporary(type, content), place, content), inputs, code.temporary(int32));
}
const constant = (program, number) => ({ constant: program.number(number) });

test("each closure has its own captured number", async () => {
    const { program, int32, maps } = start(), adds = adder(program);
    const make = program.code(), a = make.input(int32), made = make.temporary(maps);
    const makes = finish(make, "adder", make.close(made, adds, [[make.move(make.temporary(int32), [a]), [a]]]));
    const code = program.code(), n = code.input(int32), x = code.local(maps), y = code.local(maps);
    code.write([x], code.call(makes, [value(code, [n])], code.temporary(maps)));
    code.write([y], code.call(makes, [constant(program, 10)], code.temporary(maps)));
    const first = invoke(code, [x], [constant(program, 1)]);
    const hundred = code.compute(code.temporary(int32), "Multiply", [first], 100);
    finish(code, "f", add(code, [hundred], [invoke(code, [y], [constant(program, 2)])]));
    const { api } = await run(program);
    assert.equal(api.f(3), 412);
});

test("a computed function is evaluated before its inputs", async () => {
    const { program, int32, maps } = start(), picks = program.callable([], maps), numbers = program.callable([], int32);
    const code = program.code(), pick = code.input(picks), next = code.input(numbers);
    const callee = code.callValue(pick, [], code.temporary(maps)), input = code.callValue(next, [], code.temporary(int32));
    finish(code, "f", code.callValue(callee, [input], code.temporary(int32)));
    const { api, text } = await run(program), trace = [];
    const seen = api.f(() => { trace.push("pick"); return n => { trace.push("call"); return n * 2; }; }, () => { trace.push("next"); return 4; });
    assert.equal(seen, 8);
    assert.deepEqual(trace, ["pick", "next", "call"]);
    assert.match(text, /return \S+\(\)\(\S+\(\)\);/);
});

test("a function is chosen and then called", async () => {
    const { program, int32, maps } = start(), { truth } = program, adds = adder(program);
    const other = program.code(), n = other.input(int32), twice = finish(other, "twice", add(other, [n], [n]));
    const code = program.code(), which = code.input(truth), a = code.input(int32), callee = code.temporary(maps);
    code.choose([which], () => code.write([callee], code.close(code.temporary(maps), adds, [[value(code, [a]), [a]]])),
        () => code.writeConstant([callee], program.functionValue(maps, twice)));
    finish(code, "f", code.callValue(callee, [constant(program, 5)], code.temporary(int32)));
    const { api } = await run(program);
    assert.deepEqual([api.f(true, 3), api.f(false, 3)], [8, 10]);
});

test("a loan of a function is called, also if a function can replace it", async () => {
    for (const replaced of [false, true]) {
        const { program, int32, maps } = start(), counts = counter(program, "value");
        const other = program.code(), n = other.input(int32), twice = finish(other, "twice", add(other, [n], [n]));
        const swap = program.code(), to = swap.input(maps, "change");
        swap.writeConstant([to, target(maps)], program.functionValue(maps, twice));
        const swaps = swap.done("swap");
        // run(k: mut<F>) { k(1); return k(2); }, and between the calls it can replace k.
        const runs = program.code(), k = runs.input(maps, "change");
        invoke(runs, [k, target(maps)], [constant(program, 1)], "change");
        if (replaced) runs.call(swaps, [runs.loan([k, target(maps)], maps)]);
        const runner = finish(runs, "run", invoke(runs, [k, target(maps)], [constant(program, 2)], "change"));
        const code = program.code(), a = code.input(int32), named = code.local(maps), total = code.local(int32);
        code.close(named, counts, [[code.move(code.temporary(int32), [a]), [a]]]);
        code.write([total], code.call(runner, [code.loan([named], maps)], code.temporary(int32)));
        const again = code.call(runner, [code.loan([named], maps)], code.temporary(int32));
        const shifted = code.compute(code.temporary(int32), "Multiply", [total], 1000);
        finish(code, "f", add(code, [shifted], [again]));
        const { api, text } = await run(program);
        assert.equal(/\](\.value)?\(1\);/.test(text), replaced, text);
        assert.equal(api.f(5), replaced ? 4004 : 8011);
    }
});

test("a function in a field is called through a loan of its object", async () => {
    const { program, int32, maps } = start(), row = program.record("Row", { act: maps, count: int32 });
    const code = program.code(), it = code.input(row, "read");
    finish(code, "f", invoke(code, [it, target(row), field(0, maps)], [value(code, [it, target(row), field(1, int32)], int32)]));
    const { api } = await run(program);
    assert.equal(api.f({ act: n => n * 2, count: 21 }), 42);
});

test("only the captured field is held, and the one beside it can change", async () => {
    const { program, int32, maps } = start(), pair = program.record("Pair", { n: int32, m: int32 }), counts = counter(program, "change");
    const code = program.code(), p = code.input(pair, "change"), k = code.local(maps), n = [p, target(pair), field(0, int32)], m = [p, target(pair), field(1, int32)];
    code.close(k, counts, [[code.loan(n, int32), n]]);
    code.scope(() => code.writeConstant(m, program.number(3)));
    code.scope(() => invoke(code, [k], [value(code, m, int32)], "change"));
    finish(code, "f", invoke(code, [k], [constant(program, 1)], "change"));
    const { api, text } = await run(program), row = { n: 10, m: 0 };
    assert.equal(api.f(row), 14);
    assert.deepEqual(row, { n: 14, m: 3 });
    assert.doesNotMatch(text, /let /);
});

test("a captured object is moved out and replaced in each call", async () => {
    const { program, int32 } = start(), box = program.record("Box", { n: int32 }), gives = program.callable([int32], box);
    const body = program.code(), n = body.input(int32), it = body.captured(box), old = body.local(box), out = body.output(box);
    body.move(old, [it]);
    const made = body.begin(body.temporary(box));
    body.write([made, field(0, int32)], value(body, [n]));
    body.complete(made);
    body.write([it], made);
    body.leave(out, body.move(body.temporary(box), [old]));
    const swaps = body.doneClosure(out), code = program.code(), from = code.input(box);
    finish(code, "make", code.close(code.temporary(gives), swaps, [[code.move(code.temporary(box), [from]), [from]]]));
    const { api } = await run(program), swap = api.make({ n: 1 });
    const seen = [swap(2), swap(3), swap(4)];
    assert.deepEqual(seen, [{ n: 1 }, { n: 2 }, { n: 3 }]);
});

test("a moving closure in a closure has its own number for each call of the outer one", async () => {
    const { program, int32, maps } = start(), makes = program.callable([int32], maps), counts = counter(program, "value");
    const outer = program.code(), n = outer.input(int32), base = outer.captured(int32), out = outer.output(maps);
    const both = add(outer, [base], [n]);
    outer.leave(out, outer.close(outer.temporary(maps), counts, [[both, [n]]]));
    const work = outer.doneClosure(out), code = program.code(), from = code.input(int32);
    finish(code, "make", code.close(code.temporary(makes), work, [[code.move(code.temporary(int32), [from]), [from]]]));
    const { api } = await run(program), make = api.make(100), one = make(1), two = make(2);
    assert.deepEqual([one(1), one(1), two(1), one(1)], [102, 103, 103, 104]);
});

test("one source of a closure in two instances has two closures", async () => {
    const { program, int32, maps } = start();
    const functions = [adder(program), adder(program)].map((body, at) => {
        const make = program.code(), a = make.input(int32);
        return finish(make, "make", make.close(make.temporary(maps), body, [[make.compute(make.temporary(int32), "Multiply", [a], at + 1), [a]]]));
    });
    const code = program.code(), from = code.input(int32), calls = functions.map(make => {
        const k = code.local(maps);
        code.write([k], code.call(make, [value(code, [from])], code.temporary(maps)));
        return k;
    });
    finish(code, "f", add(code, [invoke(code, [calls[0]], [constant(program, 0)])], [invoke(code, [calls[1]], [constant(program, 0)])]));
    const { api } = await run(program);
    assert.equal(api.f(7), 21);
});
