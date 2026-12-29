import assert from "node:assert/strict";
import { before, test } from "node:test";
import { arm, element, field, load, Program } from "./build.mjs";
import { Log } from "./log.mjs";

before(load);

// Owners that write their number when they are released, in a record, a list and an array.
class Owners {
    constructor() {
        const program = (this.program = new Program()),
            log = (this.log = new Log(program)),
            { owner } = log;
        this.maybe = program.union(owner, program.absence);
        program.cleanup(this.maybe, [["arm", owner]]);
        this.list = program.list(owner);
        this.array = program.array(owner, 3);
        for (const type of [this.list, this.array]) {
            program.cleanup(type, [["elements", owner]]);
        }
        this.triple = program.record("Triple", { a: owner, b: owner, c: owner });
        program.cleanup(this.triple, [
            [2, owner],
            [1, owner],
            [0, owner],
        ]);
    }
    record(code, place) {
        const made = code.begin(code.temporary(this.triple));
        [1, 2, 3].forEach((number, at) =>
            code.write([made, field(at, this.log.owner)], this.log.make(code, place, number)),
        );
        code.complete(made);
        return made;
    }
    items(code, place, count, type = this.list) {
        return code.items(
            code.temporary(type),
            Array.from({ length: count }, (_, at) => this.log.make(code, place, at + 1)),
        );
    }
    // What a scope releases, after which the event 0 follows.
    events(write) {
        return this.log.events((code, place) => {
            code.scope(() => {
                write(code, place);
            });
            this.log.note(code, place, 0);
        });
    }
}

test("the fields of a record go to slots in the order of the layout", () => {
    for (const [at, expected] of [
        [0, 7],
        [1, "seven"],
    ]) {
        const program = new Program(),
            { int32, text } = program,
            pair = program.record("Pair", { a: int32, b: text });
        const code = program.code(),
            out = code.output([int32, text][at]),
            made = code.begin(code.temporary(pair));
        code.writeConstant([made, field(0, int32)], program.number(7));
        code.writeConstant([made, field(1, text)], program.textValue("seven"));
        code.complete(made);
        code.leave(out, code.unpack(made, [code.temporary(int32), code.temporary(text)])[at]);
        assert.equal(program.value(code.done("part", out)), expected);
    }
});

test("parts that nobody takes are released from the last to the first, and no hook of the whole runs", () => {
    const owners = new Owners(),
        { owner } = owners.log;
    assert.deepEqual(
        owners.events((code, place) =>
            code.unpack(
                owners.record(code, place),
                [0, 1, 2].map(() => code.temporary(owner)),
            ),
        ),
        [3, 2, 1, 0],
    );
    const taken = new Owners();
    assert.deepEqual(
        taken.events((code, place) => {
            const kept = code.local(taken.log.owner);
            code.scope(() => {
                const [, b] = code.unpack(
                    taken.record(code, place),
                    [0, 1, 2].map(() => code.temporary(taken.log.owner)),
                );
                code.write([kept], b);
            });
            taken.log.note(code, place, 9);
        }),
        [3, 1, 9, 2, 0],
    );
});

test("a failure after the parts were taken releases what is still in their slots", () => {
    for (const [moved, expected] of [
        [-1, [3, 2, 1, 8, 0]],
        [0, [3, 2, 1, 8, 0]],
        [2, [2, 1, 3, 8, 0]],
    ]) {
        const owners = new Owners(),
            { log, program } = owners;
        assert.deepEqual(
            owners.events((code, place) =>
                code.protect(
                    () =>
                        code.scope(() => {
                            const name = code.local(log.owner);
                            code.scope(() => {
                                const parts = code.unpack(
                                    owners.record(code, place),
                                    [0, 1, 2].map(() => code.temporary(log.owner)),
                                );
                                if (moved >= 0) {
                                    code.write([name], parts[moved]);
                                }
                                code.compute(code.temporary(program.int32), "Divide", 1, 0);
                            });
                        }),
                    () => log.note(code, place, 8),
                ),
            ),
            expected,
        );
    }
});

