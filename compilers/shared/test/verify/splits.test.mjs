import assert from "node:assert/strict";
import { before, test } from "node:test";
import { build } from "./bodies.mjs";
import { check, client, effects, start, text, types } from "./check-loans.mjs";
import { lendings } from "./loan-runs.mjs";

// Two halves of an array, in bodies that no source has: a loan in an object goes on here after the round that made it.
const int = 0,
    numbers = 8,
    keeper = 13;
before(start);

const local = (type, content = "owned", scope = 0) => ({ kind: "local", type, content, scope });
const temporary = (type, scope = 0) => ({ kind: "temporary", type, scope }),
    loan = (type, scope = 0) => ({ kind: "loan", type, content: "mut", scope });
const lend = (to, from) => ({ kind: "lend", to, from, access: "mut" }),
    set = to => ({ kind: "set", to });
const call = (instance, inputs, to = null) => ({ kind: "call", instance, inputs, to }),
    write = (to, value) => ({ kind: "write", to, value });
const split = (from, first, second, fails = false) => ({ kind: "split", from, at: 1, first, second, fails });

// Slot 0 is the array, 1 the position, 2 a loan of the array, 3 and 4 its halves, 5 and 6 their names.
const slots = [
    local(numbers),
    local(int),
    loan(numbers),
    loan(numbers),
    loan(numbers),
    local(numbers, "mut"),
    local(numbers, "mut"),
];
const made = [call(0, [], 0), set(1), lend(2, 0), split(2, 3, 4), write(5, 3), write(6, 4)];
const element = (name, index = "@1") => set([name, "*", index]);

// What the runs of the body find.
const runs = body => lendings(body).finds;

test("both halves change in turn, and the whole breaks both", () => {
    const body = (...rest) => check({ slots, operations: [...made, ...rest] });
    assert.deepEqual(body(element(5), element(6), element(5, "#0"), element(6, "#0")), []);
    assert.deepEqual(body(set([0, "#0"]), element(5)), ["LOAN02 7 s5"]);
    assert.deepEqual(body(set([0, "@1"]), element(6)), ["LOAN02 7 s6"]);
});

test("a part of a half is apart from the other half, however deep it is", () => {
    // [5, 6] = split(0); [9, 10] = split(5); [12, 13] = split(10);
    const more = [
        loan(numbers),
        loan(numbers),
        loan(numbers),
        local(numbers, "mut"),
        local(numbers, "mut"),
        loan(numbers),
        loan(numbers),
        loan(numbers),
        local(numbers, "mut"),
    ];
    const body = (...rest) =>
        check({
            slots: [...slots, ...more],
            operations: [
                ...made,
                lend(7, [5, "*"]),
                split(7, 8, 9),
                write(10, 8),
                write(11, 9),
                lend(12, [11, "*"]),
                split(12, 13, 14),
                write(15, 13),
                ...rest,
            ],
        });
    assert.deepEqual(body(element(15), element(6), element(10), element(15), element(6)), []);
    assert.deepEqual(body(element(11), element(15)), ["LOAN02 14 s15"]);
    assert.deepEqual(body(element(5), element(6), element(10)), ["LOAN02 15 s10"]);
});

// let rest = keep(array); loop { [low, high] = split(give(move(rest))); <inside>; rest = keep(high); }
const rounds = (inside, after = []) => {
    const scope = 1,
        own = [
            temporary(int, scope),
            loan(numbers, scope),
            loan(numbers, scope),
            loan(numbers, scope),
            temporary(keeper, scope),
            temporary(keeper, scope),
            temporary(keeper, scope),
        ];
    // Slot 4 is what is left, slot 6 an object that can keep a half. Slot 5 has an array of its own.
    const all = [
        local(numbers),
        local(int),
        loan(numbers),
        temporary(keeper),
        local(keeper),
        local(numbers),
        local(keeper),
        loan(numbers),
        temporary(keeper),
        ...own,
    ];
    const rest = write(4, 14);
    return {
        slots: all,
        scopes: 2,
        loops: 1,
        operations: [
            call(0, [], 0),
            call(0, [], 5),
            set(1),
            lend(2, 0),
            call(10, [2], 3),
            write(4, 3),
            lend(7, 5),
            call(10, [7], 8),
            write(6, 8),
            {
                kind: "loop",
                mark: 0,
                step: [],
                body: [
                    {
                        kind: "scope",
                        mark: 1,
                        body: [
                            set(9),
                            { kind: "choose", test: 9, yes: [{ kind: "break", mark: 0 }], no: [] },
                            { kind: "move", to: 15, from: [4] },
                            call(11, [15], 10),
                            split(10, 11, 12),
                            ...inside,
                            call(10, [12], 14),
                            rest,
                        ],
                    },
                ],
            },
            ...after,
        ],
    };
};
const low = set([11, "*", "@1"]),
    high = set([12, "*", "@1"]),
    kept = set([6, 0, "*", "@1"]),
    keep = [call(10, [11], 13), write(6, 13)];

