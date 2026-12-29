import assert from "node:assert/strict";
import { before, test } from "node:test";
import { arm, field, fixed, load, Program, target } from "./build.mjs";
import { Log } from "./log.mjs";

before(load);

// A scope that ends normally with these releases, and what else is known about the body.
function released(code, write, steps, facts = () => ({})) {
    const inside = code.scope(write),
        last = code.last() - 1;
    code.facts({
        ...facts(),
        exits: Array.from({ length: inside + 1 }, (_, mark) => (mark === inside ? [[last, "completed", steps()]] : [])),
    });
}
// A hook that fails after it has written its number.
function failing(program, log, type) {
    program.cleanup(
        type,
        [],
        log.closes(type, code => code.compute(code.temporary(program.int32), "Divide", 1, 0)),
    );
}

test("the hook of a value comes before its parts, and a value that has left is not released", () => {
    const program = new Program(),
        log = new Log(program),
        { int32 } = program;
    const pair = program.record("Pair", {
        number: int32,
        log: [log.type, "change"],
        first: log.owner,
        second: log.owner,
    });
    program.cleanup(
        pair,
        [
            [3, log.owner],
            [2, log.owner],
        ],
        log.closes(pair),
    );
    const make = (code, place, number) => {
        const made = code.begin(code.temporary(pair)),
            it = code.local(pair);
        code.writeConstant([made, field(0, int32)], program.number(number));
        code.write([made, field(1, log.type)], code.loan(place, log.type));
        code.write([made, field(2, log.owner)], log.make(code, place, number + 1));
        code.write([made, field(3, log.owner)], log.make(code, place, number + 2));
        code.complete(made);
        code.write([it], made);
        return it;
    };
    assert.deepEqual(
        log.events((code, place) => {
            let first, second, free;
            released(
                code,
                () => {
                    first = make(code, place, 10);
                    second = make(code, place, 20);
                    free = code.local(log.owner);
                    code.write([free], code.move(code.temporary(log.owner), [second, field(3, log.owner)]));
                    log.note(code, place, 1);
                },
                () => [
                    { place: [free], type: log.owner },
                    { place: [second, field(2, log.owner)], type: log.owner },
                    { place: [first], type: pair },
                ],
            );
            log.note(code, place, 2);
        }),
        [1, 22, 21, 10, 12, 11, 2],
    );
});

test("only the active arm of a union is released", () => {
    const program = new Program(),
        log = new Log(program),
        { absence, int32 } = program;
    const maybe = program.union(log.owner, absence, int32);
    program.cleanup(maybe, [["arm", log.owner]]);
    assert.deepEqual(
        log.events((code, place) => {
            const slots = [];
            released(
                code,
                () => {
                    for (const value of [
                        () => [log.owner, log.make(code, place, 5)],
                        () => [absence, { constant: program.absent() }],
                        () => [int32, { constant: program.number(1) }],
                    ]) {
                        const it = code.local(maybe);
                        code.write([it], code.widen(code.temporary(maybe), ...value()));
                        slots.push(it);
                    }
                    log.note(code, place, 1);
                },
                () => slots.map(it => ({ place: [it], type: maybe })),
            );
        }),
        [1, 5],
    );
});

test("the old payload is released when the new one is written", () => {
    const program = new Program(),
        log = new Log(program),
        { absence } = program,
        maybe = program.union(log.owner, absence);
    program.cleanup(maybe, [["arm", log.owner]]);
    assert.deepEqual(
        log.events((code, place) => {
            const it = code.local(maybe),
                previous = new Map();
            released(
                code,
                () => {
                    code.write([it], code.widen(code.temporary(maybe), log.owner, log.make(code, place, 5)));
                    code.write([it, arm(log.owner)], log.make(code, place, 6));
                    previous.set(code.last(), [{ place: [it, arm(log.owner)], type: log.owner }]);
                    log.note(code, place, 1);
                    code.write([it], code.widen(code.temporary(maybe), absence, { constant: program.absent() }));
                    previous.set(code.last(), [{ place: [it], type: maybe }]);
                    log.note(code, place, 2);
                },
                () => [{ place: [it], type: maybe }],
                () => ({ previous }),
            );
        }),
        [5, 1, 6, 2],
    );
});

