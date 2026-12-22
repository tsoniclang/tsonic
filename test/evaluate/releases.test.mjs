import assert from "node:assert/strict";
import { before, test } from "node:test";
import { arm, element, field, fixed, load, Program, target } from "./build.mjs";
import { Log } from "./log.mjs";

before(load);

// A scope that ends normally with these releases, and what else is known about the body.
function released(code, write, steps, facts = () => ({})) {
    const inside = code.scope(write), last = code.last() - 1;
    code.facts({ ...facts(), exits: Array.from({ length: inside + 1 }, (_, mark) => mark === inside ? [[last, "completed", steps()]] : []) });
}
// A hook that fails after it has written its number.
function failing(program, log, type) {
    program.cleanup(type, [], log.closes(type, code => code.compute(code.temporary(program.int32), "Divide", 1, 0)));
}

test("the hook of a value comes before its parts, and a value that has left is not released", () => {
    const program = new Program(), log = new Log(program), { int32 } = program;
    const pair = program.record("Pair", { number: int32, log: [log.type, "change"], first: log.owner, second: log.owner });
    program.cleanup(pair, [[3, log.owner], [2, log.owner]], log.closes(pair));
    const make = (code, place, number) => {
        const made = code.begin(code.temporary(pair)), it = code.local(pair);
        code.writeConstant([made, field(0, int32)], program.number(number));
        code.write([made, field(1, log.type)], code.loan(place, log.type));
        code.write([made, field(2, log.owner)], log.make(code, place, number + 1));
        code.write([made, field(3, log.owner)], log.make(code, place, number + 2));
        code.complete(made);
        code.write([it], made);
        return it;
    };
    assert.deepEqual(log.events((code, place) => {
        let first, second, free;
        released(code, () => {
            first = make(code, place, 10);
            second = make(code, place, 20);
            free = code.local(log.owner);
            code.write([free], code.move(code.temporary(log.owner), [second, field(3, log.owner)]));
            log.note(code, place, 1);
        }, () => [{ place: [free], type: log.owner }, { place: [second, field(2, log.owner)], type: log.owner }, { place: [first], type: pair }]);
        log.note(code, place, 2);
    }), [1, 22, 21, 10, 12, 11, 2]);
});

test("only the active arm of a union is released", () => {
    const program = new Program(), log = new Log(program), { absence, int32 } = program;
    const maybe = program.union(log.owner, absence, int32);
    program.cleanup(maybe, [["arm", log.owner]]);
    assert.deepEqual(log.events((code, place) => {
        const slots = [];
        released(code, () => {
            for (const value of [() => [log.owner, log.make(code, place, 5)], () => [absence, { constant: program.absent() }], () => [int32, { constant: program.number(1) }]]) {
                const it = code.local(maybe);
                code.write([it], code.widen(code.temporary(maybe), ...value()));
                slots.push(it);
            }
            log.note(code, place, 1);
        }, () => slots.map(it => ({ place: [it], type: maybe })));
    }), [1, 5]);
});

test("the old payload is released when the new one is written", () => {
    const program = new Program(), log = new Log(program), { absence } = program, maybe = program.union(log.owner, absence);
    program.cleanup(maybe, [["arm", log.owner]]);
    assert.deepEqual(log.events((code, place) => {
        const it = code.local(maybe), previous = new Map();
        released(code, () => {
            code.write([it], code.widen(code.temporary(maybe), log.owner, log.make(code, place, 5)));
            code.write([it, arm(log.owner)], log.make(code, place, 6));
            previous.set(code.last(), [{ place: [it, arm(log.owner)], type: log.owner }]);
            log.note(code, place, 1);
            code.write([it], code.widen(code.temporary(maybe), absence, { constant: program.absent() }));
            previous.set(code.last(), [{ place: [it], type: maybe }]);
            log.note(code, place, 2);
        }, () => [{ place: [it], type: maybe }], () => ({ previous }));
    }), [5, 1, 6, 2]);
});