test("a loop goes on with a half, and the walk ends", () => {
    for (const inside of [[low], [high], [low, high, low, high]]) {
        assert.deepEqual(check(rounds(inside)), []);
        // The number of places does not grow with the rounds.
        const body = build(client, types, rounds(inside));
        assert.equal(client.stopped(client.check(body, effects, client.answersFor(text, types, ""), 600)), false);
    }
    // The next round starts in the middle of this one.
    const early = [low, { kind: "choose", test: 9, yes: [], no: [] }];
    assert.deepEqual(check(rounds(early)), []);
});

test("an earlier half that an object keeps", () => {
    assert.deepEqual(check(rounds(keep)), []);
    assert.deepEqual(check(rounds([...keep, kept, high, kept])), []);
    assert.deepEqual(check(rounds(keep, [kept])), []);
    // `kept` has the first half, and the new halves are parts of the second one.
    const either = use => check(rounds([{ kind: "choose", test: 9, yes: use, no: keep }]));
    assert.deepEqual(either([high, low]), []);
    assert.deepEqual(either([kept]), []);
    assert.deepEqual(either([high, kept]), []);
    // No conflict on any path, but refused: the verifier does not tell the halves of two rounds apart.
    for (const inside of [
        [low, kept, ...keep],
        [high, kept, ...keep],
    ]) {
        const body = rounds(inside);
        assert.equal(check(body).length, 1);
        assert.deepEqual(runs(body), []);
    }
});

test("a new loan of the whole ends what is left of an earlier round", () => {
    // let rest = keep(array); loop { [low, high] = split(array); <inside>; rest = keep(<half>); }
    const again = (inside, half) => {
        const body = rounds(inside),
            all = body.operations.at(-1).body[0].body,
            from = all.findIndex(row => row.kind === "move");
        all.splice(from, 2, lend(10, 0));
        all.find(row => row.kind === "call" && row.to === 14).inputs = [half];
        return body;
    };
    const old = set([4, 0, "*", "@1"]);
    for (const [half, other] of [
        [11, low],
        [12, high],
        [11, high],
        [12, low],
    ]) {
        const body = again([old, other], half);
        assert.deepEqual(
            check(body).map(item => item.split(" ")[0]),
            ["LOAN02"],
        );
        assert.notDeepEqual(runs(body), []);
        // It has got a new one before it is used.
        const fresh = again([call(10, [half], 13), write(4, 13), old], half === 11 ? 12 : 11);
        assert.deepEqual(check(fresh), []);
        assert.deepEqual(runs(fresh), []);
    }
});

test("the second way to find a conflict knows which elements can be the same", () => {
    // Slots 5 and 6 are the names of the halves, slot 7 is a loan of an element.
    const both = (...rest) => {
        const body = { slots: [...slots, loan(int)], operations: [...made, ...rest] },
            found = check(body);
        assert.equal(runs(body).length !== 0, found.length !== 0);
        return found.length;
    };
    assert.equal(both(set([0, "@1"]), element(6)), 1);
    assert.equal(both(set([0, "#0"]), element(6, "@1")), 1);
    assert.equal(both(element(5, "#0"), element(6, "#0"), element(5, "#0")), 0);
    assert.equal(both(element(5, "@1"), element(6, "@1"), element(5, "@1")), 0);
    const kept = (from, to) => both(lend(7, from), set(to), call(0, [7]));
    assert.equal(kept([0, "#0"], [0, "@1"]), 1);
    assert.equal(kept([0, "@1"], [0, "#0"]), 1);
    assert.equal(kept([0, "#0"], [0, "#1"]), 0);
    // The same index in the two halves, in one half, and in a half and the whole.
    assert.equal(kept([6, "*", "#0"], [5, "*", "#0"]), 0);
    assert.equal(kept([6, "*", "#0"], [6, "*", "#1"]), 0);
    assert.equal(kept([6, "*", "#0"], [6, "*", "@1"]), 1);
    assert.equal(kept([6, "*", "#0"], [0, "#1"]), 1);
});
