import assert from "node:assert/strict";
import { test } from "node:test";
import { Worker } from "node:worker_threads";
import { load, arm, field, Program, target } from "../../program/build.mjs";
import { run } from "../../program/run.mjs";
import { compile, exercise, text } from "../../support/project.mjs";

// A class with a number, whose hook reports the number.
function start() {
    const program = new Program(), { int32 } = program;
    const log = program.record("Log", { text: int32 });
    const file = program.record("File", { log: [log, "change"], number: int32 });
    const hook = program.code(), it = hook.input(file, "change");
    report(hook, it, file, log);
    const end = hook.done("end"), resource = program.sequence(int32);
    program.cleanup(file, [], end);
    program.cleanup(resource);
    return { program, int32, log, file, resource, end };
}
function report(code, it, type, log) {
    const { int32 } = code.program, number = code.copy(code.temporary(int32), [it, target(type), field(1, int32)]);
    code.write([it, target(type), field(0, log), target(log), field(0, int32)], number);
}

// A function that owns its input and releases it at its end. `when` can name an arm or a flag.
function drop(program, type, name = "drop", when = {}) {
    const code = program.code(), it = code.input(type);
    code.scope(() => code.end());
    code.facts({ exits: [[[code.last() - 1, "left", [{ place: [it], type, ...when }]]]] });
    return code.done(name);
}

// What the host gives to the functions.
function host() {
    const trace = [], log = { set text(value) { trace.push(value); } };
    return {
        trace, log, file: number => ({ log, number }),
        resource: (number, broken = false) => ({ return() { trace.push(number); if (broken) throw new Error("closing " + number); } }),
        seen(action) { trace.length = 0; let error = null; try { action(); } catch (caught) { error = caught.message; } return error === null ? [...trace] : [...trace, error]; },
    };
}

test("a class releases with its hook first and then its fields, also if one of them fails", async () => {
    await load();
    const { program, int32, log, file, resource } = start();
    const both = program.record("Both", { log: [log, "change"], number: int32, file, first: resource, second: resource });
    const hook = program.code();
    report(hook, hook.input(both, "change"), both, log);
    program.cleanup(both, [[4, resource], [3, resource], [2, file]], hook.done("endBoth"));
    drop(program, both);
    const { api } = await run(program), { log: text, seen, file: one, resource: job } = host();
    const value = broken => ({ log: text, number: 1, file: one(2), first: job(3, broken), second: job(4, broken) });
    assert.deepEqual(seen(() => api.drop(value(false))), [1, 4, 3, 2]);
    assert.deepEqual(seen(() => api.drop(value(true))), [1, 4, 3, 2, "closing 3"]);
});

test("a class that has only a hook is released by the hook", async () => {
    await load();
    const { program, file } = start();
    drop(program, file);
    const { api, text } = await run(program), { seen, file: one } = host();
    assert.deepEqual(seen(() => api.drop(one(5))), [5]);
    assert.doesNotMatch(text, /function release/);
});

test("an array releases the last element first, also if some fail", async () => {
    await load();
    const { program, file, resource } = start(), files = program.array(file, 3), tasks = program.array(resource, 3), nested = program.array(files, 2);
    program.cleanup(files, [["elements", file]]);
    program.cleanup(tasks, [["elements", resource]]);
    program.cleanup(nested, [["elements", files]]);
    drop(program, files, "files");
    drop(program, tasks, "tasks");
    drop(program, nested, "nested");
    const { api } = await run(program), { seen, file: one, resource: job } = host();
    assert.deepEqual(seen(() => api.files([1, 2, 3].map(one))), [3, 2, 1]);
    assert.deepEqual(seen(() => api.nested([[1, 2, 3].map(one), [4, 5, 6].map(one)])), [6, 5, 4, 3, 2, 1]);
    assert.deepEqual(seen(() => api.tasks([job(1, true), job(2), job(3, true)])), [3, 2, 1, "closing 1"]);
});

