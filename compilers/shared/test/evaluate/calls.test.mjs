import assert from "node:assert/strict";
import { before, test } from "node:test";
import { arm, field, load, Program, target } from "./build.mjs";
import { Log } from "./log.mjs";

before(load);

test("inputs are taken from left to right, and a loan of the caller is written", () => {
    const program = new Program(),
        log = new Log(program),
        { int32 } = program;
    const callee = program.code(),
        list = callee.input(log.type, "change"),
        first = callee.input(int32),
        second = callee.input(int32),
        out = callee.output(int32);
    log.note(callee, [list, target(log.type)], [first]);
    log.note(callee, [list, target(log.type)], [second]);
    callee.leave(out, callee.compute(callee.temporary(int32), "Subtract", [first], [second]));
    const minus = callee.done("minus", out);
    assert.deepEqual(
        log.events((code, place) => {
            const known = code.call(
                minus,
                [code.loan(place, log.type), { constant: program.number(9) }, { constant: program.number(4) }],
                code.temporary(int32),
            );
            log.note(code, place, [known]);
            code.call(
                minus,
                [code.loan(place, log.type), known, { constant: program.number(1) }],
                code.temporary(int32),
            );
        }),
        [9, 4, 5, 5, 1],
    );
});

test("recursion uses no stack of the host", () => {
    const program = new Program(),
        { int32, truth } = program,
        code = program.code(),
        n = code.input(int32),
        out = code.output(int32);
    code.choose([code.compare(code.temporary(truth), "equal", [n], 0)], () => {
        code.writeConstant([out], program.number(0));
        code.end();
    });
    const rest = code.call(0, [code.compute(code.temporary(int32), "Subtract", [n], 1)], code.temporary(int32));
    code.leave(out, code.compute(code.temporary(int32), "Add", [n], [rest]));
    const sum = code.done("sum", out),
        start = program.code(),
        result = start.output(int32);
    start.leave(result, start.call(sum, [{ constant: program.number(20_000) }], start.temporary(int32)));
    assert.equal(program.value(start.done("start", result)), 200_010_000);
});

test("closures share what they lend and own what they moved", () => {
    const program = new Program(),
        log = new Log(program),
        { int32 } = program,
        call = program.callable([int32]);
    const body = program.code(),
        by = body.input(int32),
        list = body.captured(log.type, "change"),
        count = body.captured(int32),
        owner = body.captured(log.owner);
    body.write([count], body.compute(body.temporary(int32), "Add", [count], [by]));
    log.note(body, [list, target(log.type)], [count]);
    log.note(body, [list, target(log.type)], [owner, field(0, int32)]);
    const closure = body.doneClosure();
    program.cleanup(call);
    assert.deepEqual(
        log.events((code, place) => {
            const it = code.local(call),
                start = code.local(int32),
                own = log.own(code, place, 77);
            const inside = code.scope(() => {
                code.writeConstant([start], program.number(10));
                const values = [
                    [code.loan(place, log.type), place],
                    [code.copy(code.temporary(int32), [start]), [start]],
                    [code.move(code.temporary(log.owner), [own]), [own]],
                ];
                code.write([it], code.close(code.temporary(call), closure, values));
                code.callValue(it, [{ constant: program.number(1) }], true);
                code.callValue(
                    code.lend(code.temporary(call, "change"), [it], "change"),
                    [{ constant: program.number(2) }],
                    true,
                );
                log.note(code, place, [start]);
            });
            code.facts({
                exits: Array.from({ length: inside + 1 }, (_, mark) =>
                    mark === inside ? [[code.last() - 1, "completed", [{ place: [it], type: call }]]] : [],
                ),
            });
        }),
        [11, 77, 13, 77, 10, 77],
    );
});

test("a function without captures and a constant that names a function are values", () => {
    const program = new Program(),
        { int32 } = program,
        unary = program.callable([int32], int32);
    const twice = program.code(),
        it = twice.input(int32),
        out = twice.output(int32);
    twice.leave(out, twice.compute(twice.temporary(int32), "Multiply", [it], 2));
    const instance = twice.done("twice", out);
    const arrow = program.code(),
        given = arrow.input(int32),
        next = arrow.output(int32);
    arrow.leave(next, arrow.compute(arrow.temporary(int32), "Add", [given], 1));
    const closure = arrow.doneClosure(next),
        code = program.code(),
        sum = code.output(int32),
        held = code.local(unary);
    code.writeConstant([held], program.functionValue(unary, instance));
    const first = code.callConstant(
        program.functionValue(unary, instance),
        [{ constant: program.number(3) }],
        code.temporary(int32),
    );
    const second = code.callValue(held, [first], false, code.temporary(int32));
    code.leave(
        sum,
        code.callValue(code.close(code.temporary(unary), closure, []), [second], false, code.temporary(int32)),
    );
    assert.equal(program.value(code.done("start", sum)), 13);
});