test("a list gives names, gaps and the rest, and the elements without a name end first", () => {
    const run = (count, shape) => {
        const owners = new Owners(),
            { log } = owners;
        return owners.events((code, place) => {
            const value = owners.items(code, place, count),
                given = code.temporary(owners.program.uint32);
            const named = shape.named.map(position => [position, code.temporary(owners.maybe)]);
            const skipped = shape.gaps ? code.temporary(owners.list) : -1,
                tail = shape.tail ? code.temporary(owners.list) : -1;
            code.unpackList(value, { count: given, width: shape.width, named, skipped, tail });
            log.note(code, place, 7);
        });
    };
    // [a, , c] of five: the gap and the two at the end are in one list.
    assert.deepEqual(run(5, { width: 3, named: [0, 2], gaps: true }), [7, 5, 4, 2, 3, 1, 0]);
    // [a, , c, ...tail]
    assert.deepEqual(run(5, { width: 3, named: [0, 2], gaps: true, tail: true }), [7, 5, 4, 2, 3, 1, 0]);
    // [a, b, ...tail] of one, two and three.
    assert.deepEqual(
        [1, 2, 3].map(count => run(count, { width: 2, named: [0, 1], tail: true })),
        [
            [7, 1, 0],
            [7, 2, 1, 0],
            [7, 3, 2, 1, 0],
        ],
    );
    // [, b] of none.
    assert.deepEqual(run(0, { width: 2, named: [1], gaps: true }), [7, 0]);
});

test("an array gives its elements without a count and without null", () => {
    const owners = new Owners(),
        { log } = owners,
        gaps = owners.program.array(log.owner, 2);
    owners.program.cleanup(gaps, [["elements", log.owner]]);
    assert.deepEqual(
        owners.events((code, place) => {
            const named = code.temporary(log.owner),
                skipped = code.temporary(gaps);
            code.unpackList(owners.items(code, place, 3, owners.array), { width: 3, named: [[1, named]], skipped });
            log.note(code, place, 7);
        }),
        [7, 3, 1, 2, 0],
    );
});

test("the count tells a missing element from one that is null", () => {
    const answer = values => {
        const program = new Program(),
            { int32, uint32, absence } = program,
            maybe = program.union(int32, absence),
            list = program.list(maybe);
        const result = program.record("Result", { count: uint32, first: maybe, second: maybe });
        const code = program.code(),
            out = code.output(result),
            made = code.begin(code.temporary(result));
        const wide = values.map(value =>
            code.widen(code.temporary(maybe), value === null ? absence : int32, {
                constant: value === null ? program.absent() : program.number(value),
            }),
        );
        const count = code.temporary(uint32),
            first = code.temporary(maybe),
            second = code.temporary(maybe);
        code.unpackList(code.items(code.temporary(list), wide), {
            count,
            width: 2,
            named: [
                [0, first],
                [1, second],
            ],
        });
        [
            [uint32, count],
            [maybe, first],
            [maybe, second],
        ].forEach(([type, slot], at) => code.write([made, field(at, type)], slot));
        code.complete(made);
        code.leave(out, made);
        return program.value(code.done("count", out));
    };
    assert.deepEqual([[], [null], [4], [4, null], [4, 5, 6]].map(answer), [
        [0, [null], [null]],
        [1, [null], [null]],
        [1, [4], [null]],
        [2, [4], [null]],
        [3, [4], [5]],
    ]);
});