test("a union releases the active arm, with and without a tag", async () => {
    await load();
    const { program, int32, file, resource, log } = start();
    const other = program.record("Other", { log: [log, "change"], number: int32, more: int32 }), hook = program.code();
    report(hook, hook.input(other, "change"), other, log);
    program.cleanup(other, [], hook.done("endOther"));
    const maybe = program.union(file, program.absence), either = program.union(file, other, int32), last = program.union(resource, program.absence);
    for (const [type, arms] of [[maybe, [file]], [either, [file, other]], [last, [resource]]]) program.cleanup(type, arms.map(part => ["arm", part]));
    drop(program, maybe, "maybe");
    drop(program, either, "either");
    drop(program, last, "last");
    for (const [name, type] of Object.entries({ file, other, int32 })) {
        const code = program.code(), value = code.input(type), out = code.output(either);
        code.leave(out, code.widen(code.temporary(either), type, value));
        code.done(name + "Either", out);
    }
    const { api } = await run(program), { seen, log: text, file: one, resource: job } = host(), two = { log: text, number: 8, more: 0 };
    assert.deepEqual(seen(() => { api.maybe(one(7)); api.maybe(null); }), [7]);
    assert.deepEqual(seen(() => { api.either(api.fileEither(one(7))); api.either(api.otherEither(two)); api.either(api.int32Either(3)); }), [7, 8]);
    assert.deepEqual(seen(() => { api.last(null); api.last(job(4, true)); }), [4, "closing 4"]);
});

test("the last owner of a shared value releases what is inside", async () => {
    await load();
    const { program, file } = start(), shared = program.shared(file);
    program.cleanup(shared, [["payload", file]]);
    drop(program, shared);
    const { api } = await run(program), { seen, file: one } = host(), value = { value: one(6), owners: 2 };
    assert.deepEqual(seen(() => api.drop(value)), []);
    assert.deepEqual(seen(() => api.drop(value)), [6]);
});

test("an interface value is released if its class has something to release", async () => {
    await load();
    const { program, int32, file } = start(), seen = program.view(), pixel = program.record("Pixel", { red: int32 });
    program.cleanup(seen);
    const deliveries = [program.delivery(file, seen, []), program.delivery(pixel, seen, [])];
    drop(program, seen, "view");
    for (const [name, type, delivery] of [["fileView", file, deliveries[0]], ["pixelView", pixel, deliveries[1]]]) {
        const code = program.code(), value = code.input(type), out = code.output(seen);
        code.leave(out, code.show(code.temporary(seen), delivery, code.move(code.temporary(type), [value]), "value"));
        code.done(name, out);
    }
    const { api } = await run(program), { seen: found, file: one } = host();
    assert.deepEqual(found(() => { api.view(api.fileView(one(3))); api.view(api.pixelView({ red: 1 })); }), [3]);
});

test("a hook that replaces the whole object leaves the new one to the fields", async () => {
    await load();
    for (const several of [false, true]) {
        const { program, int32, file } = start(), pair = program.record("Pair", { file, next: file }), row = program.array(pair, 2);
        const set = program.code(), it = set.input(pair, "change");
        const made = set.local(pair), files = [1, 0].map(position => set.move(set.temporary(file), [it, target(pair), field(position, file)]));
        set.begin(made);
        files.forEach((value, position) => set.write([made, field(position, file)], value));
        set.complete(made);
        set.write([it, target(pair)], set.move(set.temporary(pair), [made]));
        const swap = set.done("swap");
        const hook = program.code(), own = hook.input(pair, "change");
        hook.call(swap, [hook.loan([own, target(pair)], pair)]);
        program.cleanup(pair, [[0, file]], hook.done("endPair"));
        drop(program, pair);
        if (several) {
            const code = program.code(), rows = code.input(row, "change"), at = code.input(int32);
            code.call(swap, [code.loan([rows, target(row), ["element", at, pair]], pair)]);
            code.done("other");
        }
        const { api } = await run(program), { seen, file: one } = host();
        assert.deepEqual(seen(() => api.drop({ file: one(1), next: one(2) })), [2]);
    }
});

