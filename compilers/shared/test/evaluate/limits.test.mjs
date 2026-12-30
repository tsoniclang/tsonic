import assert from "node:assert/strict";
import { before, test } from "node:test";
import { element, field, load, Program, target } from "./build.mjs";
import { Log } from "./log.mjs";

before(load);

// The checked body adds a current error slot for operations that can fail,
// including integer division. It is absent from the written slots.
const errorSlot = 16;

// The cost of a body, without its `Leave` and the frame for its written slots.
function cost(write) {
    const program = new Program(),
        code = program.code();
    const setup = write(code, program),
        evaluation = program.evaluate(code.done("start"));
    const outcome = evaluation.run(),
        [steps, frames, bytes] = evaluation.used();
    assert.equal(frames, 0);
    return [outcome === "produced" ? steps - 1 : steps, bytes - 64 - 16 * code.types.length, outcome, setup];
}
const point = program => program.record("Point", { x: program.int32, y: program.int32 });
const made = (code, type) => {
    const it = code.begin(code.temporary(type));
    for (const at of [0, 1]) {
        code.writeConstant([it, field(at, code.program.int32)], code.program.number(at));
    }
    code.complete(it);
    return it;
};

// A class with a hook that does nothing, and an object of it.
function closing(program) {
    const type = program.record("Closing", { x: program.int32 }),
        hook = program.code();
    hook.input(type, "change");
    program.cleanup(type, [], hook.done("close"));
    return type;
}
function closed(code, type) {
    const it = code.begin(code.temporary(type));
    code.writeConstant([it, field(0, code.program.int32)], code.program.number(1));
    code.complete(it);
    return it;
}

function valueActionCases() {
    return {
        "a number": [code => code.compute(code.temporary(code.program.int32), "Add", 1, 2), 1, 0],
        "a text": [
            code => code.writeConstant([code.local(code.program.text)], code.program.textValue("long text")),
            1,
            0,
        ],
        "an object": [(code, program) => made(code, point(program)), 4 + 1, 32 + 32],
        "a copy of an object": [
            (code, program) => {
                const type = point(program),
                    it = made(code, type);
                code.copy(code.temporary(type), [it]);
            },
            4 + 1 + 2 + 2,
            64 + 64,
        ],
        "a move": [
            (code, program) => {
                const type = point(program),
                    it = made(code, type);
                code.move(code.temporary(type), [it]);
            },
            5 + 1,
            64,
        ],
        "an array": [
            (code, program) =>
                code.items(
                    code.temporary(program.array(program.int32, 3)),
                    [1, 2, 3].map(value => ({ constant: program.number(value) })),
                ),
            1,
            32 + 48,
        ],
        "an interface value with its object": [
            (code, program) => {
                const type = point(program),
                    seen = program.view();
                code.show(code.temporary(seen), program.delivery(type, seen, []), made(code, type), "value");
            },
            4 + 1,
            64 + 48,
        ],
        "an interface value with a loan": [
            (code, program) => {
                const type = point(program),
                    seen = program.view(),
                    it = made(code, type),
                    own = code.local(type);
                code.write([own], it);
                code.show(code.temporary(seen, "change"), program.delivery(type, seen, []), code.loan([own], type));
            },
            4 + 3 + 1,
            64,
        ],
        "a filled array": [
            (code, program) => code.fill(code.temporary(program.array(program.int32, 1_000_000))),
            1,
            48,
        ],
        "elements that are written": [
            (code, program) => {
                const type = program.array(program.int32, 1_000_000),
                    it = code.fill(code.temporary(type)),
                    at = code.local(program.uint32);
                code.writeConstant([at], program.number(5, "uint32"));
                for (const _ of [1, 2]) {
                    code.writeConstant([it, element(at, program.int32)], program.number(5));
                }
                code.copy(code.temporary(program.int32), [it, element(at, program.int32)]);
                code.copy(code.temporary(type), [it]);
            },
            6 + 1,
            48 + 32 + 48 + 32,
        ],
    };
}