// One name of a pattern after the elements were taken: with a default the count decides, else a check of the index.
function settle(program, log, code, place, { count, position, slot, fallback }) {
    const { uint32, truth, int32 } = program,
        at = { constant: program.number(position, "uint32") },
        name = code.local(int32);
    if (fallback === undefined) {
        code.bound(at, [count]);
        code.write([name], code.copy(code.temporary(int32), [slot, arm(int32)]));
        return name;
    }
    const there = code.compare(code.temporary(truth), "less", at, [count], "uint32");
    code.choose(
        [there],
        () => code.write([name], code.copy(code.temporary(int32), [slot, arm(int32)])),
        () => {
            log.note(code, place, fallback);
            code.writeConstant([name], program.number(fallback));
        },
    );
    return name;
}

test("a default and a missing element come in the order of the names, also in a nested pattern", () => {
    const run = (length, names, nested) => {
        const program = new Program(),
            log = new Log(program),
            { int32, uint32, absence } = program;
        const maybe = program.union(int32, absence),
            list = program.list(int32),
            outer = program.list(list),
            inner = program.union(list, absence);
        return log.events((code, place) =>
            code.protect(
                () =>
                    code.scope(() => {
                        const items = code.items(
                            code.temporary(list),
                            Array.from({ length }, (_, at) => ({ constant: program.number(at + 1) })),
                        );
                        let value = items;
                        if (nested) {
                            const count = code.temporary(uint32),
                                only = code.temporary(inner);
                            code.unpackList(code.items(code.temporary(outer), [items]), {
                                count,
                                width: 1,
                                named: [[0, only]],
                            });
                            code.bound({ constant: program.number(0, "uint32") }, [count]);
                            value = code.move(code.temporary(list), [only, arm(list)]);
                        }
                        const count = code.temporary(uint32),
                            slots = names.map(() => code.temporary(maybe));
                        code.unpackList(value, {
                            count,
                            width: names.length,
                            named: slots.map((slot, position) => [position, slot]),
                        });
                        slots.forEach((slot, position) =>
                            log.note(code, place, [
                                settle(program, log, code, place, { count, position, slot, fallback: names[position] }),
                            ]),
                        );
                    }),
                () => log.note(code, place, 99),
            ),
        );
    };
    for (const nested of [false, true]) {
        // const [a = mark(), b] = move(xs), and const [a, b = mark()] = move(xs)
        assert.deepEqual(
            [0, 1, 2].map(length => run(length, [50, undefined], nested)),
            [
                [50, 50, 99],
                [1, 99],
                [1, 2],
            ],
        );
        assert.deepEqual(
            [0, 1, 2].map(length => run(length, [undefined, 50], nested)),
            [[99], [1, 50, 50], [1, 2]],
        );
    }
});

test("one name of a long array costs nothing for the others, and a rest grows with the length", () => {
    const used = (length, rest) => {
        const program = new Program(),
            { int32, uint32 } = program,
            code = program.code(),
            out = code.output(int32);
        const value = code.fill(code.temporary(program.array(int32, length))),
            first = code.temporary(int32),
            tail = rest ? code.temporary(program.list(int32)) : -1;
        code.unpackList(value, { width: 1, named: [[0, first]], tail });
        const last = code.local(uint32);
        code.writeConstant([last], program.number(length - 2, "uint32"));
        code.leave(out, rest ? code.copy(code.temporary(int32), [tail, element(last, int32)]) : first);
        const evaluation = program.evaluate(code.done("long", out));
        assert.equal(evaluation.run(), "produced");
        assert.equal(evaluation.value(), 0);
        return evaluation.used()[0];
    };
    assert.equal(used(100_000, false), used(10, false));
    assert.equal(used(100_000, true) - used(50_000, true), 50_000);
});

test("what the account does not have is not taken", () => {
    const program = new Program(),
        { int32 } = program,
        code = program.code(),
        out = code.output(int32);
    const value = code.fill(code.temporary(program.array(int32, 1000))),
        first = code.temporary(int32),
        tail = code.temporary(program.list(int32));
    code.unpackList(value, { width: 1, named: [[0, first]], tail });
    code.leave(out, first);
    assert.match(program.evaluate(code.done("short", out), { steps: 500 }).run(), /steps/);
});