test("a guard writes its value back and lets the next one in", async () => {
    await load();
    const { program, int32 } = start(), mutex = program.mutex(int32), guard = program.guard(int32);
    program.cleanup(guard);
    const code = program.code(), it = code.input(mutex, "read"), lock = code.local(guard);
    code.scope(() => {
        code.builtIn("lock", mutex, [it], lock);
        code.end();
    });
    code.facts({ exits: [[[code.last() - 1, "left", [{ place: [lock], type: guard }]]]] });
    code.done("touch");
    const make = program.code(), from = make.input(int32), out = make.output(mutex);
    make.leave(out, make.builtIn("mutex", mutex, [from], make.temporary(mutex)));
    make.done("make", out);
    const { api } = await run(program), value = api.make(4);
    // If it stayed closed, the second call would report it.
    api.touch(value);
    api.touch(value);
});

test("an owner that is taken out of one union and put into another one keeps its release", async () => {
    await load();
    const { program, int32, file, log } = start();
    const other = program.record("Other", { log: [log, "change"], number: int32, more: int32 }), hook = program.code();
    report(hook, hook.input(other, "change"), other, log);
    program.cleanup(other, [], hook.done("endOther"));
    const maybe = program.union(file, program.absence), few = program.union(file, other), many = program.union(file, other, int32);
    for (const [type, arms] of [[maybe, [file]], [few, [file, other]], [many, [file, other]]]) program.cleanup(type, arms.map(part => ["arm", part]));
    drop(program, many, "many");
    // The caller has made sure that the file is there. The place owes nothing after the move.
    for (const [name, from, to] of [["maybeMany", maybe, many], ["fewMany", few, many], ["fewMaybe", few, maybe], ["maybeFew", maybe, few]]) {
        const code = program.code(), it = code.input(from), out = code.output(to);
        const taken = code.move(code.temporary(file), [it, arm(file)]);
        code.leave(out, code.widen(code.temporary(to), file, taken));
        code.done(name, out);
    }
    for (const type of [few, maybe]) {
        const code = program.code(), value = code.input(file), out = code.output(type);
        code.leave(out, code.widen(code.temporary(type), file, value));
        code.done(type === few ? "asFew" : "asMaybe", out);
    }
    const { api } = await run(program), { seen, file: make } = host();
    assert.deepEqual(seen(() => api.many(api.fewMany(api.asFew(make(1))))), [1]);
    assert.deepEqual(seen(() => api.many(api.maybeMany(api.asMaybe(make(2))))), [2]);
    assert.deepEqual(seen(() => api.many(api.maybeMany(api.fewMaybe(api.asFew(make(3)))))), [3]);
    assert.deepEqual(seen(() => api.many(api.fewMany(api.maybeFew(api.asMaybe(make(4)))))), [4]);
});

test("two ways that acquire in a different order release in their own order", async () => {
    await load();
    const { program, int32, file } = start(), code = program.code(), which = code.input(int32), a = code.input(file), b = code.input(file);
    const first = code.local(file), second = code.local(file), one = { place: [first], type: file }, two = { place: [second], type: file };
    let choose;
    code.scope(() => {
        const move = (to, from) => code.write([to], code.move(code.temporary(file), [from]));
        code.choose([code.compare(code.temporary(program.truth), "equal", [which], 1)], () => { move(first, a); move(second, b); }, () => { move(second, b); move(first, a); });
        choose = code.last();
        code.end();
    });
    code.facts({
        flags: [{ set: [[choose, "yes"]], clear: [[choose, "no"]] }],
        exits: [[[code.last() - 1, "left", [{ flag: 0, first: [two, one], second: [one, two] }]]]],
    });
    code.done("run");
    const { api } = await run(program), { seen, file: make } = host();
    assert.deepEqual(seen(() => api.run(1, make(1), make(2))), [2, 1]);
    assert.deepEqual(seen(() => api.run(0, make(1), make(2))), [1, 2]);
});

