import assert from "node:assert/strict";
import { test } from "node:test";
import { load, field, Program, shared, target } from "../../program/build.mjs";
import { random } from "../../program/source.mjs";
import { run } from "../../program/run.mjs";

test.before(load);

test("a record type is an object with its own field names, and a copy is another object", async () => {
    const program = new Program(), { int32, text } = program;
    const cat = program.shape({ name: text, age: int32 });
    const code = program.code(), value = code.input(cat, "change"), out = code.output(cat);
    code.leave(out, code.copy(code.temporary(cat), [value, target(cat)]));
    program.entry("copied", code.done("copied", out, cat));
    const other = program.code(), changed = other.input(cat, "change");
    other.writeConstant([changed, target(cat), field(0, int32)], program.number(9));
    other.end();
    program.entry("change", other.done("change"));
    const { api } = await run(program);
    const object = { age: 3, name: "a" }, copy = api.copied(object);
    api.change(object);
    assert.deepEqual([object, copy], [{ age: 9, name: "a" }, { age: 3, name: "a" }]);
});

test("a record type and a class have a shared field", async () => {
    const program = new Program(), { int32, text } = program;
    const cat = program.shape({ name: text, age: int32 }), dog = program.record("Dog", { name: text, age: int32 });
    const either = program.union(cat, dog), age = shared("age", int32, [[cat, 0], [dog, 1]]);
    const code = program.code(), value = code.input(either, "read"), out = code.output(int32);
    code.leave(out, code.copy(code.temporary(int32), [value, target(either), age]));
    program.entry("age", code.done("age", out, int32));
    const next = program.code(), input = next.input(either, "change"), years = next.input(int32);
    next.write([input, target(either), age], years);
    next.end();
    program.entry("setAge", next.done("setAge"));
    const { api, text: written } = await run(program);
    assert.match(written, /\.value\.age;/);
    const numbers = random(7);
    for (let count = 0; count < 4; count += 1) {
        const age = numbers.next().value % 100, name = "n";
        const pet = { tag: count, value: count % 2 === 0 ? { age, name } : { name, age } };
        assert.equal(api.age(pet), age);
        api.setAge(pet, 12);
        assert.deepEqual(pet.value, { age: 12, name });
    }
});

test("two views of one object compare equal even with different interface wrappers", async () => {
    const program = new Program();
    const cell = program.reference("Cell", { size: program.int32 });
    const view = program.view(), delivery = program.delivery(cell, view, []);
    const code = program.code(), first = code.input(cell, "read"), second = code.input(cell, "read");
    const show = input => code.show(code.temporary(view, "read"), delivery, input, "read");
    const compared = code.temporary(program.truth);
    code.identity(compared, [show(first), target(view)], [show(second), target(view)]);
    const out = code.output(program.truth);
    code.leave(out, compared);
    program.entry("same", code.done("same", out, program.truth));
    const { api } = await run(program);
    const object = { size: 3 };
    assert.equal(api.same(object, object), true);
    assert.equal(api.same(object, { size: 3 }), false);
});

test("the sum of two fixed fields can exceed shared storage even when each fits", () => {
    const program = new Program(), code = program.code();
    const block = program.array(program.int32, 536870912);
    const one = program.mutex(program.shape({ a: block }));
    const both = program.mutex(program.shape({ a: block, b: block }));
    code.input(one, "read");
    code.input(both, "read");
    code.done("inspect");
    program.forWorker();
    const memory = program.layout(true);
    assert.equal(memory.way(one), "across");
    assert.equal(memory.way(both), "local");
});
