import assert from "node:assert/strict";
import { test } from "node:test";
import { random, run } from "../../../support/source.mjs";

// Random bodies whose values come from calls. Each call reports what it got and changes the object that others read.
// The interpreter runs the operations one after the other, so a value that is written into a later expression by the
// backend must not move over an effect.
class Writer {
    constructor(seed) {
        const source = random(seed);
        this.pick = count => source.next().value % count;
        this.steps = [];
        this.calls = 0;
        this.open = [];
        this.expressions = ["a", "b"];
        this.lines = ["let a: int32 = 2;", "let b: int32 = 3;"];
        this.step(run => {
            run.set(0, 2);
            run.set(1, 3);
        });
    }

    step(action) {
        this.steps.push(action);
    }
    number(text) {
        return this.expressions.push(text) - 1;
    }
    at(slot) {
        return this.expressions[slot];
    }
    field(position) {
        return position === 0 ? "state.first" : "state.second";
    }

    // Pending expressions nest from left to right. Name their values before a
    // statement or before taking them in another order.
    save() {
        for (const slot of this.open) {
            const name = "v" + slot;
            if (this.at(slot) === name) {
                continue;
            }
            this.lines.push("const " + name + " = " + this.at(slot) + ";");
            this.expressions[slot] = name;
        }
    }

    keep(slot) {
        this.open.push(slot);
    }
    // Mostly the newest values in the order in which they were computed, as in source code, and sometimes any other.
    takes(count) {
        while (this.open.length < count) {
            this.keep(this.read());
        }
        if (this.pick(6) > 0) {
            return this.open.splice(this.open.length - count);
        }
        this.save();
        return Array.from({ length: count }, () => this.open.splice(this.pick(this.open.length), 1)[0]);
    }
    take() {
        return this.takes(1)[0];
    }

    read() {
        const which = this.pick(4),
            position = which % 2;
        const slot = this.number(which < 2 ? this.field(position) : this.at(position));
        this.step(run => run.set(slot, which < 2 ? run.object[position] : run.get(position)));
        return slot;
    }
    call() {
        const id = (this.calls += 1),
            [a, b] = this.takes(2);
        const slot = this.number(`host(${this.at(a)}, ${this.at(b)}, ${id})`);
        this.step(run => run.set(slot, run.call(run.get(a), run.get(b), id)));
        return slot;
    }
    compute() {
        const [left, right] = this.takes(2),
            add = this.pick(2) === 0;
        const slot = this.number(`(${this.at(left)} ${add ? "+" : "-"} ${this.at(right)})`);
        this.step(run => run.set(slot, add ? run.get(left) + run.get(right) : run.get(left) - run.get(right)));
        return slot;
    }
    store() {
        const value = this.take(),
            which = this.pick(4),
            position = which % 2;
        this.save();
        this.lines.push((which < 2 ? this.field(position) : this.at(position)) + " = " + this.at(value) + ";");
        if (which < 2) {
            this.step(run => {
                run.object[position] = run.get(value);
            });
        } else {
            this.step(run => run.set(position, run.get(value)));
        }
    }
    // A branch whose two sides give a value, or do something.
    choose(depth) {
        const left = this.take(),
            valued = this.pick(2) === 0,
            truth = this.at(left) + " < 500";
        this.save();
        const yes = this.side(depth, valued),
            no = this.side(depth, valued);
        const slot = valued ? this.number("v" + this.expressions.length) : null;
        if (valued && !yes.lines && !no.lines) {
            this.expressions[slot] = `(${truth} ? ${this.at(yes.value)} : ${this.at(no.value)})`;
        } else {
            if (valued) {
                this.lines.push(`let ${this.at(slot)}: int32;`);
            }
            const branch = part => part.lines + (valued ? this.at(slot) + " = " + this.at(part.value) + ";" : "");
            this.lines.push(`if (${truth}) { ${branch(yes)} } else { ${branch(no)} }`);
        }
        this.step(run => {
            const chosen = run.get(left) < 500 ? yes : no;
            run.all(chosen.steps);
            if (valued) {
                run.set(slot, run.get(chosen.value));
            }
        });
        if (valued) {
            this.keep(slot);
        }
    }

    side(depth, valued) {
        const { lines, steps, open } = this;
        this.lines = [];
        this.steps = [];
        this.open = [];
        this.block(depth, 1 + this.pick(3), valued);
        if (valued) {
            while (this.open.length > 1) {
                this.keep(this.compute());
            }
        }
        const value = valued ? this.take() : null;
        this.save();
        const side = { lines: this.lines.join(" "), steps: this.steps, value };
        this.lines = lines;
        this.steps = steps;
        this.open = open;
        return side;
    }

    // With `pure` there are only values and calls, no statements.
    block(depth, count, pure = false) {
        for (; count > 0; count -= 1) {
            const kind = this.pick(pure ? 7 : depth === 0 ? 9 : 11);
            if (kind < 3) {
                this.keep(this.read());
            } else if (kind < 5) {
                this.keep(this.call());
            } else if (kind < 7) {
                this.keep(this.compute());
            } else if (kind < 9) {
                this.store();
            } else {
                this.choose(depth - 1);
            }
        }
    }

    body(seed) {
        this.block(3, 20);
        const last = this.call();
        this.save();
        this.step(run => {
            run.result = run.get(last);
        });
        this.source = `export function run${seed}(state: mut<State>, host: (a:int32,b:int32,c:int32) => int32): int32 {
            ${this.lines.join("\n")}
            return ${this.at(last)};
        }`;
        return this;
    }

    interpret() {
        const values = new Map(),
            object = [1, 2],
            log = [];
        const run = {
            object,
            set: (slot, value) => values.set(slot, value),
            get: slot => values.get(slot),
            call: (...inputs) => report(log, object, inputs),
            all(steps) {
                for (const step of steps) {
                    step(run);
                }
            },
        };
        run.all(this.steps);
        return { log, object, result: run.result };
    }
}

// Changes both numbers of the object, so that a read before a call differs from one after it.
function report(log, object, inputs) {
    log.push([...inputs, ...object]);
    object[0] = ((object[0] * 7 + inputs[0] + 1000) % 1000) | 0;
    object[1] = ((object[1] + inputs[1] * 3 + log.length + 1000) % 1000) | 0;
    return ((inputs[0] + log.length * 37) % 1000) | 0;
}

test("values that are written into a later expression do not move over an effect", async () => {
    const bodies = Array.from({ length: 400 }, (_, index) => [index + 1, new Writer(index + 1).body(index + 1)]);
    const source = "type State = { first: int32, second: int32 };\n" + bodies.map(([, body]) => body.source).join("\n");
    const { api, text } = await run(source);
    let calls = 0;
    for (const [seed, body] of bodies) {
        const wanted = body.interpret(),
            log = [],
            object = [1, 2];
        const seen = {
            get first() {
                return object[0];
            },
            set first(value) {
                object[0] = value;
            },
            get second() {
                return object[1];
            },
            set second(value) {
                object[1] = value;
            },
        };
        const result = api["run" + seed]([seen], 0, (...inputs) => report(log, object, inputs));
        const shown = new RegExp("function run" + seed + "\\([^]*?\\n}").exec(text)?.[0];
        assert.deepEqual({ log, object, result }, wanted, "seed " + seed + "\n" + shown);
        calls += log.length;
    }
    assert.ok(calls > 2000, String(calls));
    // Expressions must really be written inside each other, or the test says nothing.
    assert.match(text, /host\([^;\n]*host\(/);
    assert.match(text, /host\([^;\n]*state(?:\[\w+\])?\.first/);
});