test("the root scope releases like any other scope", async () => {
    await load();
    const { program, int32, file, resource } = start();
    // An owned input and nothing else. A `return;` at the end is not written.
    const eat = program.code(), it = eat.input(file);
    eat.facts({ root: [[eat.end(), "left", [{ place: [it], type: file }]]] });
    eat.done("eat");
    // Two inputs, an early return inside a block, a call that can fail, and one that is moved before the end.
    const code = program.code(), a = code.input(file), b = code.input(resource), stop = code.input(int32), kept = code.output(file);
    const own = (slot, type) => ({ place: [slot], type }), both = [own(b, resource), own(a, file)];
    code.choose([code.compare(code.temporary(program.truth), "equal", [stop], 1)], () => { code.raise(code.input(program.text)); });
    const thrown = code.last() - 1, sum = code.compute(code.temporary(int32), "Add", [stop], 1), failed = code.last();
    code.leave(kept, code.move(code.temporary(file), [a]));
    code.facts({ root: [[thrown, "left", both], [failed, "failed", both], [code.last(), "left", [own(b, resource)]]] });
    code.done("keep", kept);
    const { api, text } = await run(program), { seen, file: make, resource: job } = host();
    assert.deepEqual(seen(() => api.eat(make(1))), [1]);
    assert.doesNotMatch(text, /return;/);
    assert.deepEqual(seen(() => api.keep(make(1), job(2), 5, "stopped")), [2]);
    assert.deepEqual(seen(() => { try { api.keep(make(1), job(2), 1, new Error("stopped")); } catch { return; } throw new Error("no error"); }), [2, 1]);
    assert.equal(seen(() => api.keep(make(1), job(2), 0x7fffffff, "")).slice(0, 2).join(), "2,1");
});

test("a flag is clear again in each round of a loop", async () => {
    await load();
    // for (n = 0; n < 4; n += 1) { let r: File; if (n == 1) r = move(given); }
    const { program, int32, truth = program.truth, file } = start();
    const code = program.code(), given = code.input(file), n = code.input(int32), it = code.local(file);
    let filled, scope, left, tail;
    code.loop(mark => {
        scope = code.scope(() => {
            code.choose([code.compare(code.temporary(truth), "equal", [n], 1)], () => {
                code.write([it], code.move(code.temporary(file), [given]));
                filled = code.last();
            });
            code.write([n], code.compute(code.temporary(int32), "Add", [n], 1));
            code.choose([code.compare(code.temporary(truth), "equal", [n], 4)], () => { left = code.break(mark); });
            tail = code.last();
        });
    });
    code.end();
    const steps = [{ place: [it], type: file, flag: 0 }];
    code.facts({ flags: [{ scope, set: [[filled, "completed"]], clear: [] }], exits: [[[left, "left", steps], [tail, "completed", steps]]] });
    code.done("run");
    const { api } = await run(program), { seen, file: make } = host();
    assert.deepEqual(seen(() => api.run(make(1), 0)), [1]);
});

test("an owned input that is moved away on one path has a flag that starts as set", async () => {
    await load();
    const { program, int32, file } = start(), code = program.code(), which = code.input(int32), it = code.input(file), out = code.local(file);
    let moved;
    code.choose([code.compare(code.temporary(program.truth), "equal", [which], 1)], () => {
        code.move(out, [it]);
        moved = code.last();
    });
    const steps = [{ place: [it], type: file, flag: 0 }];
    code.facts({ flags: [{ start: true, set: [], clear: [[moved, "completed"]] }], root: [[code.end(), "left", steps]] });
    code.done("run");
    const { api } = await run(program), { seen, file: make } = host();
    assert.deepEqual([seen(() => api.run(0, make(1))), seen(() => api.run(1, make(1)))], [[1], []]);
});