test("the last element of an array is released first, and an element that was never written owns nothing", () => {
    const program = new Program(),
        log = new Log(program),
        maybe = program.union(log.owner, program.absence);
    const three = program.array(log.owner, 3),
        many = program.array(maybe, 1000);
    program.cleanup(maybe, [["arm", log.owner]]);
    program.cleanup(three, [["elements", log.owner]]);
    program.cleanup(many, [["elements", maybe]]);
    assert.deepEqual(
        log.events((code, place) => {
            const first = code.local(three),
                second = code.local(many);
            released(
                code,
                () => {
                    code.write(
                        [first],
                        code.items(
                            code.temporary(three),
                            [1, 2, 3].map(number => log.make(code, place, number)),
                        ),
                    );
                    code.write([second], code.fill(code.temporary(many)));
                    for (const [at, number] of [
                        [900, 19],
                        [7, 17],
                        [500, 18],
                    ]) {
                        code.write(
                            [second, fixed(program.number(at, "uint32"), maybe)],
                            code.widen(code.temporary(maybe), log.owner, log.make(code, place, number)),
                        );
                    }
                },
                () => [
                    { place: [second], type: many },
                    { place: [first], type: three },
                ],
            );
        }),
        [19, 18, 17, 3, 2, 1],
    );
});

test("an object without a hook inside an interface value is gone after the release", () => {
    const program = new Program(),
        log = new Log(program),
        seen = program.view(),
        plain = program.record("Plain", { x: program.int32 }),
        delivery = program.delivery(plain, seen, []);
    assert.deepEqual(
        log.events((code, place) => {
            const it = code.local(seen),
                last = log.own(code, place, 2);
            released(
                code,
                () => {
                    const made = code.begin(code.temporary(plain));
                    code.writeConstant([made, field(0, program.int32)], program.number(1));
                    code.complete(made);
                    code.write([it], code.show(code.temporary(seen), delivery, made, "value"));
                    log.note(code, place, 1);
                },
                () => [
                    { place: [it], type: seen },
                    { place: [last], type: log.owner },
                ],
            );
        }),
        [1, 2],
    );
});

test("a function value releases what it owns, the last capture first, and an interface value its object", () => {
    const program = new Program(),
        log = new Log(program),
        call = program.callable([]),
        seen = program.view(),
        delivery = program.delivery(log.owner, seen, []);
    const body = program.code();
    for (const [type, content] of [
        [log.owner, "value"],
        [log.owner, "read"],
        [program.int32, "value"],
        [log.owner, "value"],
    ]) {
        body.captured(type, content);
    }
    const closure = body.doneClosure();
    assert.deepEqual(
        log.events((code, place) => {
            const held = code.local(call),
                shown = code.local(seen),
                kept = code.local(log.owner),
                loan = code.local(seen, "change");
            released(
                code,
                () => {
                    const temporary = number => {
                        const it = code.local(log.owner);
                        code.write([it], log.make(code, place, number));
                        return it;
                    };
                    const owners = [temporary(1), temporary(2)],
                        number = code.local(program.int32);
                    code.write([kept], log.make(code, place, 3));
                    code.writeConstant([number], program.number(1));
                    code.write(
                        [held],
                        code.close(code.temporary(call), closure, [
                            [code.move(code.temporary(log.owner), [owners[0]]), [owners[0]]],
                            [code.lend(code.temporary(log.owner, "read"), [kept], "read"), [kept]],
                            [code.copy(code.temporary(program.int32), [number]), [number]],
                            [code.move(code.temporary(log.owner), [owners[1]]), [owners[1]]],
                        ]),
                    );
                    code.write(
                        [loan],
                        code.show(code.temporary(seen, "change"), delivery, code.loan([kept], log.owner)),
                    );
                    code.write([shown], code.show(code.temporary(seen), delivery, log.make(code, place, 4), "value"));
                },
                () => [
                    { place: [loan], type: seen },
                    { place: [shown], type: seen },
                    { place: [held], type: call },
                    { place: [kept], type: log.owner },
                ],
            );
        }),
        [4, 2, 1, 3],
    );
});