test("the last element of an array is released first, and an element that was never written owns nothing", () => {
    const program = new Program(), log = new Log(program), maybe = program.union(log.owner, program.absence);
    const three = program.array(log.owner, 3), many = program.array(maybe, 1000);
    program.cleanup(maybe, [["arm", log.owner]]);
    program.cleanup(three, [["elements", log.owner]]);
    program.cleanup(many, [["elements", maybe]]);
    assert.deepEqual(log.events((code, place) => {
        const first = code.local(three), second = code.local(many);
        released(code, () => {
            code.write([first], code.items(code.temporary(three), [1, 2, 3].map(number => log.make(code, place, number))));
            code.write([second], code.fill(code.temporary(many)));
            for (const [at, number] of [[7, 17], [900, 19]]) {
                code.write([second, fixed(program.number(at, "uint32"), maybe)], code.widen(code.temporary(maybe), log.owner, log.make(code, place, number)));
            }
        }, () => [{ place: [second], type: many }, { place: [first], type: three }]);
    }), [19, 17, 3, 2, 1]);
});

test("a function value releases what it owns, the last capture first, and an interface value its object", () => {
    const program = new Program(), log = new Log(program), call = program.callable([]), seen = program.view(), delivery = program.delivery(log.owner, seen, []);
    const body = program.code();
    for (const [type, content] of [[log.owner, "value"], [log.owner, "read"], [program.int32, "value"], [log.owner, "value"]]) body.captured(type, content);
    const closure = body.doneClosure();
    assert.deepEqual(log.events((code, place) => {
        const held = code.local(call), shown = code.local(seen), kept = code.local(log.owner), loan = code.local(seen, "change");
        released(code, () => {
            const temporary = number => { const it = code.local(log.owner); code.write([it], log.make(code, place, number)); return it; };
            const owners = [temporary(1), temporary(2)], number = code.local(program.int32);
            code.write([kept], log.make(code, place, 3));
            code.writeConstant([number], program.number(1));
            code.write([held], code.close(code.temporary(call), closure, [
                [code.move(code.temporary(log.owner), [owners[0]]), [owners[0]]], [code.lend(code.temporary(log.owner, "read"), [kept], "read"), [kept]],
                [code.copy(code.temporary(program.int32), [number]), [number]], [code.move(code.temporary(log.owner), [owners[1]]), [owners[1]]],
            ]));
            code.write([loan], code.show(code.temporary(seen, "change"), delivery, code.loan([kept], log.owner)));
            code.write([shown], code.show(code.temporary(seen), delivery, log.make(code, place, 4), "value"));
        }, () => [{ place: [loan], type: seen }, { place: [shown], type: seen }, { place: [held], type: call }, { place: [kept], type: log.owner }]);
    }), [4, 2, 1, 3]);
});

test("a release by arm, by flag and in one of two orders", () => {
    for (const yes of [true, false]) {
        const program = new Program(), log = new Log(program), { absence } = program, maybe = program.union(log.owner, absence);
        program.cleanup(maybe, [["arm", log.owner]]);
        assert.deepEqual(log.events((code, place) => {
            const it = code.local(maybe), [first, second, third] = [1, 2, 3].map(() => code.local(log.owner));
            let choose;
            released(code, () => {
                code.write([third], log.make(code, place, 3));
                code.choose({ constant: program.truthValue(yes) }, () => {
                    code.write([it], code.widen(code.temporary(maybe), log.owner, log.make(code, place, 9)));
                    code.write([first], log.make(code, place, 1));
                    code.write([second], log.make(code, place, 2));
                }, () => {
                    code.write([it], code.widen(code.temporary(maybe), absence, { constant: program.absent() }));
                    code.write([second], log.make(code, place, 2));
                    code.write([first], log.make(code, place, 1));
                    code.move(code.temporary(log.owner), [third]);
                });
                choose = code.last();
            }, () => [
                { flag: 0, first: [{ place: [second], type: log.owner }, { place: [first], type: log.owner }], second: [{ place: [first], type: log.owner }, { place: [second], type: log.owner }] },
                { place: [third], type: log.owner, flag: 0 },
                { place: [it, arm(log.owner)], type: log.owner, arm: [[it], log.owner] },
            ], () => ({ flags: [{ set: [[choose, "yes"]], clear: [[choose, "no"]] }] }));
        }), yes ? [2, 1, 3, 9] : [1, 2], String(yes));
    }
});

