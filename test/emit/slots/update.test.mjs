import assert from "node:assert/strict";
import { test } from "node:test";
import { load, arm, element, field, Program, target } from "../../program/build.mjs";
import { run } from "../../program/run.mjs";

test.before(load);

function start() {
    const program = new Program(), { int32 } = program, pixel = program.record("Pixel", { red: int32, blue: int32 });
    return { program, int32, pixel, box: program.record("Box", { inside: pixel, last: int32 }) };
}

const copy = (code, place) => code.copy(code.temporary(code.program.int32), place);
// place += value(), as the frontend writes it: the place is borrowed once.
function update(code, place, value) {
    const { int32 } = code.program, held = [code.loan(place, int32), target(int32)], before = copy(code, held);
    code.write(held, code.compute(code.temporary(int32), "Add", [before], value(), { mode: "sure" }));
}
function finish(code, name, from) {
    const out = code.output(code.types[from]);
    code.leave(out, from);
    return code.done(name, out);
}

test("a variable, a field and an input are changed in place", async () => {
    const { program, int32, pixel, box } = start();
    const count = program.code(), n = count.input(int32), sum = count.local(int32);
    count.write([sum], copy(count, [n]));
    update(count, [sum], () => 1);
    update(count, [sum], () => [n]);
    finish(count, "count", copy(count, [sum]));
    const deep = program.code(), it = deep.input(box, "change");
    update(deep, [it, target(box), field(0, pixel), field(1, int32)], () => 5);
    deep.done("deep");
    const by = program.code(), number = by.input(int32, "change");
    update(by, [number, target(int32)], () => 7);
    const add = by.done("by");
    const outer = program.code(), first = outer.input(box, "change");
    outer.call(add, [outer.loan([first, target(box), field(1, int32)], int32)]);
    outer.done("outer");
    const { api, text } = await run(program), given = { inside: { red: 1, blue: 2 }, last: 3 };
    assert.equal(api.count(4), 9);
    api.deep(given);
    api.outer(given);
    assert.deepEqual(given, { inside: { red: 1, blue: 7 }, last: 10 });
    // No array for the variable, no constant for the loan.
    assert.match(text, /(\S+) = \1 \+ 1;/);
    assert.match(text, /(\S+)\.inside\.blue = \1\.inside\.blue \+ 5;/);
    assert.doesNotMatch(text, /\[0\]/);
});

test("the index and the beginning of the place are computed once and before the value", async () => {
    const { program, int32 } = start(), row = program.array(int32, 3);
    const next = program.callable([], int32), rows = program.callable([], row, "change");
    const code = program.code(), at = code.input(next), value = code.input(next), find = code.input(rows);
    const list = code.callValue(find, [], code.temporary(row, "change")), index = code.callValue(at, [], code.temporary(int32));
    update(code, [list, target(row), element(index, int32)], () => [code.callValue(value, [], code.temporary(int32))]);
    code.done("change");
    const { api } = await run(program), numbers = [1, 2, 3], seen = [];
    api.change(() => { seen.push("index"); return 1; }, () => { seen.push("value"); return 10; }, keys => { seen.push("list"); if (keys) keys[0] = 0; return keys ? [numbers] : numbers; });
    assert.deepEqual([numbers, seen], [[1, 12, 3], ["list", "index", "value"]]);
});

test("a loan that a function returns has an address if the number is replaced through it", async () => {
    const { program, int32, pixel } = start();
    const find = program.code(), it = find.input(pixel, "change"), out = find.output(int32, "change");
    find.leave(out, find.loan([it, target(pixel), field(1, int32)], int32));
    const blue = find.done("blue", out, int32, "change");
    const code = program.code(), given = code.input(pixel, "change");
    const found = code.call(blue, [code.loan([given, target(pixel)], pixel)], code.temporary(int32, "change"));
    update(code, [found, target(int32)], () => 3);
    code.done("change");
    const { api } = await run(program), one = { red: 1, blue: 2 };
    api.change(one);
    assert.deepEqual(one, { red: 1, blue: 5 });
});