test("a call through an interface reaches the function of the class, with a loan or with the value", () => {
    const program = new Program(),
        log = new Log(program),
        { int32 } = program,
        seen = program.view(),
        other = program.record("Other", { log: [log.type, "change"] });
    const says = (type, path, value) => {
        const code = program.code(),
            self = code.input(type, "change"),
            out = code.output(int32);
        log.note(code, [self, target(type), field(path, log.type), target(log.type)], value(self));
        code.writeConstant([out], program.number(value(self).length ?? 1));
        code.end();
        return code.done("says", out);
    };
    const first = program.delivery(log.owner, seen, [
            says(log.owner, 1, self => [self, target(log.owner), field(0, int32)]),
        ]),
        second = program.delivery(other, seen, [says(other, 0, () => 5)]);
    program.cleanup(seen);
    assert.deepEqual(
        log.events((code, place) => {
            const own = log.own(code, place, 40),
                plain = code.local(other),
                made = code.begin(code.temporary(other)),
                shown = code.local(seen);
            code.write([made, field(0, log.type)], code.loan(place, log.type));
            code.complete(made);
            code.write([plain], made);
            const inside = code.scope(() => {
                log.note(code, place, [
                    code.callMember(
                        0,
                        [code.show(code.temporary(seen, "change"), first, code.loan([own], log.owner))],
                        code.temporary(int32),
                    ),
                ]);
                log.note(code, place, [
                    code.callMember(
                        0,
                        [code.show(code.temporary(seen, "change"), second, code.loan([plain], other))],
                        code.temporary(int32),
                    ),
                ]);
                const loan = code.show(code.temporary(seen, "change"), first, code.loan([own], log.owner));
                code.callMember(
                    0,
                    [code.lend(code.temporary(seen, "change"), [loan, target(seen)])],
                    code.temporary(int32),
                );
                code.write(
                    [shown],
                    code.show(code.temporary(seen), first, code.move(code.temporary(log.owner), [own]), "value"),
                );
                code.callMember(0, [code.loan([shown], seen)], code.temporary(int32));
            });
            code.facts({
                exits: Array.from({ length: inside + 1 }, (_, mark) =>
                    mark === inside ? [[code.last() - 1, "completed", [{ place: [shown], type: seen }]]] : [],
                ),
            });
        }),
        [40, 3, 5, 1, 40, 40, 40],
    );
});

// The name of a loan gets another one in each round of a loop. Here it is written twice, which `verify` does not accept.
test("a loan of an interface value stays with its object when the variable gets another one", () => {
    const program = new Program(),
        { int32 } = program,
        seen = program.view(),
        point = program.record("Point", { x: int32 }),
        code = program.code(),
        self = code.input(point, "read"),
        first = code.output(int32);
    code.leave(first, code.copy(code.temporary(int32), [self, target(point), field(0, int32)]));
    const delivery = program.delivery(point, seen, [code.done("x", first)]),
        start = program.code(),
        out = start.output(int32),
        it = start.local(seen, "read");
    const show = value => {
        const made = start.begin(start.temporary(point)),
            own = start.local(point);
        start.writeConstant([made, field(0, int32)], program.number(value));
        start.complete(made);
        start.write([own], made);
        start.write(
            [it],
            start.show(
                start.temporary(seen, "read"),
                delivery,
                start.lend(start.temporary(point, "read"), [own], "read"),
                "read",
            ),
        );
    };
    show(1);
    const loan = start.lend(start.temporary(seen, "read"), [it, target(seen)], "read");
    show(2);
    start.leave(out, start.callMember(0, [loan], start.temporary(int32)));
    start.facts({});
    assert.equal(program.value(start.done("start", out)), 1);
});

test("a function behind an interface can take the value", () => {
    const program = new Program(),
        { int32 } = program,
        seen = program.view(),
        point = program.record("Point", { x: int32 });
    const code = program.code(),
        self = code.input(point),
        out = code.output(int32);
    code.leave(out, code.copy(code.temporary(int32), [self, field(0, int32)]));
    const delivery = program.delivery(point, seen, [code.done("take", out)]),
        start = program.code(),
        result = start.output(int32);
    const made = start.begin(start.temporary(point));
    start.writeConstant([made, field(0, int32)], program.number(6));
    start.complete(made);
    start.leave(
        result,
        start.callMember(0, [start.show(start.temporary(seen), delivery, made, "value")], start.temporary(int32)),
    );
    assert.equal(program.value(start.done("start", result)), 6);
});