function constantActionCases() {
    return {
        "a constant of a class": [
            (code, program) => {
                const type = point(program);
                code.writeConstant(
                    [code.local(type)],
                    program.aggregate(
                        type,
                        [1, 2].map(value => program.number(value)),
                    ),
                );
            },
            1 + 2 + 1,
            64,
        ],
        "a filled constant": [
            (code, program) => {
                const type = program.array(program.int32, 100);
                code.writeConstant(
                    [code.local(type)],
                    program.filled(type, { 0: program.number(1), 7: program.number(2), 99: program.number(3) }),
                );
            },
            1 + 3,
            48 + 3 * 32,
        ],
        "a constant that is lent": [
            (code, program) => {
                const type = point(program),
                    callee = program.code();
                callee.input(type, "read");
                code.call(callee.done("callee"), [
                    {
                        constant: program.aggregate(
                            type,
                            [1, 2].map(value => program.number(value)),
                        ),
                    },
                ]);
            },
            2,
            64 + 16,
        ],
    };
}

function flowActionCases() {
    return {
        "a round": [
            (code, program) => {
                const { int32, truth } = program,
                    rounds = code.local(int32);
                code.writeConstant([rounds], program.number(0));
                code.loop(mark => {
                    code.choose([code.compare(code.temporary(truth), "equal", [rounds], 3)], () => code.break(mark));
                    code.write([rounds], code.compute(code.temporary(int32), "Add", [rounds], 1));
                });
            },
            1 + 1 + 3 * 4 + 3 + 3,
            0,
        ],
        "a call": [
            (code, program) => {
                const inner = program.code(),
                    it = inner.input(program.int32),
                    out = inner.output(program.int32);
                inner.leave(out, inner.copy(inner.temporary(program.int32), [it]));
                code.call(inner.done("inner", out), [{ constant: program.number(1) }], code.temporary(program.int32));
            },
            1 + 3,
            64 + 16 * 3,
        ],
        "a closure": [
            (code, program) => {
                const type = program.callable([]),
                    body = program.code(),
                    slots = [1, 2].map(() => {
                        const it = code.local(program.int32);
                        code.writeConstant([it], program.number(1));
                        return it;
                    });
                for (const _ of slots) {
                    body.captured(program.int32);
                }
                code.close(
                    code.temporary(type),
                    body.doneClosure(),
                    slots.map(it => [code.copy(code.temporary(program.int32), [it]), [it]]),
                );
            },
            5,
            32 + 32,
        ],
        "an error": [
            (code, program) => {
                const type = program.failure();
                code.raise(code.builtIn("error", type, [{ constant: program.textValue("x") }], code.temporary(type)));
            },
            2,
            errorSlot + 32 + 8,
        ],
    };
}

function endAndFaultCases() {
    return {
        "a release with a hook": [
            (code, program) => {
                closed(code, closing(program));
            },
            3 + 3,
            48 + 80,
        ],
        "releases of parts": [
            (code, program) => {
                const type = closing(program),
                    pair = program.record("Pair", { first: type, second: type }),
                    it = code.temporary(pair);
                program.cleanup(pair, [
                    [1, type],
                    [0, type],
                ]);
                code.begin(it);
                for (const at of [0, 1]) {
                    code.write([it, field(at, type)], closed(code, type));
                }
                code.complete(it);
            },
            10 + 1 + 2 * 3,
            64 + 2 * (48 + 80),
        ],
        "releases of elements": [
            (code, program) => {
                const type = closing(program),
                    pair = program.array(type, 2);
                program.cleanup(pair, [["elements", type]]);
                code.items(
                    code.temporary(pair),
                    [1, 2].map(() => closed(code, type)),
                );
            },
            7 + 2 + 2 * 3,
            64 + 2 * (48 + 80),
        ],
        "releases of elements that were never written": [
            (code, program) => {
                const owner = closing(program),
                    type = program.union(owner, program.absence),
                    many = program.array(type, 9);
                program.cleanup(type, [["arm", owner]]);
                program.cleanup(many, [["elements", type]]);
                code.fill(code.temporary(many));
            },
            1 + 2 + 9,
            48,
        ],
        "a release of a capture": [
            (code, program) => {
                const type = closing(program),
                    call = program.callable([]),
                    body = program.code(),
                    own = code.local(type);
                program.cleanup(call);
                body.captured(type);
                code.write([own], closed(code, type));
                code.close(code.temporary(call), body.doneClosure(), [[code.move(code.temporary(type), [own]), [own]]]);
            },
            6 + 1 + 3,
            48 + 48 + 80,
        ],
        "a fault": [code => code.compute(code.temporary(code.program.int32), "Divide", 2, 0), 1, errorSlot + 32 + 8],
    };
}