test("a closure changes a captured variable in place, also from a closure inside it", async () => {
    const { program, int32 } = start(), action = program.callable([]);
    const inner = program.code(), deep = inner.captured(int32, "change");
    update(inner, [deep, target(int32)], () => 1);
    const last = inner.doneClosure(), outer = program.code(), it = outer.captured(int32, "change"), named = outer.local(action);
    update(outer, [it, target(int32)], () => 10);
    outer.close(named, last, [[outer.loan([it, target(int32)], int32), [it, target(int32)]]]);
    outer.callValue(named, []);
    const body = outer.doneClosure();
    const code = program.code(), n = code.input(int32), held = code.local(action);
    code.close(held, body, [[code.loan([n], int32), [n]]]);
    code.callValue(held, []);
    code.callValue(held, []);
    finish(code, "count", copy(code, [n]));
    const { api, text } = await run(program);
    assert.equal(api.count(1), 23);
    assert.doesNotMatch(text, /\[/);
});

test("the place is known after a try that contains the loan", async () => {
    // The scope releases `file` if the first call fails. Its try ends before the value is stored.
    const { program, int32 } = start(), row = program.array(int32, 3), log = program.record("Log", { count: int32 });
    const file = program.record("File", { log: [log, "change"] }), hook = program.code(), self = hook.input(file, "change");
    update(hook, [self, target(file), field(0, log), target(log), field(0, int32)], () => 1);
    program.cleanup(file, [], hook.done("close"));
    const next = program.callable([], int32), code = program.code(), list = code.input(row, "change"), at = code.input(next), given = code.input(file);
    let first, second, last;
    code.scope(() => {
        const own = code.local(file);
        code.write([own], code.move(code.temporary(file), [given]));
        const index = code.callValue(at, [], code.temporary(int32));
        first = code.last();
        update(code, [list, target(row), element(index, int32)], () => {
            const value = code.callValue(at, [], code.temporary(int32));
            second = code.last();
            return [value];
        });
        last = code.last();
        const steps = [{ place: [own], type: file }];
        code.facts({ exits: [[[first, "failed", steps], [second, "failed", steps], [last, "completed", steps]]] });
    });
    code.done("change");
    const { api } = await run(program), numbers = [1, 2, 3], events = { count: 0 };
    api.change(numbers, () => 2, { log: events });
    assert.deepEqual([numbers, events.count], [[1, 2, 5], 1]);
    assert.throws(() => api.change(numbers, () => { throw new Error("no"); }, { log: events }), /no/);
    assert.equal(events.count, 2);
});

test("the arm of a union is changed in place", async () => {
    const { program, int32 } = start(), { text, absence } = program, wide = program.union(int32, text, absence), tagged = program.union(int32, program.float64);
    for (const [name, type] of [["plain", wide], ["marked", tagged]]) {
        const code = program.code(), it = code.input(type), slot = code.local(type);
        code.write([slot], code.move(code.temporary(type), [it]));
        update(code, [slot, arm(int32)], () => 1);
        finish(code, name, code.move(code.temporary(type), [slot]));
    }
    const { api } = await run(program);
    assert.equal(api.plain(4), 5);
    assert.deepEqual(api.marked({ tag: 1, value: 4 }), { tag: 1, value: 5 });
});

test("a union becomes a larger one, from some of its arms and through a loan for reading", async () => {
    const { program, int32, pixel, box } = start(), { text, absence, float64 } = program;
    const few = program.union(int32, float64), more = program.union(int32, float64, text, absence), plain = program.union(int32, text);
    const classes = program.union(pixel, box), either = program.union(pixel, box, absence);
    const add = (name, from, to, read = false) => {
        const code = program.code(), it = code.input(from, read ? "read" : "value"), content = read ? "read" : "value";
        const value = read ? code.lend(code.temporary(from, "read"), [it, target(from)], "read") : code.move(code.temporary(from), [it]);
        const out = code.output(to, content);
        code.leave(out, code.widen(code.temporary(to, content), from, value));
        code.done(name, out, to, content);
    };
    add("tagged", few, more);
    add("lent", few, more, true);
    add("each", plain, more);
    add("eachLent", plain, more, true);
    add("classes", classes, either, true);
    // The storage has absence as well, and the destination does not: a test excluded it before.
    add("without", more, few);
    // Only the integer reaches this conversion. Its source is untagged and the destination needs a tag.
    add("integer", plain, few);
    const { api } = await run(program), one = { tag: 1, value: 4 };
    for (const name of ["tagged", "lent", "without", "classes"]) assert.equal(api[name](one), one);
    assert.deepEqual(api.integer(4), one);
    assert.equal(api.each("a").value, "a");
    assert.deepEqual(api.eachLent("a"), api.each("a"));
    assert.notEqual(api.each(4).tag, api.each("a").tag);
});

test("nothing is written for a held place", async () => {
    const { program, int32, pixel } = start(), row = program.array(int32, 3), next = program.callable([], int32);
    const code = program.code(), it = code.input(pixel, "change"), list = code.input(row), value = code.input(next);
    const number = code.held([it, target(pixel)], () => code.callValue(value, [], code.temporary(int32)));
    code.write([it, target(pixel), field(1, int32)], number);
    const index = code.held([list], () => code.callValue(value, [], code.temporary(int32)));
    // Right after each other, so that the slot of the pin could be an open expression.
    code.held([list], () => {});
    finish(code, "change", copy(code, [list, element(index, int32)]));
    const { api, text } = await run(program), one = { red: 1, blue: 2 };
    let count = 0;
    assert.equal(api.change(one, [4, 5, 6], () => count += 1), 6);
    assert.deepEqual(one, { red: 1, blue: 1 });
    assert.ok((text.match(/^ +(const|let) /gm) ?? []).length <= 2, text);
});

test("a nullable projection of a tagged field reads its containing value once", async () => {
    const { program, int32 } = start();
    const type = program.union(int32, program.float64, program.absence);
    const part = program.union(int32, program.absence), box = program.record("Boxed", { value: type });
    const code = program.code(), it = code.input(box);
    const value = code.copy(code.temporary(part), [it, field(0, type), arm(part)]);
    finish(code, "read", value);
    const { api } = await run(program);
    let reads = 0;
    const get = value => api.read({ get value() { reads += 1; return value; } });
    assert.deepEqual([get(null), get({ tag: 1, value: 8 }), reads], [null, 8, 2]);
});

test("a single return after two assignments uses the stored key of the result", async () => {
    const { program, int32, pixel } = start(), find = program.code();
    const it = find.input(pixel, "change"), red = find.input(program.truth), out = find.output(int32, "change");
    const choose = index => find.write([out], find.loan([it, target(pixel), field(index, int32)], int32));
    find.choose([red], () => choose(0), () => choose(1));
    find.end();
    const selected = find.done("select", out, int32, "change");
    const code = program.code(), given = code.input(pixel, "change"), flag = code.input(program.truth);
    const found = code.call(selected, [code.loan([given, target(pixel)], pixel), flag], code.temporary(int32, "change"));
    update(code, [found, target(int32)], () => 3);
    code.done("change");
    const { api } = await run(program), one = { red: 1, blue: 2 };
    api.change(one, true);
    assert.deepEqual(one, { red: 4, blue: 2 });
    api.change(one, false);
    assert.deepEqual(one, { red: 4, blue: 5 });
});

test("a settled input and a computed value cross the same cleanup", async () => {
    const { program, int32 } = start(), log = program.record("Log", { count: int32 });
    const file = program.record("File", { log: [log, "change"] }), hook = program.code(), self = hook.input(file, "change");
    update(hook, [self, target(file), field(0, log), target(log), field(0, int32)], () => 1);
    program.cleanup(file, [], hook.done("close"));
    const next = program.callable([], int32), code = program.code(), number = code.input(int32);
    const at = code.input(next), given = code.input(file), out = code.output(int32);
    code.scope(() => {
        const own = code.local(file);
        code.write([own], code.move(code.temporary(file), [given]));
        code.callValue(at, [], code.temporary(int32));
        const first = code.last(), saved = copy(code, [number]);
        const value = code.callValue(at, [], code.temporary(int32)), second = code.last();
        const sum = code.compute(code.temporary(int32), "Add", [saved], [value], { mode: "sure" });
        const leave = code.leave(out, sum);
        const steps = [{ place: [own], type: file }];
        code.facts({ exits: [[[first, "failed", steps], [second, "failed", steps], [leave, "left", steps]]] });
    });
    code.done("sum", out);
    const { api } = await run(program), events = { count: 0 };
    let calls = 0;
    assert.equal(api.sum(7, () => ++calls, { log: events }), 9);
    assert.deepEqual([calls, events.count], [2, 1]);
    assert.throws(() => api.sum(8, () => { if (++calls === 4) throw new Error("no"); return 1; }, { log: events }), /no/);
    assert.deepEqual([calls, events.count], [4, 2]);
});