test("identity is that of the object, through loans and interfaces", () => {
    for (const same of [true, false]) {
        const program = new Program(),
            { int32, truth } = program,
            node = program.reference("Node", { x: int32 }),
            seen = program.view(),
            delivery = program.delivery(node, seen, []);
        const code = program.code(),
            out = code.output(program.array(truth, 2));
        const nodes = [1, 2].map(value => {
            const it = code.local(node),
                made = code.begin(code.temporary(node));
            code.writeConstant([made, field(0, int32)], program.number(value));
            code.complete(made);
            code.write([it], made);
            return it;
        });
        const [left, right] = [0, same ? 0 : 1].map(at => code.lend(code.temporary(node, "read"), [nodes[at]], "read"));
        const first = code.compare(
            code.temporary(truth),
            "equal",
            [left, target(node)],
            [right, target(node)],
            "identity",
        );
        const views = [left, right].map(loan => code.show(code.temporary(seen, "read"), delivery, loan, "read"));
        const second = code.compare(
            code.temporary(truth),
            "not equal",
            [views[0], target(seen)],
            [views[1], target(seen)],
            "identity",
        );
        code.leave(out, code.items(code.temporary(program.array(truth, 2)), [first, second]));
        assert.deepEqual(program.value(code.done("start", out)), [same, !same]);
    }
});

test("what may not run is refused when it is reached, with the calls that led to it", () => {
    const forms = {
        external: (code, program) => code.callExternal(7, []),
        "external value": (code, program) => code.callConstant(program.externalValue(program.callable([]), 7), []),
        await: (code, program) => code.await(code.temporary(program.task(program.int32))),
        yield: (code, program) => code.yield(code.temporary(program.int32)),
        start: code => code.start(),
        task: (code, program, task) => code.call(task, [], code.temporary(program.task(program.int32))),
    };
    for (const [name, write] of Object.entries(forms)) {
        for (const reached of [true, false]) {
            const program = new Program(),
                waiting = program.code().suspends("task").done("task"),
                code = program.code();
            let last;
            code.choose({ constant: program.truthValue(reached) }, () => {
                write(code, program, waiting);
                last = code.last();
            });
            const inner = code.done("inner"),
                start = program.code();
            start.call(inner, []);
            const evaluation = program.evaluate(start.done("start"));
            assert.equal(evaluation.run(), reached ? "prohibited" : "produced", name);
            assert.deepEqual(evaluation.trail(), reached ? [code.first + last, start.first] : []);
        }
    }
});

test("a result that cannot be a constant is refused", () => {
    const point = program => program.record("Point", { x: program.int32 });
    const forms = {
        reference: program => {
            const type = program.reference("Node", { x: program.int32 });
            return [type, code => made(code, type)];
        },
        hook: program => {
            const type = point(program),
                hook = program.code();
            hook.input(type, "change");
            program.cleanup(type, [], hook.done("close"));
            return [type, code => made(code, type)];
        },
        inside: program => {
            const type = program.reference("Node", { x: program.int32 }),
                outer = program.array(type, 1);
            return [outer, code => code.items(code.temporary(outer), [made(code, type)])];
        },
        function: program => {
            const type = program.callable([]);
            return [type, code => code.close(code.temporary(type), program.code().doneClosure(), [])];
        },
        interface: program => {
            const type = point(program),
                seen = program.view();
            return [
                seen,
                code => code.show(code.temporary(seen), program.delivery(type, seen, []), made(code, type), "value"),
            ];
        },
        error: program => {
            const type = program.failure();
            return [
                type,
                code => code.builtIn("error", type, [{ constant: program.textValue("x") }], code.temporary(type)),
            ];
        },
        loan: program => {
            const type = point(program);
            return [type, code => code.lend(code.temporary(type, "read"), [made(code, type)], "read"), "read"];
        },
    };
    const made = (code, type) => {
        const it = code.begin(code.temporary(type));
        code.writeConstant([it, field(0, code.program.int32)], code.program.number(1));
        code.complete(it);
        return it;
    };
    for (const [name, make] of Object.entries(forms)) {
        const program = new Program(),
            [type, write, content = "value"] = make(program),
            code = program.code(),
            out = code.output(type, content);
        code.leave(out, write(code));
        // `verify` does not accept a loan of a local variable as the result.
        if (name === "loan") {
            code.facts({});
        }
        const evaluation = program.evaluate(code.done("start", out, type, content));
        assert.equal(evaluation.run(), "produced", name);
        assert.equal(evaluation.value(), "prohibited", name);
    }
});