test("a change of a flag can depend on another flag", async () => {
    await load();
    // if (which) first = a; second = b; first = c. The last one is an arrival only if `first` was empty.
    // If nothing releases the old value, only the change of the other flag still reads whether it was there.
    const { program, int32, file } = start(), there = 0, after = 1;     // `first` is there; `second` came after `first`
    for (const [name, replaced] of [["replaces", true], ["ignores", false]]) {
        const code = program.code(), which = code.input(int32), [a, b, c] = [1, 2, 3].map(() => code.input(file)), first = code.local(file), second = code.local(file);
        const move = (to, from) => { code.write([to], code.move(code.temporary(file), [from])); return code.last(); };
        let early;
        code.choose([code.compare(code.temporary(program.truth), "equal", [which], 1)], () => { early = move(first, a); });
        const other = move(second, b), late = move(first, c), one = { place: [first], type: file }, two = { place: [second], type: file };
        code.facts({
            flags: [{ set: [[early, "completed"], [late, "completed"]], clear: [] }, { set: [[other, "completed"]], clear: [[late, "completed", there]] }],
            previous: replaced ? new Map([[late, [{ ...one, flag: there }]]]) : new Map(),
            root: [[code.end(), "left", [{ flag: after, first: [two, one], second: [one, two] }]]],
        });
        code.done(name);
    }
    const { api } = await run(program), { seen, file: make } = host(), go = (name, which) => seen(() => api[name](which, make(1), make(2), make(3)));
    assert.deepEqual([go("replaces", 1), go("replaces", 0)], [[1, 2, 3], [3, 2]]);
    assert.deepEqual([go("ignores", 1), go("ignores", 0)], [[2, 3], [3, 2]]);
});

