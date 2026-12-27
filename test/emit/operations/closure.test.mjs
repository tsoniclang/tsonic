import assert from "node:assert/strict";
import { test } from "node:test";
import { load, element, field, target } from "../../program/build.mjs";
import { add, counter, finish, reader, setter, start, value } from "../../program/closures.mjs";
import { run } from "../../program/run.mjs";

test.before(load);

test("a loan of a variable is the variable", async () => {
    const { program, int32, takes, reads } = start();
    const count = counter(program), look = reader(program, "read");
    const code = program.code(), first = code.input(int32), sum = code.local(int32), named = code.local(takes);
    code.write([sum], value(code, [first]));
    code.close(named, count, [[code.loan([sum], int32), [sum]]]);
    for (const number of [2, 3]) code.callValue(named, [{ constant: program.number(number) }]);
    const again = code.local(reads);
    code.close(again, look, [[code.lend(code.temporary(int32, "read"), [sum], "read"), [sum]]]);
    finish(code, "sum", add(code, [code.callValue(again, [], code.temporary(int32))], [sum]));
    const { text, api } = await run(program);
    assert.equal(api.sum(10), 31);
    assert.match(text, /let \$2 = \S+;/);
    assert.doesNotMatch(text, /\[|const \$\d+ = \$\d+;/);
});

test("an input that a closure assigns keeps its variable", async () => {
    const { program, int32, takes } = start(), count = counter(program);
    const code = program.code(), sum = code.input(int32), named = code.local(takes);
    code.close(named, count, [[code.loan([sum], int32), [sum]]]);
    // The value before the call is needed after it.
    const before = value(code, [sum]);
    code.callValue(named, [{ constant: program.number(5) }]);
    finish(code, "both", add(code, [before], [sum]));
    const { api } = await run(program);
    assert.equal(api.both(1), 7);
});

test("the place of a loan keeps its base and its index", async () => {
    const { program, int32, takes } = start(), row = program.array(int32, 3), rows = program.record("Rows", { inside: row });
    const count = counter(program);
    const code = program.code(), it = code.input(rows, "change"), index = code.local(int32), named = code.local(takes);
    code.writeConstant([index], program.number(1));
    const place = [it, target(rows), field(0, row), element(index, int32)];
    code.close(named, count, [[code.loan(place, int32), place]]);
    code.writeConstant([index], program.number(2));
    code.callValue(named, [{ constant: program.number(5) }]);
    code.callValue(named, [{ constant: program.number(5) }]);
    code.write([it, target(rows), field(0, row), element(index, int32)], value(code, [index]));
    code.done("change");
    const { text, api } = await run(program), given = { inside: [1, 1, 1] };
    api.change(given);
    assert.deepEqual(given.inside, [1, 11, 2]);
    assert.match(text, /\$1\.inside\[\$\d+\] = /);
});

test("an index that is computed for the loan gets a constant", async () => {
    const { program, int32, takes } = start(), row = program.array(int32, 3), count = counter(program);
    const code = program.code(), it = code.input(row, "change"), n = code.input(int32), named = code.local(takes);
    const place = [it, target(row), element(add(code, [n], 1), int32)];
    code.close(named, count, [[code.loan(place, int32), place]]);
    code.callValue(named, [{ constant: program.number(5) }]);
    code.done("change");
    const { api } = await run(program), given = [1, 1, 1];
    api.change(given, 1);
    assert.deepEqual(given, [1, 1, 6]);
});

test("a copy that nobody changes uses the variable", async () => {
    const { program, int32, reads } = start(), look = reader(program);
    const code = program.code(), n = code.input(int32);
    finish(code, "later", close(code, reads, look, n));
    const { text, api } = await run(program);
    assert.equal(api.later(4)(), 5);
    assert.match(text, /return \(\) => \{\n\s+const \$\d+ = \$1 \+ 1;/);
});

test("a copy of a variable that changes later is a value of its own", async () => {
    const { program, int32, reads } = start(), look = reader(program);
    const code = program.code(), n = code.input(int32), named = code.local(reads);
    code.close(named, look, [[value(code, [n]), [n]]]);
    code.writeConstant([n], program.number(100));
    finish(code, "sum", add(code, [code.callValue(named, [], code.temporary(int32))], [n]));
    const { api } = await run(program);
    assert.equal(api.sum(4), 105);
});

test("a closure that changes its own copy does not change the original", async () => {
    const { program, int32 } = start(), counts = program.callable([], int32);
    const body = program.code(), own = body.captured(int32), out = body.output(int32);
    body.write([own], add(body, [own], 1));
    body.leave(out, value(body, [own]));
    const next = body.doneClosure(out);
    const code = program.code(), n = code.input(int32), named = code.local(counts), both = program.array(int32, 3);
    code.close(named, next, [[value(code, [n]), [n]]]);
    const calls = [0, 1].map(() => code.callValue(named, [], code.temporary(int32)));
    finish(code, "row", code.items(code.temporary(both), [...calls, value(code, [n])]));
    const { api } = await run(program);
    assert.deepEqual([...api.row(7)], [8, 9, 7]);
});

// A new closure with a copy of the variable.
function close(code, type, body, from) {
    const copy = value(code, [from]);
    return code.close(code.temporary(type), body, [[copy, [from]]]);
}

test("every round of a loop has its own variable", async () => {
    const { program, int32, reads } = start(), look = reader(program), three = program.array(reads, 3);
    const code = program.code(), index = code.local(int32), row = code.local(three);
    code.writeConstant([index], program.number(0));
    code.items(row, [0, 1, 2].map(() => close(code, reads, look, index)));
    code.loop(mark => {
        code.choose([code.compare(code.temporary(program.truth), "less", [index], 3)], () => {}, () => code.break(mark));
        code.write([row, element(index, reads)], close(code, reads, look, index));
    }, () => code.write([index], add(code, [index], 1)));
    finish(code, "rows", code.move(code.temporary(three), [row]));
    const { api } = await run(program);
    assert.deepEqual(api.rows().map(read => read()), [1, 2, 3]);
});

test("a copy of an object that changes is another object, a moved one is the same", async () => {
    const { program, int32, pixel, reads } = start();
    const look = reader(program, "value", it => [it, field(0, int32)], pixel);
    const copies = program.code(), it = copies.input(pixel), named = copies.local(reads);
    copies.close(named, look, [[value(copies, [it]), [it]]]);
    copies.writeConstant([it, field(0, int32)], program.number(50));
    finish(copies, "copied", add(copies, [copies.callValue(named, [], copies.temporary(int32))], [it, field(0, int32)]));
    const moves = program.code(), given = moves.input(pixel);
    finish(moves, "moved", moves.close(moves.temporary(reads), look, [[moves.move(moves.temporary(pixel), [given]), [given]]]));
    const { text, api } = await run(program), one = { red: 1, blue: 2 };
    assert.equal(api.copied(one), 52);
    assert.equal(api.moved(one)(), 51);
    assert.match(text, /const \$\d+ = copy\(/);
});

test("a closure that lends its place to a function that replaces it", async () => {
    const { program, int32, takes } = start(), set = setter(program);
    const whole = program.code(), it = whole.captured(int32, "change"), n = whole.input(int32);
    whole.call(set, [whole.loan([it, target(int32)], int32), value(whole, [n])]);
    const lends = whole.doneClosure();
    const held = program.code(), own = held.captured(int32), more = held.input(int32), out = held.output(int32);
    held.call(set, [held.loan([own], int32), add(held, [own], [more])]);
    held.leave(out, value(held, [own]));
    const keeps = held.doneClosure(out), counts = program.callable([int32], int32);
    const row = program.array(int32, 2);
    const code = program.code(), sum = code.local(int32), named = code.local(takes);
    code.writeConstant([sum], program.number(1));
    code.close(named, lends, [[code.loan([sum], int32), [sum]]]);
    code.callValue(named, [{ constant: program.number(8) }]);
    finish(code, "variable", value(code, [sum]));
    const field0 = program.code(), rows = field0.input(row, "change"), index = field0.input(int32), sets = field0.local(takes);
    const place = [rows, target(row), element(index, int32)];
    field0.close(sets, lends, [[field0.loan(place, int32), place]]);
    field0.callValue(sets, [{ constant: program.number(8) }]);
    field0.done("element");
    const copy = program.code(), from = copy.input(int32);
    finish(copy, "own", close(copy, counts, keeps, from));
    const { text, api } = await run(program), given = [0, 0];
    assert.equal(api.variable(), 8);
    api.element(given, 1);
    assert.deepEqual(given, [0, 8]);
    const adds = api.own(3);
    assert.deepEqual([adds(2), adds(2)], [5, 7]);
    assert.match(text, /const \$\d+ = \[\$1\];/);
});

test("a closure in a closure uses the same place", async () => {
    const { program, int32, takes } = start(), count = counter(program);
    const middle = program.code(), it = middle.captured(int32, "change"), n = middle.input(int32), inner = middle.local(takes);
    middle.close(inner, count, [[middle.loan([it, target(int32)], int32), [it, target(int32)]]]);
    middle.callValue(inner, [value(middle, [n])]);
    middle.callValue(inner, [value(middle, [n])]);
    const twice = middle.doneClosure();
    const code = program.code(), sum = code.local(int32), named = code.local(takes);
    code.writeConstant([sum], program.number(1));
    code.close(named, twice, [[code.loan([sum], int32), [sum]]]);
    code.callValue(named, [{ constant: program.number(5) }]);
    finish(code, "variable", value(code, [sum]));
    const row = program.array(int32, 2);
    const other = program.code(), rows = other.input(row, "change"), index = other.input(int32), sets = other.local(takes);
    const place = [rows, target(row), element(index, int32)];
    other.close(sets, twice, [[other.loan(place, int32), place]]);
    other.callValue(sets, [{ constant: program.number(3) }]);
    other.done("element");
    const { api } = await run(program), given = [1, 1];
    assert.equal(api.variable(), 11);
    api.element(given, 1);
    assert.deepEqual(given, [1, 7]);
});

test("a loan that a variable holds goes into a closure", async () => {
    const { program, int32, takes, pixel } = start(), count = counter(program);
    const code = program.code(), it = code.input(pixel, "change"), kept = code.local(int32, "change"), named = code.local(takes);
    code.lend(kept, [it, target(pixel), field(0, int32)]);
    code.close(named, count, [[code.move(code.temporary(int32, "change"), [kept]), [kept]]]);
    // The variable gets another loan. The closure has the first one.
    code.lend(kept, [it, target(pixel), field(1, int32)]);
    code.callValue(named, [{ constant: program.number(3) }]);
    code.write([kept, target(int32)], add(code, [kept, target(int32)], 100));
    code.done("change");
    const { api } = await run(program), given = { red: 1, blue: 2 };
    api.change(given);
    assert.deepEqual(given, { red: 4, blue: 102 });
});

test("a closure keeps the object of a variable that gets another one", async () => {
    const { program, int32, pixel, takes } = start(), red = field(0, int32);
    const body = program.code(), it = body.captured(pixel, "change"), n = body.input(int32), place = [it, target(pixel), red];
    body.write(place, add(body, place, [n]));
    const adds = body.doneClosure();
    const code = program.code(), one = code.input(pixel, "change"), two = code.input(pixel, "change"), kept = code.local(pixel, "change"), named = code.local(takes);
    code.lend(kept, [one, target(pixel)]);
    code.close(named, adds, [[code.move(code.temporary(pixel, "change"), [kept]), [kept]]]);
    code.lend(kept, [two, target(pixel)]);
    code.callValue(named, [{ constant: program.number(3) }]);
    code.write([kept, target(pixel), red], add(code, [kept, target(pixel), red], 100));
    code.done("change");
    const { api } = await run(program), first = { red: 1, blue: 0 }, second = { red: 1, blue: 0 };
    api.change(first, second);
    assert.deepEqual([first.red, second.red], [4, 101]);
});

test("a closure in a closure keeps its place if the outer one goes on", async () => {
    const { program, int32, takes } = start(), row = program.array(int32, 2), count = counter(program), rows = program.record("Rows", { first: row, second: row });
    // it is a row. The inner closure takes it[index], then the index and the row change.
    const body = program.code(), it = body.captured(row, "change"), other = body.input(rows, "change"), index = body.local(int32), inner = body.local(takes);
    body.writeConstant([index], program.number(1));
    const place = [it, target(row), element(index, int32)];
    body.close(inner, count, [[body.loan(place, int32), place]]);
    body.writeConstant([index], program.number(0));
    body.callValue(inner, [{ constant: program.number(5) }]);
    body.write([it], body.loan([other, target(rows), field(1, row)], row));
    body.callValue(inner, [{ constant: program.number(5) }]);
    body.write([it, target(row), element(index, int32)], value(body, [index]));
    const whole = body.doneClosure(), action = program.callable([[rows, "change"]]);
    const code = program.code(), all = code.input(rows, "change"), more = code.input(rows, "change"), named = code.local(action), from = [all, target(rows), field(0, row)];
    code.close(named, whole, [[code.loan(from, row), from]]);
    code.callValue(named, [code.loan([more, target(rows)], rows)]);
    code.done("change");
    const { api } = await run(program), given = { first: [1, 1], second: [1, 1] }, next = { first: [1, 1], second: [1, 1] };
    api.change(given, next);
    assert.deepEqual([given, next], [{ first: [1, 11], second: [1, 1] }, { first: [1, 1], second: [0, 1] }]);
});

test("a closure in a closure keeps an object if the index or the variable changes", async () => {
    const { program, int32, pixel, takes } = start(), row = program.array(pixel, 2), red = field(0, int32), action = program.callable([[pixel, "change"]]);
    const adds = program.code(), own = adds.captured(pixel, "change"), n = adds.input(int32), sum = [own, target(pixel), red];
    adds.write(sum, add(adds, sum, [n]));
    const add5 = adds.doneClosure();
    const inner = (body, place) => body.close(body.local(takes), add5, [[body.loan(place, pixel), place]]);
    const call = (body, named) => body.callValue(named, [{ constant: program.number(5) }]);
    // The place is it[index], and the index changes.
    const turns = program.code(), it = turns.captured(row, "change"), index = turns.local(int32);
    turns.input(pixel, "change");
    turns.writeConstant([index], program.number(1));
    const first = inner(turns, [it, target(row), element(index, pixel)]);
    turns.writeConstant([index], program.number(0));
    call(turns, first);
    turns.write([it, target(row), element(index, pixel), red], value(turns, [index]));
    // The place is what the variable refers to, and the variable gets another loan.
    const moves = program.code(), held = moves.captured(pixel, "change"), other = moves.input(pixel, "change"), second = inner(moves, [held, target(pixel)]);
    moves.write([held], moves.loan([other, target(pixel)], pixel));
    call(moves, second);
    moves.write([held, target(pixel), red], add(moves, [held, target(pixel), red], 100));
    const all = [[turns.doneClosure(), row, "turn"], [moves.doneClosure(), pixel, "move"]];
    for (const [body, type, name] of all) {
        const code = program.code(), from = code.input(type, "change"), more = code.input(pixel, "change"), named = code.local(action);
        code.close(named, body, [[code.loan([from, target(type)], type), [from, target(type)]]]);
        code.callValue(named, [code.loan([more, target(pixel)], pixel)]);
        code.done(name);
    }
    const { api } = await run(program), one = () => ({ red: 1, blue: 0 }), pixels = [one(), one()], [from, more] = [one(), one()];
    api.turn(pixels, one());
    assert.deepEqual(pixels.map(pixel => pixel.red), [0, 6]);
    api.move(from, more);
    assert.deepEqual([from.red, more.red], [6, 101]);
});

test("a closure uses an object that is only in a temporary", async () => {
    const { program, int32, pixel, takes } = start(), body = program.code(), it = body.captured(pixel, "change"), n = body.input(int32), place = [it, target(pixel), field(0, int32)];
    body.write(place, add(body, place, [n]));
    const adds = body.doneClosure(), makes = program.callable([], pixel);
    const code = program.code(), make = code.input(makes), made = code.callValue(make, [], code.temporary(pixel)), named = code.local(takes);
    code.close(named, adds, [[code.loan([made], pixel), [made]]]);
    for (let count = 0; count < 2; count += 1) code.callValue(named, [{ constant: program.number(5) }]);
    code.done("change");
    const { api } = await run(program), all = [];
    api.change(() => { all.push({ red: 1, blue: 0 }); return all.at(-1); });
    assert.deepEqual(all, [{ red: 11, blue: 0 }]);
});

test("a closure can put another loan into its variable", async () => {
    const { program, int32, pixel } = start(), both = program.callable([[pixel, "change"]]);
    const body = program.code(), it = body.captured(int32, "change"), other = body.input(pixel, "change");
    body.write([it, target(int32)], add(body, [it, target(int32)], 1));
    body.write([it], body.loan([other, target(pixel), field(1, int32)], int32));
    body.write([it, target(int32)], add(body, [it, target(int32)], 10));
    const moves = body.doneClosure();
    const code = program.code(), one = code.input(pixel, "change"), two = code.input(pixel, "change"), named = code.local(both);
    const place = [one, target(pixel), field(0, int32)];
    code.close(named, moves, [[code.loan(place, int32), place]]);
    code.callValue(named, [code.loan([two, target(pixel)], pixel)]);
    code.callValue(named, [code.loan([one, target(pixel)], pixel)]);
    code.done("change");
    const { api } = await run(program), first = { red: 0, blue: 0 }, second = { red: 0, blue: 0 };
    api.change(first, second);
    assert.deepEqual([first, second], [{ red: 1, blue: 10 }, { red: 0, blue: 11 }]);
});

test("a closure returns a loan with a key", async () => {
    const { program, int32 } = start(), row = program.array(int32, 2), finds = program.callable([int32], int32, "change");
    const body = program.code(), it = body.captured(row, "change"), index = body.input(int32), out = body.output(int32, "change");
    body.leave(out, body.loan([it, target(row), element(index, int32)], int32));
    const find = body.doneClosure(out, "change"), set = setter(program);
    const code = program.code(), rows = code.input(row, "change"), named = code.local(finds);
    code.close(named, find, [[code.loan([rows, target(row)], row), [rows, target(row)]]]);
    code.call(set, [code.callValue(named, [{ constant: program.number(1) }], code.temporary(int32, "change")), { constant: program.number(9) }]);
    code.done("change");
    const { api } = await run(program), given = [1, 1];
    api.change(given);
    assert.deepEqual(given, [1, 9]);
});

// What a task delivers.
test("a closure that is a task uses its captures after it waited", async () => {
    const { program, int32 } = start(), task = program.task(int32), starts = program.callable([task], task), count = program.record("Count", { sum: int32 });
    program.cleanup(task);
    const body = program.code().suspends("task"), it = body.captured(int32, "change"), other = body.input(task), out = body.output(int32);
    const got = body.temporary(int32), sum = [it, target(int32)];
    body.await(body.move(body.temporary(task), [other]), got);
    body.write(sum, add(body, sum, [got]));
    body.leave(out, value(body, sum, int32));
    const work = body.doneClosure(out);
    const code = program.code(), row = code.input(count, "change"), given = code.input(task), named = code.local(starts);
    const place = [row, target(count), field(0, int32)];
    code.close(named, work, [[code.loan(place, int32), place]]);
    finish(code, "begin", code.callValue(named, [code.move(code.temporary(task), [given])], code.temporary(task)));
    const { api } = await run(program), counts = { sum: 5 };
    let receive;
    const running = api.begin(counts, new Promise(done => { receive = done; }));
    assert.equal(counts.sum, 5);
    receive(7);
    assert.equal(await running, 12);
    assert.equal(counts.sum, 12);
});