test("a release by flag and in one of two orders", () => {
    for (const yes of [true, false]) {
        const program = new Program(),
            log = new Log(program),
            { absence } = program,
            maybe = program.union(log.owner, absence);
        program.cleanup(maybe, [["arm", log.owner]]);
        assert.deepEqual(
            log.events((code, place) => {
                const it = code.local(maybe),
                    [first, second, third] = [1, 2, 3].map(() => code.local(log.owner));
                let choose;
                released(
                    code,
                    () => {
                        code.write([third], log.make(code, place, 3));
                        code.choose(
                            { constant: program.truthValue(yes) },
                            () => {
                                code.write(
                                    [it],
                                    code.widen(code.temporary(maybe), log.owner, log.make(code, place, 9)),
                                );
                                code.write([first], log.make(code, place, 1));
                                code.write([second], log.make(code, place, 2));
                            },
                            () => {
                                code.write(
                                    [it],
                                    code.widen(code.temporary(maybe), absence, { constant: program.absent() }),
                                );
                                code.write([second], log.make(code, place, 2));
                                code.write([first], log.make(code, place, 1));
                                code.move(code.temporary(log.owner), [third]);
                            },
                        );
                        choose = code.last();
                    },
                    () => [
                        {
                            flag: 0,
                            first: [
                                { place: [second], type: log.owner },
                                { place: [first], type: log.owner },
                            ],
                            second: [
                                { place: [first], type: log.owner },
                                { place: [second], type: log.owner },
                            ],
                        },
                        { place: [third], type: log.owner, flag: 0 },
                        { place: [it, arm(log.owner)], type: log.owner, flag: 1 },
                    ],
                    () => ({ flags: [0, 1].map(() => ({ set: [[choose, "yes"]], clear: [[choose, "no"]] })) }),
                );
            }),
            yes ? [2, 1, 3, 9] : [1, 2],
            String(yes),
        );
    }
});

test("each edge changes its flags before its releases, and an error in a release when it takes over", () => {
    for (const kind of ["completed", "failed", "called", "left", "thrown", "released", "replaced", "kept"]) {
        // The new value of `kept` is not released, so nothing else goes over its edge.
        const way = { called: "failed", thrown: "left", replaced: "released", kept: "released" }[kind] ?? kind;
        const program = new Program(),
            log = new Log(program),
            { int32 } = program,
            broken = program.record("Broken", { number: int32, log: [log.type, "change"] });
        failing(program, log, broken);
        const failure = program.code();
        failure.compute(failure.temporary(int32), "Divide", 1, 0);
        const thrower = failure.done("thrower");
        const inner = program.code(),
            previous = new Map(),
            list = inner.input(log.type, "change"),
            place = [list, target(log.type)];
        const one = inner.local(log.owner),
            other = inner.local(broken),
            exits = [[]];
        let edge;
        const outer = inner.scope(() => {
            inner.write([one], log.make(inner, place, 1));
            exits[
                inner.scope(() => {
                    if (way === "released") {
                        inner.write([other], log.make(inner, place, 2, broken));
                    }
                    if (kind === "replaced" || kind === "kept") {
                        inner.write([other], log.make(inner, place, 3, broken));
                        previous.set(inner.last(), [{ place: [other], type: broken }]);
                    } else if (kind === "called") {
                        inner.call(thrower, []);
                    } else if (kind === "failed") {
                        inner.compute(inner.temporary(int32), "Divide", 1, 0);
                    } else if (kind === "left") {
                        inner.end();
                    } else if (kind === "thrown") {
                        inner.raise(
                            inner.builtIn(
                                "error",
                                program.failure(),
                                [{ constant: program.textValue("x") }],
                                inner.temporary(program.failure()),
                            ),
                        );
                    } else {
                        log.note(inner, place, 7);
                    }
                    edge = [inner.last(), kind === "released" ? "completed" : way];
                })
            ] = way === "released" && kind !== "kept" ? [[...edge, [{ place: [other], type: broken }]]] : [];
        });
        const flagged = [{ place: [one], type: log.owner, flag: 0 }];
        exits[outer] = [
            [edge[0], way, flagged],
            [inner.last() - 1, "completed", flagged],
        ];
        for (let mark = 0; mark < exits.length; mark += 1) {
            exits[mark] ??= [];
        }
        inner.facts({ exits, previous, flags: [{ set: [[edge[0], way]], clear: [] }] });
        const code = inner.done("inner");
        const expected = {
            completed: [7, 1],
            failed: [1, -1],
            called: [1, -1],
            left: [1],
            thrown: [1, -1],
            released: [7, 2, 1, -1],
            replaced: [2, 3, 1, -1],
            kept: [2, 1, -1],
        }[kind];
        const events = log.events((code2, at) =>
            code2.protect(
                () => code2.call(code, [code2.loan(at, log.type)]),
                () => log.note(code2, at, -1),
            ),
        );
        assert.deepEqual(events, expected, kind);
    }
});