function exactSteps(total, write) {
    for (const steps of [total - 1, total]) {
        const program = new Program(),
            code = program.code();
        write(code, program);
        const evaluation = program.evaluate(code.done("start"), { steps });
        assert.equal(evaluation.run(), steps < total ? "refused: steps" : "produced");
        assert.deepEqual(evaluation.used().slice(0, 2), [steps, 0]);
    }
}

test("each scalar operation costs one step before Leave", () => {
    const index = (program, n) => ({ constant: program.number(n, "uint32") });
    for (const write of [
        (code, p) => code.computeOne(code.temporary(p.int32), "Negate", 1),
        (code, p) => code.convert(code.temporary(p.uint32), "int32", "uint32", 1),
        (code, p) => code.compare(code.temporary(p.truth), "equal", 1, 2),
        (code, p) => code.negate(code.temporary(p.truth), { constant: p.truthValue(true) }),
        (code, p) => code.bound(index(p, 0), index(p, 1)),
    ]) {
        exactSteps(2, write);
    }
});

test("a loop that only copies and computes numbers spends no bytes beyond its frame", () => {
    const program = new Program(),
        code = program.code(),
        n = code.local(program.int32);
    code.writeConstant([n], program.number(0));
    code.loop(() => {
        const copy = code.copy(code.temporary(program.int32), [n]);
        code.write([n], code.compute(code.temporary(program.int32), "Subtract", 1, [copy]));
    });
    const bytes = 64 + 16 * code.types.length;
    const evaluation = program.evaluate(code.done("start"), { steps: 1000, bytes });
    assert.equal(evaluation.run(), "refused: steps");
    assert.deepEqual(evaluation.used(), [1000, 0, bytes]);
});

test("clear charges each removed element once even though disposal empties its cell first", () => {
    // ArrayBuild, Write, Borrow, Call, EndRemaining, two elements, Leave.
    exactSteps(8, (code, program) => {
        const type = program.list(program.int32),
            list = code.local(type);
        code.write(
            [list],
            code.items(
                code.temporary(type),
                [1, 2].map(n => ({ constant: program.number(n) })),
            ),
        );
        code.machine("clear", type, [code.loan([list], type)]);
        code.facts({});
    });
});

test("an owned capture with no cleanup still costs one step at release", () => {
    // Write, Copy, ClosureBuild, Leave, RunEnd, capture.
    exactSteps(6, (code, program) => {
        const type = program.callable([]),
            body = program.code(),
            item = code.local(program.int32);
        program.cleanup(type);
        body.captured(program.int32);
        code.writeConstant([item], program.number(1));
        code.close(code.temporary(type), body.doneClosure(), [
            [code.copy(code.temporary(program.int32), [item]), [item]],
        ]);
    });
});

test("only an active union cleanup arm costs a step", () => {
    // Widen, Leave, RunEnd. The owner adds three construction operations, its arm, hook and hook return.
    for (const active of [false, true]) {
        exactSteps(active ? 9 : 3, (code, program) => {
            const owner = closing(program),
                type = program.union(owner, program.int32);
            program.cleanup(type, [["arm", owner]]);
            code.widen(
                code.temporary(type),
                active ? owner : program.int32,
                active ? closed(code, owner) : { constant: program.number(2) },
            );
        });
    }
});

// An owner of a class without a hook has a plain release at the end. This is one step.
test("each action has its cost", () => {
    const cases = { ...valueActionCases(), ...constantActionCases(), ...flowActionCases(), ...endAndFaultCases() };
    for (const [name, [write, steps, bytes]] of Object.entries(cases)) {
        assert.deepEqual(cost(write).slice(0, 2), [steps, bytes], name);
    }
});