test("a constant names the arm of a union, and a deep value needs no stack of the host", () => {
    const program = new Program(),
        { int32, uint32, truth, absence } = program;
    const node = program.declare(),
        next = program.union(node, absence);
    program.fields(node, "Node", { value: int32, next });
    const code = program.code(),
        out = code.output(next),
        rounds = code.local(uint32),
        list = code.local(next);
    code.writeConstant([rounds], program.number(0, "uint32"));
    code.write([list], code.widen(code.temporary(next), absence, { constant: program.absent() }));
    code.loop(mark => {
        code.choose(
            [
                code.compare(
                    code.temporary(truth),
                    "equal",
                    [rounds],
                    { constant: program.number(30_000, "uint32") },
                    "uint32",
                ),
            ],
            () => code.break(mark),
        );
        const made = code.begin(code.temporary(node));
        code.writeConstant([made, field(0, int32)], program.number(1));
        code.write([made, field(1, next)], code.move(code.temporary(next), [list]));
        code.complete(made);
        code.write([list], code.widen(code.temporary(next), node, made));
        code.write(
            [rounds],
            code.compute(
                code.temporary(uint32),
                "Add",
                [rounds],
                { constant: program.number(1, "uint32") },
                { type: "uint32" },
            ),
        );
    });
    code.leave(out, code.copy(code.temporary(next), [list]));
    const evaluation = program.evaluate(code.done("start", out));
    assert.equal(evaluation.run(), "produced");
    assert.equal(evaluation.store(), "stored");
    assert.equal(evaluation.depth(), 30_000);
});

test("a function with one capture has it", () => {
    const program = new Program(),
        { int32 } = program,
        body = program.code(),
        kept = body.captured(int32),
        out = body.output(int32);
    body.leave(out, body.copy(body.temporary(int32), [kept]));
    const closure = body.doneClosure(out),
        code = program.code(),
        result = code.output(int32),
        number = code.local(int32),
        held = code.local(program.callable([], int32));
    code.writeConstant([number], program.number(8));
    code.write(
        [held],
        code.close(code.temporary(program.callable([], int32)), closure, [
            [code.copy(code.temporary(int32), [number]), [number]],
        ]),
    );
    code.leave(result, code.callValue(held, [], false, code.temporary(int32)));
    assert.equal(program.value(code.done("start", result)), 8);
});

test("a constant is lent where a loan for reading is expected", () => {
    const program = new Program(),
        { int32, truth, absence } = program,
        point = program.record("Point", { x: int32, y: int32 });
    const constant = {
            constant: program.aggregate(
                point,
                [3, 4].map(value => program.number(value)),
            ),
        },
        y = field(1, int32);
    const maybe = program.union(point, absence),
        holder = program.record("Holder", { number: int32, seen: [point, "read"] }),
        outer = program.record("Outer", { holder });
    const view = program.view(),
        member = program.code(),
        self = member.input(point, "read"),
        got = member.output(int32);
    member.leave(got, member.copy(member.temporary(int32), [self, target(point), y]));
    const delivery = program.delivery(point, view, [member.done("y", got)]);
    const callee = program.code(),
        number = callee.input(int32, "read"),
        whole = callee.input(point, "read"),
        own = callee.input(point),
        out = callee.output(int32);
    callee.leave(
        out,
        callee.compute(
            callee.temporary(int32),
            "Add",
            [number, target(int32)],
            [callee.compute(callee.temporary(int32), "Add", [whole, target(point), y], [own, y])],
        ),
    );
    const sum = callee.done("sum", out),
        five = program.array(int32, 5),
        code = program.code(),
        result = code.output(five);
    const slot = code.local(point, "read"),
        wide = code.local(maybe, "read"),
        made = code.local(outer);
    code.writeConstant([slot], constant.constant);
    code.write([wide], code.widen(code.temporary(maybe, "read"), point, constant));
    const inner = code.begin(code.temporary(holder)),
        around = code.begin(code.temporary(outer));
    code.writeConstant([inner, field(0, int32)], program.number(6));
    code.writeConstant([inner, field(1, point)], constant.constant);
    code.complete(inner);
    code.write([around, field(0, holder)], inner);
    code.complete(around);
    code.write([made], around);
    const held = code.temporary(point, "read");
    code.writeConstant([held], constant.constant);
    const read = place => code.copy(code.temporary(int32), place),
        seen = code.show(code.temporary(view, "read"), delivery, held, "read");
    code.choose([code.testArm(code.temporary(truth), [wide, target(maybe)], absence)], () =>
        code.compute(code.temporary(int32), "Divide", 1, 0),
    );
    // The field gets a new loan in an object that is a part of another one.
    code.writeConstant(
        [made, field(0, holder), field(1, point)],
        program.aggregate(
            point,
            [7, 8].map(value => program.number(value)),
        ),
    );
    code.leave(
        result,
        code.items(code.temporary(five), [
            code.call(sum, [{ constant: program.number(10) }, constant, constant], code.temporary(int32)),
            read([slot, target(point), y]),
            read([wide, target(maybe), arm(point), y]),
            read([made, field(0, holder), field(1, point), target(point), y]),
            code.callMember(0, [seen], code.temporary(int32)),
        ]),
    );
    assert.deepEqual(program.value(code.done("start", result)), [18, 4, 4, 8, 4]);
});