test("the flags of a scope are clear whenever control enters it, and only those", () => {
    const program = new Program(),
        log = new Log(program),
        { int32, truth } = program;
    assert.deepEqual(
        log.events((code, place) => {
            const round = code.local(int32),
                outside = code.local(log.owner),
                exits = [[]],
                flags = [];
            code.writeConstant([round], program.number(0));
            const around = code.scope(() => {
                const loop = code.loop(mark => {
                    code.choose([code.compare(code.temporary(truth), "equal", [round], 3)], () => code.break(mark));
                    let it, choose;
                    const inside = code.scope(() => {
                        it = code.local(log.owner);
                        code.choose([code.compare(code.temporary(truth), "equal", [round], 1)], () => {
                            code.write([it], log.make(code, place, 5));
                            code.write([outside], log.make(code, place, 6));
                        });
                        choose = code.last();
                        log.note(code, place, [round]);
                    });
                    exits[inside] = [[code.last() - 1, "completed", [{ place: [it], type: log.owner, flag: 0 }]]];
                    flags.push(
                        { scope: inside, set: [[choose, "yes"]], clear: [] },
                        { scope: 1, set: [[choose, "yes"]], clear: [] },
                    );
                    code.write([round], code.compute(code.temporary(int32), "Add", [round], 1));
                });
                log.note(code, place, 9);
            });
            assert.equal(around, 1);
            exits[around] = [[code.last() - 1, "completed", [{ place: [outside], type: log.owner, flag: 1 }]]];
            code.facts({ exits, flags });
        }),
        [0, 1, 5, 2, 9, 6],
    );
});

test("a flag that starts as set is set again in each round, and in each call", () => {
    const program = new Program(),
        log = new Log(program),
        { int32, truth } = program;
    const callee = program.code(),
        list = callee.input(log.type, "change"),
        place = [list, target(log.type)],
        round = callee.local(int32),
        exits = [],
        flags = [];
    const root = callee.local(log.owner);
    callee.write([root], log.make(callee, place, 7));
    callee.writeConstant([round], program.number(0));
    callee.loop(mark => {
        callee.choose([callee.compare(callee.temporary(truth), "equal", [round], 3)], () => callee.break(mark));
        let it, choose;
        const inside = callee.scope(() => {
            it = callee.local(log.owner);
            callee.write([it], log.make(callee, place, 5));
            callee.choose([callee.compare(callee.temporary(truth), "equal", [round], 1)], () =>
                callee.move(callee.temporary(log.owner), [it]),
            );
            choose = callee.last();
            log.note(callee, place, [round]);
        });
        exits[inside] = [[callee.last() - 1, "completed", [{ place: [it], type: log.owner, flag: 0 }]]];
        flags.push({ scope: inside, start: true, set: [], clear: [[choose, "yes"]] });
        callee.write([round], callee.compute(callee.temporary(int32), "Add", [round], 1));
    });
    const end = callee.end();
    flags.push({ start: true, set: [], clear: [] });
    exits[0] = [[end, "left", [{ place: [root], type: log.owner, flag: 1 }]]];
    callee.facts({ exits, flags });
    const body = callee.done("body");
    assert.deepEqual(
        log.events((code, at) => {
            for (const _ of [1, 2]) {
                code.call(body, [code.loan(at, log.type)]);
            }
        }),
        [0, 5, 1, 2, 5, 7, 0, 5, 1, 2, 5, 7],
    );
});

