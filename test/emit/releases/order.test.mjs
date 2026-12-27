import assert from "node:assert/strict";
import { test } from "node:test";
import { load, field, Program, target } from "../../program/build.mjs";
import { random } from "../../program/source.mjs";
import { run } from "../../program/run.mjs";

test.before(load);

// Random bodies whose values come from calls. Each call reports what it got and changes the object that others read.
// The interpreter runs the operations one after the other, so a value that is written into a later expression by the
// backend must not move over an effect.
class Writer {
    constructor(program, state, call, code, seed) {
        const source = random(seed);
        this.pick = count => source.next().value % count;
        this.program = program; this.state = state; this.code = code; this.steps = []; this.calls = 0;
        this.object = code.input(state, "change");
        this.host = code.input(call);
        this.locals = [code.local(program.int32), code.local(program.int32)];
        this.out = code.output(program.int32);
        this.open = [];
    }

    step(action) { this.steps.push(action); }
    gather(write) { const outside = this.steps; this.steps = []; write(); const inside = this.steps; this.steps = outside; return inside; }
    number() { return this.code.temporary(this.program.int32); }
    field(position) { return [this.object, target(this.state), field(position, this.program.int32)]; }
    keep(slot) { this.open.push(slot); }
    // Mostly the newest values in the order in which they were computed, as in source code, and sometimes any other.
    takes(count) {
        while (this.open.length < count) this.keep(this.read());
        if (this.pick(6) > 0) return this.open.splice(this.open.length - count);
        return Array.from({ length: count }, () => this.open.splice(this.pick(this.open.length), 1)[0]);
    }
    take() { return this.takes(1)[0]; }

    read() {
        const slot = this.number(), which = this.pick(4), position = which % 2;
        if (which < 2) { this.code.copy(slot, this.field(position)); this.step(run => run.set(slot, run.object[position])); }
        else { const local = this.locals[position]; this.code.copy(slot, [local]); this.step(run => run.set(slot, run.get(local))); }
        return slot;
    }
    call() {
        const id = this.calls += 1, inputs = this.takes(2), slot = this.number();
        inputs.push({ constant: this.program.number(id) });
        this.code.callValue(this.host, inputs, slot);
        this.step(run => run.set(slot, run.call(...inputs.map(input => typeof input === "object" ? id : run.get(input)))));
        return slot;
    }
    compute() {
        const [left, right] = this.takes(2), slot = this.number(), name = this.pick(2) === 0 ? "Add" : "Subtract";
        this.code.compute(slot, name, [left], [right]);
        this.step(run => run.set(slot, name === "Add" ? run.get(left) + run.get(right) : run.get(left) - run.get(right)));
        return slot;
    }
    store() {
        const value = this.take(), which = this.pick(4), position = which % 2;
        if (which < 2) { this.code.write(this.field(position), value); this.step(run => { run.object[position] = run.get(value); }); }
        else { const local = this.locals[position]; this.code.write([local], value); this.step(run => run.set(local, run.get(value))); }
    }
    // A branch whose two sides give a value, or do something.
    choose(depth) {
        const { code } = this, left = this.take(), truth = code.temporary(this.program.truth), valued = this.pick(2) === 0, slot = valued ? this.number() : -1;
        code.compare(truth, "less", [left], 500);
        this.step(run => run.set(truth, run.get(left) < 500));
        const side = () => this.gather(() => {
            const outside = this.open;
            this.open = [];
            this.block(depth, 1 + this.pick(3), valued);
            // All values of the side become one, so that the branch can be an expression.
            if (valued) {
                while (this.open.length > 1) this.keep(this.compute());
                const value = this.take();
                code.write([slot], value);
                this.step(run => run.set(slot, run.get(value)));
            }
            this.open = outside;
        });
        let yes, no;
        code.choose([truth], () => { yes = side(); }, () => { no = side(); });
        this.step(run => run.all(run.get(truth) ? yes : no));
        if (valued) this.keep(slot);
    }

    // With `pure` there are only values and calls, no statements.
    block(depth, count, pure = false) {
        for (; count > 0; count -= 1) {
            const kind = this.pick(pure ? 7 : depth === 0 ? 9 : 11);
            if (kind < 3) this.keep(this.read());
            else if (kind < 5) this.keep(this.call());
            else if (kind < 7) this.keep(this.compute());
            else if (kind < 9) this.store();
            else this.choose(depth - 1);
        }
    }

    body() {
        const { code } = this;
        for (const local of this.locals) { code.compute(local, "Add", local, 0); this.step(run => run.set(local, local)); }
        this.block(3, 20);
        const last = this.call();
        code.leave(this.out, last);
        this.step(run => { run.result = run.get(last); });
        return this;
    }

    interpret() {
        const values = new Map(), object = [1, 2], log = [];
        const run = {
            object, set: (slot, value) => values.set(slot, value), get: slot => values.get(slot),
            call: (...inputs) => report(log, object, inputs), all(steps) { for (const step of steps) step(run); },
        };
        run.all(this.steps);
        return { log, object, result: run.result };
    }
}

// Changes both numbers of the object, so that a read before a call differs from one after it.
function report(log, object, inputs) {
    log.push([...inputs, ...object]);
    object[0] = (object[0] * 7 + inputs[0] + 1000) % 1000 | 0;
    object[1] = (object[1] + inputs[1] * 3 + log.length + 1000) % 1000 | 0;
    return (inputs[0] + log.length * 37) % 1000 | 0;
}

test("values that are written into a later expression do not move over an effect", async () => {
    const program = new Program(), { int32 } = program, state = program.record("State", { first: int32, second: int32 }), call = program.callable([int32, int32, int32], int32);
    const bodies = [];
    for (let seed = 1; seed <= 400; seed += 1) {
        const code = program.code(), body = new Writer(program, state, call, code, seed).body();
        code.done("run" + seed, body.out);
        bodies.push([seed, body]);
    }
    const { api, text } = await run(program);
    let calls = 0;
    for (const [seed, body] of bodies) {
        const wanted = body.interpret(), log = [], object = [1, 2];
        const seen = { get first() { return object[0]; }, set first(value) { object[0] = value; }, get second() { return object[1]; }, set second(value) { object[1] = value; } };
        const result = api["run" + seed](seen, (...inputs) => report(log, object, inputs));
        const shown = new RegExp("function run" + seed + "\\([^]*?\\n}").exec(text)?.[0];
        assert.deepEqual({ log, object, result }, wanted, "seed " + seed + "\n" + shown);
        calls += log.length;
    }
    assert.ok(calls > 2000, String(calls));
    // Expressions must really be written inside each other, or the test says nothing.
    assert.match(text, /\$2\([^;\n]*\$2\(/);
    assert.match(text, /\$2\([^;\n]*\$1\.first/);
});