// Uses everything that costs something. Gives a function that evaluates it once more.
function whole(limits) {
    const program = new Program(),
        log = new Log(program, 128),
        { int32, truth, absence } = program,
        maybe = program.union(log.owner, absence),
        pair = program.array(maybe, 20);
    program.cleanup(maybe, [["arm", log.owner]]);
    program.cleanup(pair, [["elements", maybe]]);
    const call = program.callable([int32]),
        row = program.record("Row", { x: int32, y: int32 });
    const known = program.constant(
        "known",
        row,
        program.aggregate(
            row,
            [3, 4].map(value => program.number(value)),
        ),
    );
    const down = program.code(),
        list = down.input(log.type, "change"),
        n = down.input(int32);
    log.note(down, [list, target(log.type)], [n]);
    down.choose([down.compare(down.temporary(truth), "equal", [n], 0)], () =>
        down.compute(down.temporary(int32), "Divide", [n], [n]),
    );
    down.call(1, [
        down.lend(down.temporary(log.type, "change"), [list, target(log.type)]),
        down.compute(down.temporary(int32), "Subtract", [n], 1),
    ]);
    const recursion = down.done("down");
    const body = program.code(),
        by = body.input(int32),
        own = body.captured(log.owner),
        at = body.captured(log.type, "change");
    log.note(body, [at, target(log.type)], [own, field(0, int32)]);
    log.note(body, [at, target(log.type)], [by]);
    const closure = body.doneClosure(),
        code = program.code(),
        out = code.output(log.type),
        local = log.begin(code),
        place = [local];
    let held, array, last;
    const inside = code.scope(() => {
        const owner = log.own(code, place, 50);
        array = code.local(pair);
        held = code.local(call);
        code.write([array], code.fill(code.temporary(pair)));
        const position = code.local(program.uint32);
        code.writeConstant([position], program.number(11, "uint32"));
        code.write(
            [array, element(position, maybe)],
            code.widen(code.temporary(maybe), log.owner, log.make(code, place, 60)),
        );
        code.write(
            [held],
            code.close(code.temporary(call), closure, [
                [code.move(code.temporary(log.owner), [owner]), [owner]],
                [code.loan(place, log.type), place],
            ]),
        );
        const copy = code.copy(code.temporary(row), code.constantPlace(known, row));
        code.callValue(held, [code.copy(code.temporary(int32), [copy, field(1, int32)])], true);
        code.protect(
            () => code.call(recursion, [code.loan(place, log.type), { constant: program.number(5) }]),
            () => log.note(code, place, -1),
            () => log.note(code, place, -2),
        );
        last = code.last();
    });
    code.leave(out, code.move(code.temporary(log.type), [local]));
    code.facts({
        exits: [
            [],
            [
                [
                    last,
                    "completed",
                    [
                        { place: [held], type: call },
                        { place: [array], type: pair },
                    ],
                ],
            ],
        ].slice(0, inside + 1),
    });
    return program.evaluate(code.done("whole", out), limits);
}
const events = [50, 4, 5, 4, 3, 2, 1, 0, -1, -2, 50, 60];
const eventsOf = evaluation => {
    const [count, items] = evaluation.value();
    return (items.filled ? Array.from({ length: count }, (_, at) => items.filled[at] ?? 0) : items).slice(0, count);
};

test("the exact amount is enough, and one less is refused with the resource and the place", () => {
    const full = whole({});
    assert.equal(full.run(), "produced");
    const [steps, , bytes] = full.used();
    assert.deepEqual(eventsOf(full), events);
    // The recursion has six bodies inside the first one.
    const frames = 7,
        exact = whole({ steps, frames, bytes });
    assert.equal(exact.run(), "produced");
    assert.deepEqual(exact.used(), [steps, 0, bytes]);
    for (const [name, less] of [
        ["steps", { steps: steps - 1, frames, bytes }],
        ["frames", { steps, frames: frames - 1, bytes }],
        ["bytes", { steps, frames, bytes: bytes - 1 }],
    ]) {
        const evaluation = whole(less);
        assert.equal(evaluation.run(), "refused: " + name);
        assert.equal(evaluation.requested(), name === "bytes" ? 32 : 1);
        assert.equal(evaluation.trail().length, { steps: 1, frames: 6, bytes: 2 }[name], name);
        const [spent, active, allocated] = evaluation.used();
        assert.equal(active, 0);
        if (name === "steps") {
            assert.ok(spent <= less.steps && spent + evaluation.requested() > less.steps);
        }
        if (name === "bytes") {
            assert.ok(allocated <= less.bytes && allocated + evaluation.requested() > less.bytes);
        }
    }
});