test("the flags of a body are clear each time it is called", () => {
    const program = new Program(),
        log = new Log(program),
        { int32, truth } = program;
    const callee = program.code(),
        list = callee.input(log.type, "change"),
        which = callee.input(int32),
        place = [list, target(log.type)],
        it = callee.local(log.owner);
    callee.choose([callee.compare(callee.temporary(truth), "equal", [which], 1)], () =>
        callee.write([it], log.make(callee, place, 5)),
    );
    const choose = callee.last(),
        end = (log.note(callee, place, [which]), callee.end());
    callee.facts({
        exits: [[[end, "left", [{ place: [it], type: log.owner, flag: 0 }]]]],
        flags: [{ set: [[choose, "yes"]], clear: [] }],
    });
    const body = callee.done("body");
    assert.deepEqual(
        log.events((code, at) => {
            for (const value of [0, 1, 2]) {
                code.call(body, [code.loan(at, log.type), { constant: program.number(value) }]);
            }
        }),
        [0, 1, 5, 2],
    );
});

test("the first function, the first closure, the request and another function have their own flags", () => {
    const program = new Program(),
        { truth, int32 } = program,
        kinds = { first: [0, 2], closure: [1, 2], start: [0, 1] };
    // Three owners and three flags. The function sets two of them.
    const write = (log, code, place, kind) => {
        const owners = [0, 1, 2].map(at => log.own(code, place, at + 1));
        code.choose({ constant: program.truthValue(true) }, () => {});
        const choose = code.last();
        return () => {
            const end = code.end(),
                steps = owners.map((it, at) => ({ place: [it], type: log.owner, flag: at }));
            code.facts({
                exits: [[[end, "left", steps]]],
                flags: owners.map((_, at) => ({ set: kinds[kind].includes(at) ? [[choose, "yes"]] : [], clear: [] })),
            });
        };
    };
    const called = (log, code, kind, slot) => {
        write(log, code, [code[slot](log.type, "change"), target(log.type)], kind)();
        return code;
    };
    const log = new Log(program, 64, log => called(log, program.code(), "first", "input").done("first"));
    const closure = called(log, program.code(), "closure", "captured").doneClosure(),
        call = program.callable([]);
    const inner = program.code(),
        place = [inner.input(log.type, "change"), target(log.type)],
        finish = write(log, inner, place, "start");
    inner.call(log.first, [inner.loan(place, log.type)]);
    log.note(inner, place, 8);
    inner.callValue(inner.close(inner.temporary(call), closure, [[inner.loan(place, log.type), place]]), [], true);
    log.note(inner, place, 9);
    finish();
    const body = inner.done("start");
    assert.deepEqual([log.first, closure], [0, 0]);
    // These flags come from `verify`: of 4 and 5 only the second one is moved away and released earlier.
    assert.deepEqual(
        log.events((code, at) =>
            code.scope(() => {
                const number = code.local(int32),
                    owners = [4, 5].map(value => log.own(code, at, value));
                code.writeConstant([number], program.number(5));
                owners.forEach((it, index) =>
                    code.choose([code.compare(code.temporary(truth), "equal", [number], index + 4)], () =>
                        code.scope(() => code.move(code.temporary(log.owner), [it])),
                    ),
                );
                code.call(body, [code.loan(at, log.type)]);
            }),
        ),
        [5, 1, 3, 8, 2, 3, 9, 1, 2, 4],
    );
});

