import { installed, exercise } from "../../support/project.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { random, run } from "../../support/source.mjs";

test("a temporary is written where it is used, and a returned value in the return", async () => {
    const { text, api } = await run("export function divide(a:int32,b:int32):int32 { return a/b; }");
    assert.equal(api.divide(10, 2), 5);
    assert.throws(
        () => api.divide(2147483647, 0),
        error => error instanceof Error && error.name === "Error" && error.category === "ZeroDivisor",
    );
    assert.doesNotMatch(text, /let /);
});

test("a branch with values is an expression, and one with checks is a statement", async () => {
    const { text, api } = await run(`
        export function least(a:int32,b:int32):int32 { return a < b ? a : b; }
        export function after(a:int32,b:int32):int32 { return a < b ? 4/a : 6/b; }
    `);
    assert.deepEqual([api.least(1, 2), api.least(5, 2), api.after(1, 2), api.after(5, 2)], [1, 2, 4, 3]);
    assert.equal(api.after(-1, 0), -4);
    assert.throws(() => api.after(0, 0), { category: "ZeroDivisor" });
    assert.match(text, /return a < b \? a : b;/);
    assert.match(text, /if \(a < b\)/);
});

test("a loop leaves by its head, and a step with a check follows the body", async () => {
    const { text, api } = await run(`
        export function sum(count:int32):int32 {
            let sum:int32 = 0;
            for (let i:int32 = 0; i < count; i = i+count/count) {
                if (i === 2) continue;
                sum = sum+i;
            }
            return sum;
        }
    `);
    assert.equal(api.sum(5), 0 + 1 + 3 + 4);
    assert.equal(api.sum(-1), 0);
    assert.match(text, /while \(i < count\) \{/);
});

test("a write through a loan with a key changes the storage of the caller", async () => {
    const { api } = await run("export function set(it:mut<int32>,from:int32):void { it = from; }");
    const pixel = { red: 1 };
    api.set(pixel, "red", 7);
    assert.equal(pixel.red, 7);
});

test("a copy is independent if the original can change", async () => {
    const { api } = await run(`
        type Pixel = { red:int32 };
        type Line = { from:Pixel, to:Pixel };
        export function duplicate(line:Line):Line { return line.clone(); }
    `);
    const old = { from: { red: 1 }, to: { red: 2 } },
        next = api.duplicate(old);
    assert.deepEqual(next, old);
    next.from.red = 9;
    assert.equal(old.from.red, 1);
});

test("the test of an arm fits the form of the union", async () => {
    const { api } = await run(`
        type Pixel = { red:int32 };
        export function number(v:int32|string|null):boolean { return is<int32>(v); }
        export function object(v:Pixel|string|null):boolean { return is<Pixel>(v); }
        export function there(v:Pixel|null):boolean { return is<Pixel>(v); }
        export function none(v:Pixel|null):boolean { return v === null; }
    `);
    const cases = [
        [
            "number",
            [
                [3, true],
                ["a", false],
                [null, false],
            ],
        ],
        [
            "object",
            [
                [{ red: 1 }, true],
                [null, false],
                ["a", false],
            ],
        ],
        [
            "there",
            [
                [{ red: 1 }, true],
                [null, false],
            ],
        ],
        [
            "none",
            [
                [{ red: 1 }, false],
                [null, true],
            ],
        ],
    ];
    for (const [name, samples] of cases) {
        for (const [value, wanted] of samples) {
            assert.equal(api[name](value), wanted, name);
        }
    }
});

// Each expression has a source spelling and an independent operation on the interpreter's locals.
function local(name) {
    return { text: name, value: slots => slots[name] };
}

function operand({ pick, locals }) {
    if (pick(4)) {
        return local(locals[pick(locals.length)]);
    }
    const n = pick(9);
    return { text: String(n), value: () => n };
}

function condition(state) {
    const a = operand(state),
        b = operand(state),
        less = state.pick(2),
        negate = !state.pick(3);
    return {
        text: (negate ? "!" : "") + "(" + a.text + (less ? " < " : " === ") + b.text + ")",
        value: slots => negate !== (less ? a.value(slots) < b.value(slots) : a.value(slots) === b.value(slots)),
    };
}

function expression(state, depth) {
    const { pick, locals } = state;
    if (!depth || !pick(4)) {
        return local(locals[pick(locals.length)]);
    }
    if (!pick(5)) {
        const test = condition(state),
            yes = expression(state, depth - 1),
            no = expression(state, depth - 1);
        return {
            text: "(" + test.text + " ? " + yes.text + " : " + no.text + ")",
            value: slots => (test.value(slots) ? yes : no).value(slots),
        };
    }
    const a = expression(state, depth - 1),
        b = pick(2) ? expression(state, depth - 1) : operand(state);
    const op = pick(4);
    return {
        text: "(" + a.text + ["+", "-", "*", "/"][op] + b.text + ")",
        value(slots) {
            const x = BigInt(a.value(slots)),
                y = BigInt(b.value(slots));
            if (op === 3 && y === 0n) {
                throw new RangeError("Divide");
            }
            const exact = op === 0 ? x + y : op === 1 ? x - y : op === 2 ? x * y : x / y;
            return Number(BigInt.asIntN(32, exact));
        },
    };
}

function store(state, create = false) {
    const { pick, locals } = state;
    const slot = create ? "v" + state.serial++ : locals[pick(locals.length)];
    const from = expression(state, 3);
    if (create) {
        locals.push(slot);
    }
    return {
        text: (create ? "let " + slot + ":int32" : slot) + " = " + from.text + ";",
        run(slots) {
            slots[slot] = from.value(slots);
        },
    };
}

function leave(state, kind, mark) {
    if (!kind || !mark) {
        const result = expression(state, 1);
        return { text: "return " + result.text + ";", run: slots => ({ value: result.value(slots) }) };
    }
    const jump = state.pick(2) ? "break" : "continue";
    return { text: jump + " " + mark + ";", run: () => ({ jump, mark }) };
}

function statement(state, depth, loops) {
    const { pick } = state;
    const kind = pick(depth ? 7 : 3);
    if (kind < 3) {
        return store(state, kind === 2);
    }
    if (kind >= 5) {
        return repeat(state, depth, loops);
    }
    const test = condition(state),
        last = pick(4),
        mark = loops[pick(loops.length)];
    const yes = block(state, depth - 1, loops);
    const exit = last < 2 ? leave(state, last, mark) : null;
    const no = pick(2) ? block(state, depth - 1, loops) : null;
    return {
        text: "if (" + test.text + ") {" + yes.text + (exit?.text ?? "") + "}" + (no ? " else {" + no.text + "}" : ""),
        run: slots => (test.value(slots) ? (yes.run(slots) ?? exit?.run(slots)) : no?.run(slots)),
    };
}

function repeat(state, depth, loops) {
    const i = "i" + state.serial++,
        mark = "loop" + i,
        limit = state.pick(4);
    const body = block(state, depth - 1, [...loops, mark]);
    const step = !state.pick(3) ? store(state) : null;
    // The extra step runs on continue and before the last test as well.
    return {
        text:
            mark +
            ": for(let " +
            i +
            ":int32=0;;" +
            i +
            " = (" +
            i +
            "+1)) {" +
            (step ? "if (" + i + " !== 0) {" + step.text + "}" : "") +
            "if (" +
            i +
            " >= " +
            limit +
            ") break;" +
            body.text +
            "}",
        run(slots) {
            for (let round = 0; round < limit; round++) {
                const result = body.run(slots);
                if (result && result.mark !== mark) {
                    return result;
                }
                if (result?.jump === "break") {
                    return;
                }
                step?.run(slots);
            }
        },
    };
}

function block(state, depth, loops) {
    const known = state.locals.length;
    const steps = Array.from({ length: 1 + state.pick(3) }, () => statement(state, depth, loops));
    state.locals.length = known;
    return {
        text: steps.map(step => step.text).join("\n"),
        run(slots) {
            for (const step of steps) {
                const result = step.run(slots);
                if (result) {
                    return result;
                }
            }
        },
    };
}

function randomBody(seed) {
    const source = random(seed);
    const state = { serial: 0, locals: ["x", "y"], pick: count => source.next().value % count };
    const body = block(state, 3, []),
        end = leave(state, 0);
    return {
        text:
            "export function run" +
            seed +
            "(a:int32,b:int32):int32 {let x:int32 = a;let y:int32 = b;" +
            body.text +
            end.text +
            "}",
        interpret(x, y) {
            const slots = { x, y };
            return (body.run(slots) ?? end.run(slots)).value;
        },
    };
}

function outcome(action) {
    try {
        return String(action());
    } catch (error) {
        if (error instanceof RangeError) {
            return "fault " + error.message;
        }
        if (error instanceof Error && error.name === "Error" && error.category === "ZeroDivisor") {
            return "fault " + error.operation;
        }
        throw error;
    }
}

test("random bodies do what an interpreter of their operations does", async () => {
    const bodies = Array.from({ length: 400 }, (_, i) => [i + 1, randomBody(i + 1)]);
    const { api } = await run(bodies.map(([, body]) => body.text).join("\n")),
        results = new Map();
    for (const [seed, body] of bodies) {
        for (const inputs of [
            [0, 0],
            [1, 2],
            [-3, 5],
            [70000, 70000],
            [2147483647, -2147483648],
        ]) {
            const wanted = outcome(() => body.interpret(...inputs));
            assert.equal(
                outcome(() => api["run" + seed](...inputs)),
                wanted,
                "seed " + seed + " with " + inputs,
            );
            const kind = wanted.startsWith("fault") ? "fault" : "value";
            results.set(kind, (results.get(kind) ?? 0) + 1);
        }
    }
    assert.ok(results.get("fault") > 100 && results.get("value") > 100, JSON.stringify([...results]));
});

test("an ignored map lookup evaluates its key exactly once", () => {
    const output = installed(
        `
        import { Map } from "common:collections";
        function key(calls: mut<int32>): int32 { calls += 1; return calls; }
        export function probe(): int32 {
            let calls: int32 = 0;
            let items = new Map<int32, int32>();
            items.set(1, 7);
            items.get(key(calls));
            items.get(key(calls));
            return calls * 10 + items[1];
        }
    `,
        ["probe"],
    );
    exercise(output, "assert.equal(api.probe(), 27);");
});

test("a whole slice keeps the original range", async () => {
    const { api } = await run(`
        export function whole(input:Slice<int32>):borrow<Slice<int32>,input> { return input; }
        export function part(input:Slice<int32>):borrow<Slice<int32>,input> { return input.slice(0); }
    `);
    const view = { data: [1, 2, 3, 4], start: 1, count: 2 };
    assert.equal(api.whole(view), view);
    const part = api.part(view);
    assert.deepEqual(part, view);
    assert.equal(part.data, view.data);
});