// Each operation gets its constant as an input. A separate store would charge for the constant earlier.
test("each allocation in a constant, copy or unpack is charged once", () => {
    const cases = {
        "point in an array": [
            [48, 64],
            (code, program, type, value) => {
                code.items(code.temporary(program.array(type, 1)), [{ constant: value }]);
            },
        ],
        "point in a union": [
            [64],
            (code, program, type, value) => {
                code.widen(code.temporary(program.union(type, program.absence)), type, { constant: value });
            },
        ],
        "nested constant and its copy": [
            [48, 64, 48, 64],
            (code, program, type, value) => {
                const outer = program.array(type, 1),
                    place = [code.local(outer)];
                code.writeConstant(place, program.aggregate(outer, [value]));
                code.copy(code.temporary(outer), place);
            },
        ],
        "filled constant and its copy": [
            [48, 64, 48, 64],
            (code, program) => {
                const type = program.array(program.int32, 12),
                    place = [code.local(type)];
                code.writeConstant(place, program.filled(type, { 1: program.number(2), 9: program.number(3) }));
                code.copy(code.temporary(type), place);
            },
        ],
        "the elements before and after a named one": [
            [80, 64],
            (code, program) => {
                const type = program.array(program.int32, 3),
                    gaps = program.array(program.int32, 2);
                const items = code.items(
                    code.temporary(type),
                    [1, 2, 3].map(n => ({ constant: program.number(n) })),
                );
                code.unpackList(items, {
                    width: 3,
                    named: [[1, code.temporary(program.int32)]],
                    skipped: code.temporary(gaps),
                });
            },
        ],
    };
    for (const [name, [charges, write]] of Object.entries(cases)) {
        const make = limits => {
            const program = new Program(),
                code = program.code(),
                type = point(program);
            write(code, program, type, program.aggregate(type, [program.number(3), program.number(4)]));
            return [program.evaluate(code.done("start"), limits), 64 + 16 * code.types.length];
        };
        const [full, frame] = make({});
        assert.equal(full.run(), "produced", name);
        let paid = frame;
        for (const charge of charges) {
            const [cut] = make({ bytes: paid + charge - 1 });
            assert.equal(cut.run(), "refused: bytes", name);
            assert.equal(cut.requested(), charge, name);
            assert.deepEqual(cut.used().slice(1), [0, paid], name);
            paid += charge;
        }
        assert.deepEqual(full.used().slice(1), [0, paid], name);
    }
});

test("a shortage while loading an owned argument returns the reserved frame", () => {
    const make = limits => {
        const program = new Program(),
            type = point(program),
            inner = program.code(),
            code = program.code();
        inner.input(type);
        const value = program.aggregate(type, [program.number(1), program.number(2)]);
        code.call(inner.done("use"), [{ constant: value }]);
        return program.evaluate(code.done("start"), limits);
    };
    const frames = 64 + 64 + 16;
    for (const [resource, limit, spent, requested] of [
        ["steps", 1, 1, 2],
        ["bytes", frames, 3, 64],
    ]) {
        const cut = make({ [resource]: limit });
        assert.equal(cut.run(), "refused: " + resource);
        assert.deepEqual(cut.used(), [spent, 0, frames]);
        assert.equal(cut.requested(), requested);
        assert.equal(cut.trail().length, 1);
    }
    const full = make({ bytes: frames + 64 });
    assert.equal(full.run(), "produced");
    assert.deepEqual(full.used().slice(1), [0, frames + 64]);
});

test("making the constant of a result has a cost and a limit", () => {
    const make = limits => {
        const program = new Program(),
            type = program.record("Point", { x: program.int32, y: program.int32 }),
            outer = program.array(type, 2),
            code = program.code(),
            out = code.output(outer);
        code.leave(out, code.items(code.temporary(outer), [made(code, type), made(code, type)]));
        return program.evaluate(code.done("start", out), limits);
    };
    const full = make({});
    assert.equal(full.run(), "produced");
    const before = full.used();
    assert.deepEqual(full.value(), [
        [0, 1],
        [0, 1],
    ]);
    const after = full.used();
    assert.deepEqual([after[0] - before[0], after[2] - before[2]], [2 + 4, 64 + 128]);
    for (const [name, less] of [
        ["steps", { steps: before[0] }],
        ["bytes", { bytes: before[2] }],
    ]) {
        const evaluation = make(less);
        assert.equal(evaluation.run(), "produced");
        assert.equal(evaluation.value(), "refused", name);
        assert.deepEqual(evaluation.trail(), []);
    }
});