test("a change with `unless` sees the other flag as it was before the operation", () => {
    for (const before of [true, false]) {
        for (const first of [true, false]) {
            for (const change of ["set", "clear"]) {
                for (const goal of ["set", "clear"]) {
                    const program = new Program(),
                        log = new Log(program),
                        named = first ? 0 : 1,
                        other = 1 - named,
                        flags = [];
                    const events = log.events((code, place) => {
                        const owners = [];
                        released(
                            code,
                            () => {
                                for (const number of [1, 2]) {
                                    owners.push(log.own(code, place, number));
                                }
                                code.choose({ constant: program.truthValue(true) }, () => {});
                                const start = code.last();
                                log.note(code, place, 7);
                                const edge = [code.last(), "completed"];
                                flags[named] = {
                                    set: before ? [[start, "yes"]] : [],
                                    clear: [],
                                    [change]: [...(before && change === "set" ? [[start, "yes"]] : []), edge],
                                };
                                flags[other] = {
                                    set: goal === "clear" ? [[start, "yes"]] : [],
                                    clear: [],
                                    [goal]: [[...edge, named]],
                                };
                                log.note(code, place, 8);
                            },
                            () => [0, 1].map(at => ({ place: [owners[at]], type: log.owner, flag: at })),
                            () => ({ flags }),
                        );
                    });
                    const state = { [named]: change === "set", [other]: before ? goal === "clear" : goal === "set" };
                    assert.deepEqual(
                        events,
                        [7, 8, ...[0, 1].filter(at => state[at]).map(at => at + 1)],
                        [before, first, change, goal].join(" "),
                    );
                }
            }
        }
    }
});

test("the end of the root block is a fault of the compiler", () => {
    const program = new Program(),
        code = program.code(),
        out = code.output(program.int32);
    code.writeConstant([out], program.number(1));
    code.facts({});
    assert.throws(() => program.value(code.done("start", out)), /end of the root block/);
});

test("an error in a hook does not stop the parts, and the last error leaves", () => {
    const program = new Program(),
        log = new Log(program),
        { int32 } = program;
    const broken = program.record("Broken", { number: int32, log: [log.type, "change"] });
    program.cleanup(
        broken,
        [],
        log.closes(broken, code =>
            code.compute(code.temporary(int32), "ShiftLeft", 1, { constant: program.number(40, "uint32") }),
        ),
    );
    const outer = program.record("Outer", {
        number: int32,
        log: [log.type, "change"],
        first: broken,
        second: log.owner,
    });
    program.cleanup(
        outer,
        [
            [2, broken],
            [3, log.owner],
        ],
        log.closes(outer, code => code.compute(code.temporary(int32), "Divide", 1, 0)),
    );
    const write = (code, place) => {
        const it = code.local(outer),
            last = code.local(log.owner);
        released(
            code,
            () => {
                code.write([last], log.make(code, place, 4));
                const made = code.begin(code.temporary(outer));
                code.writeConstant([made, field(0, int32)], program.number(1));
                code.write([made, field(1, log.type)], code.loan(place, log.type));
                code.write([made, field(2, broken)], log.make(code, place, 2, broken));
                code.write([made, field(3, log.owner)], log.make(code, place, 3));
                code.complete(made);
                code.write([it], made);
            },
            () => [
                { place: [it], type: outer },
                { place: [last], type: log.owner },
            ],
        );
    };
    const inner = program.code(),
        list = inner.input(log.type, "change");
    write(inner, [list, target(log.type)]);
    const body = inner.done("inner");
    assert.equal(
        program
            .evaluate(
                (() => {
                    const code = program.code(),
                        it = log.begin(code);
                    code.call(body, [code.loan([it], log.type)]);
                    return code.done("start");
                })(),
            )
            .run(),
        "escaped: ShiftRange",
    );
});

test("a plain release does nothing", () => {
    const program = new Program(),
        log = new Log(program);
    assert.deepEqual(
        log.events((code, place) => {
            const it = code.local(log.owner);
            released(
                code,
                () => code.write([it], log.make(code, place, 1)),
                () => [{ place: [it], type: log.owner, plain: true }],
            );
        }),
        [],
    );
});

test("an error can be copied during evaluation but cannot become a constant", () => {
    const program = new Program(),
        code = program.code(),
        type = program.failure(),
        out = code.output(type);
    const error = code.builtIn("error", type, [{ constant: program.textValue("seven") }], code.temporary(type));
    code.leave(out, code.copy(code.temporary(type), [error]));
    const evaluation = program.evaluate(code.done("start", out));
    assert.equal(evaluation.run(), "produced");
    assert.equal(evaluation.store(), "prohibited");
});

