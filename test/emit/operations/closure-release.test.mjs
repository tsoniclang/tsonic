import assert from "node:assert/strict";
import { test } from "node:test";
import { load, field, target } from "../../program/build.mjs";
import { finish, setter, start, value } from "../../program/closures.mjs";
import { run } from "../../program/run.mjs";

test.before(load);

// Closures that own things. `end` reports the number of a file.
function owners() {
    const base = start(), { program, int32 } = base, log = program.record("Log", { text: int32 }), file = program.record("File", { log: [log, "change"], number: int32 });
    const hook = program.code(), it = hook.input(file, "change"), number = value(hook, [it, target(file), field(1, int32)], int32);
    hook.write([it, target(file), field(0, log), target(log), field(0, int32)], number);
    program.cleanup(file, [], hook.done("end"));
    const resource = program.sequence(int32), action = program.callable([]);
    for (const type of [resource, action]) program.cleanup(type);
    return { ...base, log, file, resource, action };
}
// A function that owns its input and releases it.
function drop(program, type, name = "drop") {
    const code = program.code(), it = code.input(type);
    code.scope(() => code.end());
    code.facts({ exits: [[[code.last() - 1, "left", [{ place: [it], type }]]]] });
    return code.done(name);
}
// A closure that owns one value of each type and does nothing.
function holds(program, action, types, name = "make") {
    const body = program.code();
    for (const type of types) body.captured(type);
    const nothing = body.doneClosure(), code = program.code(), given = types.map(type => code.input(type));
    const captures = given.map((slot, at) => [code.move(code.temporary(types[at]), [slot]), [slot]]);
    finish(code, name, code.close(code.temporary(action), nothing, captures));
}
function host() {
    const trace = [], log = { set text(number) { trace.push(number); } };
    return {
        file: number => ({ log, number }),
        resource: (number, broken = false) => ({ return() { trace.push(number); if (broken) throw new Error("closing " + number); } }),
        seen(act) { trace.length = 0; let failure = []; try { act(); } catch (error) { failure = [error.message]; } return [...trace, ...failure]; },
    };
}

test("a closure releases what it owns, the last capture first", async () => {
    const { program, int32, file, resource, action } = owners();
    holds(program, action, [file, int32, resource, file]);
    drop(program, action);
    const { text, api } = await run(program), { file: one, resource: job, seen } = host();
    assert.deepEqual(seen(() => api.drop(api.make(one(1), 0, job(2), one(3)))), [3, 2, 1]);
    assert.deepEqual(seen(() => api.drop(api.make(one(1), 0, job(2, true), one(3)))), [3, 2, 1, "closing 2"]);
    assert.match(text, /\.release = \(\) => \{/);
});

test("a closure without anything to release has no release", async () => {
    const { program, int32, file, action } = owners(), body = program.code();
    body.captured(file, "change");
    const nothing = body.doneClosure(), code = program.code(), it = code.input(file, "change");
    finish(code, "lent", code.close(code.temporary(action), nothing, [[code.loan([it, target(file)], file), [it, target(file)]]]));
    holds(program, action, [int32], "plain");
    holds(program, action, [file], "owner");
    drop(program, action);
    const { api } = await run(program), { file: one, seen } = host(), plain = api.plain(1);
    assert.equal("release" in plain, false);
    assert.equal("release" in api.lent(one(5)), false);
    assert.deepEqual(seen(() => { api.drop(plain); api.drop(api.owner(one(4))); }), [4]);
});

test("a released value releases the closures inside it", async () => {
    const { program, int32, file, action } = owners();
    const holder = program.record("Holder", { first: action, number: int32, second: action }), two = program.array(action, 2), maybe = program.union(action, program.absence);
    program.cleanup(holder, [[2, action], [0, action]]);
    program.cleanup(two, [["elements", action]]);
    program.cleanup(maybe, [["arm", action]]);
    holds(program, action, [file]);
    holds(program, action, [action, file], "outer");
    for (const [name, type] of Object.entries({ action, holder, two, maybe })) drop(program, type, name);
    const { api } = await run(program), { file: one, seen } = host(), make = number => api.make(one(number));
    assert.deepEqual(seen(() => api.action(api.outer(make(1), one(2)))), [2, 1]);
    assert.deepEqual(seen(() => api.holder({ first: make(1), number: 0, second: make(2) })), [2, 1]);
    assert.deepEqual(seen(() => api.two([make(1), make(2)])), [2, 1]);
    assert.deepEqual(seen(() => { api.maybe(null); api.maybe(make(1)); }), [1]);
});

test("a closure releases the object that it has at the end", async () => {
    const { program, int32, file, log } = owners(), takes = program.callable([int32]);
    program.cleanup(takes);
    const set = setter(program, file);
    for (const boxed of [false, true]) {
        const body = program.code(), it = body.captured(file), n = body.input(int32), made = body.local(file), to = body.temporary(log, "change");
        body.lend(to, [it, field(0, log), target(log)]);
        body.begin(made);
        body.write([made, field(0, log)], to);
        body.write([made, field(1, int32)], value(body, [n]));
        body.complete(made);
        const next = body.move(body.temporary(file), [made]);
        if (boxed) body.call(set, [body.loan([it], file), next]);
        else body.write([it], next);
        const replaces = body.doneClosure(), code = program.code(), from = code.input(file);
        finish(code, boxed ? "boxed" : "plain", code.close(code.temporary(takes), replaces, [[code.move(code.temporary(file), [from]), [from]]]));
    }
    drop(program, takes);
    const { api } = await run(program), { file: one, seen } = host();
    for (const name of ["plain", "boxed"]) {
        const replace = api[name](one(1));
        assert.deepEqual(seen(() => { replace(5); replace(6); api.drop(replace); }), [6]);
    }
});

test("a closure can have a scope and a closure of its own that is released", async () => {
    const { program, file, action } = owners(), inner = program.code();
    inner.captured(file);
    const holding = inner.doneClosure(), body = program.code(), from = body.input(file), named = body.local(action), takes = program.callable([file]);
    body.scope(() => {
        body.close(named, holding, [[body.move(body.temporary(file), [from]), [from]]]);
        body.callValue(named, []);
        body.end();
    });
    body.facts({ exits: [[[body.last() - 1, "left", [{ place: [named], type: action }]]]] });
    const work = body.doneClosure(), code = program.code();
    finish(code, "make", code.close(code.temporary(takes), work, []));
    const { api } = await run(program), { file: one, seen } = host();
    assert.deepEqual(seen(() => { const work = api.make(); work(one(1)); work(one(2)); }), [1, 2]);
});