test("the constant of a filled array costs only the written elements", () => {
    const make = limits => {
        const program = new Program(),
            type = program.array(program.int32, 100),
            code = program.code(),
            out = code.output(type),
            it = code.fill(code.temporary(type));
        for (const at of [3, 70]) {
            code.writeConstant([it, ["constant", program.number(at, "uint32"), program.int32]], program.number(at));
        }
        code.leave(out, it);
        return program.evaluate(code.done("start", out), limits);
    };
    const full = make({});
    full.run();
    const before = full.used();
    assert.deepEqual(full.value(), { filled: { 3: 3, 70: 70 } });
    const after = full.used();
    assert.deepEqual([after[0] - before[0], after[2] - before[2]], [2, 48 + 2 * 32]);
});

test("a loop without operations ends at the limit", () => {
    const program = new Program(),
        code = program.code();
    code.loop(() => {});
    const evaluation = program.evaluate(code.done("start"), { steps: 100_000 });
    assert.equal(evaluation.run(), "refused: steps");
    assert.deepEqual(evaluation.trail(), [code.first]);
});

test("an evaluation that waits goes on where it was, with the same result, cost and trail", () => {
    const full = whole({}),
        waiting = whole({ lazy: true });
    full.run();
    assert.equal(waiting.run(), "produced");
    assert.deepEqual(waiting.used(), full.used());
    assert.deepEqual(eventsOf(waiting), events);
    // The constant, the recursion, and the hook of the owner, each once and when it is reached.
    assert.deepEqual(waiting.asked, ["constant 0", "instance 1", "instance 0"]);
    const ready = whole({ frames: 4 }),
        asking = whole({ frames: 4, lazy: true });
    assert.equal(ready.run(), "refused: frames");
    assert.equal(asking.run(), "refused: frames");
    assert.deepEqual(
        [asking.used(), asking.trail(), asking.requested()],
        [ready.used(), ready.trail(), ready.requested()],
    );
});

test("an error has the trail of the place where it was thrown first", () => {
    const program = new Program(),
        failure = program.failure(),
        inner = program.code();
    const error = inner.builtIn("error", failure, [{ constant: program.textValue("x") }], inner.temporary(failure));
    inner.raise(error);
    const thrower = inner.done("inner"),
        middle = program.code();
    middle.protect(
        () => middle.call(thrower, []),
        caught => middle.raise(caught),
        () => {},
    );
    const outer = middle.done("middle"),
        start = program.code();
    start.call(outer, []);
    const evaluation = program.evaluate(start.done("start"));
    assert.equal(evaluation.run(), "escaped: Throw");
    assert.deepEqual(evaluation.trail(), [inner.first + 1, middle.first, start.first]);
});

test("a hook that fails has the operation whose edge released the value in its trail", () => {
    const program = new Program(),
        log = new Log(program),
        { int32 } = program,
        broken = program.record("Broken", { number: int32, log: [log.type, "change"] });
    let divide;
    program.cleanup(
        broken,
        [],
        log.closes(broken, code => {
            code.compute(code.temporary(int32), "Divide", 1, 0);
            divide = code.first + code.last();
        }),
    );
    const code = program.code(),
        it = log.begin(code),
        owner = code.local(broken);
    let last;
    // The last operation of the scope has a block, so another one ran after it had started.
    code.scope(() => {
        code.write([owner], log.make(code, [it], 1, broken));
        code.choose({ constant: program.truthValue(true) }, () => log.note(code, [it], 2));
        last = code.last();
    });
    code.facts({ exits: [[], [[last, "completed", [{ place: [owner], type: broken }]]]] });
    const evaluation = program.evaluate(code.done("start"));
    assert.equal(evaluation.run(), "escaped: ZeroDivisor");
    assert.deepEqual(evaluation.trail(), [divide, code.first + last]);
});

test("the first fault ends the evaluation", () => {
    const program = new Program(),
        { int32 } = program,
        code = program.code();
    code.compute(code.temporary(int32), "Add", 1, 1);
    code.compute(code.temporary(int32), "ShiftLeft", 1, { constant: program.number(32, "uint32") });
    code.compute(code.temporary(int32), "Divide", 1, 0);
    const evaluation = program.evaluate(code.done("start"));
    assert.equal(evaluation.run(), "escaped: ShiftRange");
    assert.deepEqual(evaluation.trail(), [code.first + 1]);
});