test("copying an owned interface stops at the copy before a result is produced", () => {
    const program = new Program(),
        code = program.code(),
        seen = program.view(),
        out = code.output(seen);
    const point = program.record("Point", { x: program.int32 }),
        made = code.begin(code.temporary(point));
    code.writeConstant([made, field(0, program.int32)], program.number(1));
    code.complete(made);
    const shown = code.show(code.temporary(seen), program.delivery(point, seen, []), made, "value");
    code.leave(out, code.copy(code.temporary(seen), [shown]));
    const evaluation = program.evaluate(code.done("start", out));
    assert.equal(evaluation.run(), "prohibited");
    assert.deepEqual(evaluation.trail(), []);
});

test("facts that do not fit the body are found when it runs", () => {
    const wrong = {
        "released twice": (code, it, type, note) =>
            released(code, note, () => [1, 2].map(() => ({ place: [it], type }))),
        "moved twice": (code, it, type) => {
            for (const _ of [1, 2]) {
                code.move(code.temporary(type), [it]);
            }
        },
        "taken twice": (code, it, type) => {
            const once = code.move(code.temporary(type), [it]);
            for (const _ of [1, 2]) {
                code.write([code.local(type)], once);
            }
            code.facts({});
        },
        "lent after a move": (code, it, type) => {
            code.move(code.temporary(type), [it]);
            code.loan([it], type);
        },
        "released after a move": (code, it, type) =>
            released(
                code,
                () => code.move(code.temporary(type), [it]),
                () => [{ place: [it], type }],
            ),
    };
    for (const [name, write] of Object.entries(wrong)) {
        const program = new Program(),
            log = new Log(program);
        assert.throws(
            () =>
                log.events((code, place) =>
                    write(code, log.own(code, place, 1), log.owner, () => log.note(code, place, 1)),
                ),
            /empty|twice|taken before/,
            name,
        );
    }
    const others = {
        "copied before it is complete": [
            /empty/,
            (code, program) => {
                const point = program.record("Point", { x: program.int32 });
                code.copy(code.temporary(point), [code.begin(code.temporary(point))]);
            },
        ],
        "a loan that a function takes as a value": [
            /own/,
            (code, program) => {
                const point = program.record("Point", { x: program.int32 }),
                    seen = program.view(),
                    callee = program.code(),
                    it = code.local(point),
                    made = code.begin(code.temporary(point));
                callee.input(point);
                code.writeConstant([made, field(0, program.int32)], program.number(1));
                code.complete(made);
                code.write([it], made);
                code.callMember(0, [
                    code.show(
                        code.temporary(seen, "change"),
                        program.delivery(point, seen, [callee.done("eat")]),
                        code.loan([it], point),
                    ),
                ]);
            },
        ],
        "texts in an order": [
            /order/,
            (code, program) =>
                code.compare(
                    code.temporary(program.truth),
                    "less",
                    { constant: program.textValue("a") },
                    { constant: program.textValue("b") },
                    "text",
                ),
        ],
        "a loop that is not around": [/loop/, code => code.break(7)],
        "a result that is never written": [
            /result/,
            (code, program) => {
                const callee = program.code(),
                    out = callee.output(program.int32);
                callee.end();
                callee.facts({});
                code.call(callee.done("callee", out), [], code.temporary(program.int32));
            },
        ],
    };
    for (const [name, [message, write]] of Object.entries(others)) {
        const program = new Program(),
            code = program.code();
        write(code, program);
        code.facts({});
        assert.throws(() => program.value(code.done("start")), message, name);
    }
    const program = new Program(),
        { int32, absence } = program,
        maybe = program.union(int32, absence),
        code = program.code(),
        it = code.local(maybe);
    code.write([it], code.widen(code.temporary(maybe), absence, { constant: program.absent() }));
    code.copy(code.temporary(int32), [it, arm(int32)]);
    assert.throws(() => program.value(code.done("start")), /arm/);
});