test("a task delivers an owned result and a synchronous sequence uses a plain generator", async () => {
    await load();
    const { program, int32, file, resource } = start(), code = program.code().suspends("task"), it = code.input(file), out = code.output(file);
    code.leave(out, code.move(code.temporary(file), [it]));
    code.done("give", out);
    const waits = program.code().suspends("task"), gateType = program.task(int32), child = waits.input(gateType), number = waits.output(int32);
    waits.await(waits.move(waits.temporary(gateType), [child]), waits.temporary(int32));
    waits.leave(number, waits.compute(waits.temporary(int32), "Add", 1, 1));
    waits.done("wait", number);
    const count = program.code().suspends("sequence"), limit = count.input(int32), at = count.local(int32);
    count.start();
    count.compute(at, "Add", 0, 0);
    count.loop(mark => {
        count.choose([count.compare(count.temporary(program.truth), "less", [at], [limit])], () => {}, () => count.break(mark));
        count.yield(count.copy(count.temporary(int32), [at]));
    }, () => count.write([at], count.compute(count.temporary(int32), "Add", [at], 1)));
    count.done("count");
    const { api, text } = await run(program), { seen, file: one } = host();
    assert.deepEqual([...api.count(3)], [0, 1, 2]);
    assert.match(text, /function\* count\(/);
    assert.equal((await api.give(one(9))).number, 9);
    const childTask = Promise.withResolvers();
    const running = api.wait(childTask.promise);
    childTask.resolve(1);
    assert.equal(await running, 2);
});

test("a value that waits to be returned is released if the finalizer leaves by itself", async () => {
    await load();
    for (const way of ["throw", "return"]) {
        const { program, int32, file } = start(), code = program.code(), which = code.input(int32), a = code.input(file), b = code.input(file);
        const out = code.output(file), failure = program.failure(), error = code.input(failure);
        let first, last, end;
        const other = [{ place: [b], type: file }], waiting = [{ place: [out], type: file, flag: 0 }, ...other];
        code.scope(() => {
            code.protect(() => { first = code.leave(out, code.move(code.temporary(file), [a])); }, undefined, () => {
                code.choose([code.compare(code.temporary(program.truth), "equal", [which], 1)], () => {
                    if (way === "throw") last = code.raise(code.move(code.temporary(failure), [error]));
                    else {
                        // The new result releases the old one, which waits.
                        code.write([out], code.move(code.temporary(file), [b]));
                        end = code.last();
                        last = code.end();
                    }
                });
            });
        });
        const throws = way === "throw";
        code.facts({
            flags: [{ set: [[first, "left"]], clear: [] }],
            previous: throws ? new Map() : new Map([[end, [{ place: [out], type: file }]]]),
            exits: [[[first, "left", other], [last, "left", throws ? waiting : []]]],
        });
        code.done("run", out);
        const { api } = await run(program), { seen, file: make } = host();
        let result;
        const go = value => seen(() => { result = api.run(value, make(1), make(2), new Error("left")); });
        // Without its own way out, the finalizer runs before the scope releases.
        assert.deepEqual(go(0), [2]);
        assert.equal(result.number, 1);
        assert.deepEqual(go(1), throws ? [1, 2, "left"] : [1]);
        if (!throws) assert.equal(result.number, 2);
    }
});

// throw error; with two owners whose releases fail as well: in one scope, in two scopes, as the parts of one object, and
// while a resource is closed.
for (const way of ["one scope", "two scopes", "one object", "closing"]) test("the last of several errors arrives: " + way, async () => {
    await load();
    const { program, int32, resource } = start(), code = program.code(), failure = program.failure(), error = code.input(failure);
    if (way === "closing") { code.suspends("sequence"); code.start(); }
    const both = way === "one object" ? program.record("Both", { first: resource, second: resource }) : null;
    if (both !== null) program.cleanup(both, [[1, resource], [0, resource]]);
    const owns = (slot, type = resource) => ({ place: [slot], type });
    let last;
    const raise = () => { last = code.raise(code.move(code.temporary(failure), [error])); };
    if (way === "one object") {
        const it = code.input(both);
        code.scope(raise);
        code.facts({ exits: [[[last, "left", [owns(it, both)]]]] });
    } else {
        const first = code.input(resource), second = code.input(resource);
        if (way === "one scope") code.scope(raise);
        else if (way === "two scopes") code.scope(() => code.scope(raise));
        else {
            code.scope(() => code.protect(() => code.yield(code.compute(code.temporary(int32), "Add", 1, 2)), undefined, raise));
        }
        code.facts({ exits: way === "two scopes" ? [[[last, "left", [owns(second)]]], [[last, "left", [owns(first)]]]] : [[[last, "left", [owns(first), owns(second)]]]] });
    }
    code.done("run");
    const { api } = await run(program), { seen, resource: make } = host(), body = new Error("body");
    if (way === "one object") assert.deepEqual(seen(() => api.run(body, { first: make(2, true), second: make(1, true) })), [1, 2, "closing 2"]);
    else if (way === "closing") {
        const rows = api.run(body, make(1, true), make(2, true));
        assert.equal(rows.next().value, 3);
        assert.deepEqual(seen(() => rows.return()), [1, 2, "closing 2"]);
    }
    else assert.deepEqual(seen(() => api.run(body, make(1, true), make(2, true))), [1, 2, "closing 2"]);
});

// try { for (let round = 0; round < 1; round += 1) { try { using child; yield 1; } finally { using other; break; } } fail(); } catch { report(9); }
for (const way of ["break", "continue"]) test(`a finalizer that leaves with ${way} ends the closing at the loop, and not before`, async () => {
    await load();
    const { program, int32, log, resource } = start(), code = program.code().suspends("sequence"), text = code.input(log, "change");
    const [first, second] = [resource, resource].map(type => code.input(type)), most = code.input(int32);
    const rounds = code.local(int32), child = code.local(resource), other = code.local(resource), take = from => code.move(code.temporary(resource), [from]);
    const owns = slot => [{ place: [slot], type: resource }];
    let wait, left;
    code.start();
    code.protect(() => {
        code.compute(rounds, "Subtract", 0, 0);
        code.loop(mark => {
            code.choose([code.compare(code.temporary(program.truth), "less", [rounds], 1)], () => {}, () => code.break(mark));
            code.start();
    code.protect(() => code.scope(() => {
                code.write([child], take(first));
                wait = code.yield(code.compute(code.temporary(int32), "Add", 0, 1));
            }), undefined, () => code.scope(() => {
                code.write([other], take(second));
                left = code[way](mark);
            }));
        }, () => code.write([rounds], code.compute(code.temporary(int32), "Add", [rounds], 1)));
        code.compute(code.local(int32), "Add", [most], 1);
    }, () => code.write([text, target(log), field(0, int32)], code.compute(code.temporary(int32), "Add", 4, 5)));
    code.facts({ exits: [[[wait, "closed", owns(child)], [wait, "failed", owns(child)], [wait, "completed", owns(child)]], [[left, "left", owns(other)]]] });
    code.done("run");
    const { api, text: printed } = await run(program), { seen, log: sink, resource: make } = host();
    const close = (a, b) => {
        const rows = api.run(sink, make(2, a), make(3, b), 0x7fffffff);
        assert.equal(rows.next().value, 1);
        return seen(() => rows.return());
    };
    assert.deepEqual(close(false, false), [2, 3, 9]);
    assert.deepEqual(close(true, false), [2, 3, 9]);
    assert.deepEqual(close(false, true), [2, 3, "closing 3"]);
    assert.match(printed, /if \(closing\)/);
});

// try { try { yield 1; } finally { for (;;) { try {} finally { break; } } using other; } } catch { report(9); }
test("leaving a loop inside a finalizer does not end the closing", async () => {
    await load();
    const { program, int32, log, resource } = start(), code = program.code().suspends("sequence"), text = code.input(log, "change");
    const second = code.input(resource), other = code.local(resource);
    let wait, last;
    code.start();
    code.protect(() => code.protect(() => { wait = code.yield(code.compute(code.temporary(int32), "Add", 0, 1)); }, undefined, () => {
        code.loop(mark => code.protect(() => {}, undefined, () => code.break(mark)));
        code.scope(() => {
            code.write([other], code.move(code.temporary(resource), [second]));
            last = code.last();
        });
    }), () => code.write([text, target(log), field(0, int32)], code.compute(code.temporary(int32), "Add", 4, 5)));
    code.facts({ exits: [[[last, "completed", [{ place: [other], type: resource }]]]] });
    code.done("run");
    const { api } = await run(program), { seen, log: sink, resource: make } = host();
    const close = broken => {
        const rows = api.run(sink, make(2, broken));
        assert.equal(rows.next().value, 1);
        return seen(() => rows.return());
    };
    assert.deepEqual(close(false), [2]);
    assert.deepEqual(close(true), [2, "closing 2"]);
});

// for (;;) { try { return a; } finally { break; } } return b;
test("a result that a finalizer abandons is released once", async () => {
    await load();
    const { program, file } = start(), code = program.code(), a = code.input(file), b = code.input(file), out = code.output(file);
    let first, left, scope;
    code.loop(mark => {
        scope = code.scope(() => {
            code.protect(() => { first = code.leave(out, code.move(code.temporary(file), [a])); }, undefined, () => { left = code.break(mark); });
        });
    });
    code.write([out], code.move(code.temporary(file), [b]));
    const second = code.last(), waiting = [{ place: [out], type: file, flag: 0 }];
    code.end();
    code.facts({
        flags: [{ set: [[first, "left"], [second, "completed"]], clear: [] }],
        previous: new Map([[second, waiting]]),
        exits: [[[left, "left", waiting]]],
    });
    code.done("run", out);
    const { api, text } = await run(program), { seen, file: make } = host();
    let result;
    assert.deepEqual(seen(() => { result = api.run(make(1), make(2)); }), [1]);
    assert.equal(result.number, 2);
    // Cleared on the way out of the loop, and not before the write.
    assert.equal(text.match(/^ +flag = false;$/gm).length, 1);
});

// return a; with an owner whose release fails, in the root scope or in one inside, and with a finalizer around the return.
test("a result is released once, after the root scope, if a release fails while it is on its way", async () => {
    await load();
    for (const inside of [false, true]) for (const finalizer of [false, true]) {
        const { program, int32, log, file, resource } = start(), code = program.code(), text = code.input(log, "change");
        const a = code.input(file), b = code.input(file), job = code.input(resource), out = code.output(file), child = code.local(resource);
        let first;
        const leave = () => { first = code.leave(out, code.move(code.temporary(file), [a])); };
        const guarded = () => finalizer ? code.protect(leave, undefined, () => code.write([text, target(log), field(0, int32)], code.compute(code.temporary(int32), "Add", 4, 5))) : leave();
        if (inside) code.scope(() => {
            code.write([child], code.move(code.temporary(resource), [job]));
            guarded();
        });
        else guarded();
        const own = { place: [inside ? child : job], type: resource }, other = { place: [b], type: file };
        code.facts({
            root: [[first, "left", inside ? [other] : [own, other]], [first, "released", [{ place: [out], type: file }]]],
            exits: inside ? [[[first, "left", [own]]]] : [],
        });
        code.done("run", out);
        const { api, text: printed } = await run(program), { seen, log: sink, file: make, resource: broken } = host();
        const before = finalizer ? [9] : [], label = `${inside} ${finalizer}\n${printed}`;
        let result = null;
        const go = fails => seen(() => { result = api.run(sink, make(1), make(2), broken(3, fails)); });
        assert.deepEqual(go(false), [...before, 3, 2], label);
        assert.equal(result.number, 1);
        assert.deepEqual(go(true), [...before, 3, 2, 1, "closing 3"], label);
    }
});

test("small fixed arrays release their elements once in reverse order at every exit", () => {
    const output = compile({ "main.ts": `
        class Item {
            log: Shared<Atomic<int32>>;
            id: int32;
            constructor(log: Shared<Atomic<int32>>, id: int32) {
                this.log = copy(log);
                this.id = id;
            }
            @drop end(this: mut<Item>): void {
                this.log.value.store(this.log.value.load() * 10 + this.id);
            }
        }
        function visit(log: Shared<Atomic<int32>>, mode: int32): void {
            outer: for (let i = 0; i < 2; i += 1) {
                const items = [new Item(log, 1), new Item(log, 2)];
                if (mode === 1) return;
                if (mode === 2) throw new Error("stop");
                if (mode === 3) break outer;
                if (mode === 4) continue outer;
                log.value.store(log.value.load() * 10 + items[0].id);
            }
        }
        export function run(mode: int32): int32 {
            const log = new Shared<Atomic<int32>>(new Atomic<int32>(0));
            try { visit(log, mode); }
            catch (error) { if (error.message !== "stop") throw move(error); }
            return log.value.load();
        }
        export function read(index: uint32): int32 {
            const pair = [new Shared<int32>(2), new Shared<int32>(5)];
            return pair[index].value;
        }
    ` }, { names: ["run", "read"] });
    const code = text(output, output.manifest.exports[0].module);
    assert.match(code, /release\w*\(pair\[1\]\);\s+release\w*\(pair\[0\]\);/);
    exercise(output, `
        assert.equal(api.read(0), 2);
        assert.equal(api.read(1), 5);
        assert.throws(() => api.read(2), error => error.category === "Bounds");
        assert.deepEqual([0, 1, 2, 3, 4].map(api.run), [121121, 21, 21, 21, 2121]);
    `);
});