test("each edge changes its flags before its releases, and an error in a release when it takes over", () => {
    for (const way of ["completed", "failed", "left", "released"]) {
        const program = new Program(), log = new Log(program), { int32 } = program, broken = program.record("Broken", { number: int32, log: [log.type, "change"] });
        failing(program, log, broken);
        const inner = program.code(), list = inner.input(log.type, "change"), place = [list, target(log.type)];
        const one = inner.local(log.owner), other = inner.local(broken), exits = [[]];
        let edge;
        const outer = inner.scope(() => {
            inner.write([one], log.make(inner, place, 1));
            exits[inner.scope(() => {
                if (way === "released") inner.write([other], log.make(inner, place, 2, broken));
                if (way === "failed") inner.compute(inner.temporary(int32), "Divide", 1, 0);
                else if (way === "left") inner.end();
                else log.note(inner, place, 7);
                edge = [inner.last(), way === "released" ? "completed" : way];
            })] = way === "released" ? [[...edge, [{ place: [other], type: broken }]]] : [];
        });
        const flagged = [{ place: [one], type: log.owner, flag: 0 }];
        exits[outer] = [[edge[0], way, flagged], [inner.last() - 1, "completed", flagged]];
        for (let mark = 0; mark < exits.length; mark += 1) exits[mark] ??= [];
        inner.facts({ exits, flags: [{ set: [[edge[0], way]], clear: [] }] });
        const code = inner.done("inner");
        const expected = { completed: [7], failed: [1, -1], left: [1], released: [7, 2, 1, -1] }[way];
        // Nothing passes the normal edge of an operation that is the last one of a scope except its releases.
        const events = log.events((code2, at) => code2.protect(() => code2.call(code, [code2.loan(at, log.type)]), () => log.note(code2, at, -1)));
        assert.deepEqual(events, way === "completed" ? [7, 1] : expected, way);
    }
});

test("an error in a hook does not stop the parts, and the last error leaves", () => {
    const program = new Program(), log = new Log(program), { int32 } = program;
    const broken = program.record("Broken", { number: int32, log: [log.type, "change"] });
    program.cleanup(broken, [], log.closes(broken, code => code.compute(code.temporary(int32), "ShiftLeft", 1, { constant: program.number(40, "uint32") })));
    const outer = program.record("Outer", { number: int32, log: [log.type, "change"], first: broken, second: log.owner });
    program.cleanup(outer, [[2, broken], [3, log.owner]], log.closes(outer, code => code.compute(code.temporary(int32), "Divide", 1, 0)));
    const write = (code, place) => {
        const it = code.local(outer), last = code.local(log.owner);
        released(code, () => {
            code.write([last], log.make(code, place, 4));
            const made = code.begin(code.temporary(outer));
            code.writeConstant([made, field(0, int32)], program.number(1));
            code.write([made, field(1, log.type)], code.loan(place, log.type));
            code.write([made, field(2, broken)], log.make(code, place, 2, broken));
            code.write([made, field(3, log.owner)], log.make(code, place, 3));
            code.complete(made);
            code.write([it], made);
        }, () => [{ place: [it], type: outer }, { place: [last], type: log.owner }]);
    };
    const inner = program.code(), list = inner.input(log.type, "change");
    write(inner, [list, target(log.type)]);
    const body = inner.done("inner");
    assert.equal(program.evaluate((() => { const code = program.code(), it = log.begin(code); code.call(body, [code.loan([it], log.type)]); return code.done("start"); })()).run(), "escaped: ShiftRange");
});

test("a plain release does nothing", () => {
    const program = new Program(), log = new Log(program);
    assert.deepEqual(log.events((code, place) => {
        const it = code.local(log.owner);
        released(code, () => code.write([it], log.make(code, place, 1)), () => [{ place: [it], type: log.owner, plain: true }]);
    }), []);
});

test("facts that do not fit the body are found when it runs", () => {
    const wrong = {
        "released twice": (code, it, type, note) => released(code, note, () => [1, 2].map(() => ({ place: [it], type }))),
        "moved twice": (code, it, type) => { for (const _ of [1, 2]) code.move(code.temporary(type), [it]); },
        "released after a move": (code, it, type) => released(code, () => code.move(code.temporary(type), [it]), () => [{ place: [it], type }]),
    };
    for (const [name, write] of Object.entries(wrong)) {
        const program = new Program(), log = new Log(program);
        assert.throws(() => log.events((code, place) => write(code, log.own(code, place, 1), log.owner, () => log.note(code, place, 1))), /empty|twice/, name);
    }
    const program = new Program(), { int32, absence } = program, maybe = program.union(int32, absence), code = program.code(), it = code.local(maybe);
    code.write([it], code.widen(code.temporary(maybe), absence, { constant: program.absent() }));
    code.copy(code.temporary(int32), [it, arm(int32)]);
    assert.throws(() => program.value(code.done("start")), /arm/);
});
