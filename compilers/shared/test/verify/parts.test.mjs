import assert from "node:assert/strict";
import { before, test } from "node:test";
import { check, plain, start } from "./check.mjs";
import * as lending from "./check-loans.mjs";

before(() => Promise.all([start(), lending.start()]));

const temporary = (type = 0, scope = 0) => ({ kind: "temporary", type, scope }),
    local = (type = 0, scope = 0) => ({ kind: "local", type, scope });
const call = (instance, inputs, to = null) => ({ kind: "call", instance, inputs, to }),
    set = to => ({ kind: "set", to });
const calls = [
    { fails: false, completes: true },
    { fails: true, completes: true },
];

// Type 4 has three owners of type 1, and type 2 one field without an owner.
test("the slots of all parts are owners after the operation, and the last one ends first", () => {
    const body = {
        slots: [temporary(4), temporary(1), temporary(1), temporary(1), local(1)],
        operations: [
            call(0, [], 0),
            { kind: "unpack", from: 0, parts: [1, 2, 3] },
            call(1, []),
            { kind: "write", to: 4, value: 2 },
            call(1, []),
        ],
    };
    const { finds, answer, exits } = check(body, calls),
        facts = plain(answer, body),
        left = operation => facts.exit(0, operation, "failed").map(({ place }) => place);
    assert.deepEqual(finds, []);
    assert.deepEqual(
        exits.filter(key => key.endsWith("failed")),
        ["0 2 failed", "0 4 failed"],
    );
    assert.deepEqual(
        [left(2), left(4)],
        [
            [[3], [2], [1]],
            [[3], [1], [4]],
        ],
    );
});

test("the elements behind the names end before them, and the count is no owner", () => {
    const body = rest => ({
        slots: [temporary(4), temporary(0), temporary(1), temporary(1), temporary(4), temporary(4)],
        operations: [
            call(0, [], 0),
            {
                kind: "divide",
                from: 0,
                count: 1,
                width: 3,
                named: [
                    [0, 2],
                    [2, 3],
                ],
                skipped: 4,
                ...rest,
            },
            call(1, [1]),
        ],
    });
    const left = rest => {
        const made = body(rest),
            { finds, answer } = check(made, calls);
        assert.deepEqual(finds, []);
        return plain(answer, made)
            .exit(0, 2, "failed")
            .map(({ place }) => place);
    };
    assert.deepEqual(left({}), [[4], [3], [2]]);
    assert.deepEqual(left({ tail: 5 }), [[5], [4], [3], [2]]);
});

test("the parts are missing if the value is", () => {
    // Nothing fills slot 0.
    const body = {
        slots: [local(4), temporary(4), temporary(1), temporary(1), temporary(1), temporary(4)],
        operations: [{ kind: "move", to: 1, from: 0 }, { kind: "unpack", from: 1, parts: [2, 3, 4] }, call(0, [3])],
    };
    assert.deepEqual(check(body, calls).finds, ["LOCAL01 0 s0"]);
});

test("the compiler refuses its own mistakes", () => {
    const unpack = (type, parts, before = []) => ({
        slots: [temporary(type), ...parts.map(part => temporary(part))],
        operations: [call(0, [], 0), ...before, { kind: "unpack", from: 0, parts: parts.map((_, at) => at + 1) }],
    });
    assert.throws(() => check(unpack(4, [1, 1, 1], [call(0, [], 2)]), calls), /filled twice/);
    // A record with a loan as a field: what the loan refers to must not get a new owner.
    const lent = {
        slots: [temporary(3), temporary(0), temporary(0)],
        operations: [call(0, [], 0), { kind: "unpack", from: 0, parts: [1, 2] }],
    };
    assert.throws(() => lending.check(lent), /loan as a field/);
});

// Loans.
const int = 0,
    pair = 1,
    editor = 2,
    outer = 5,
    small = 6,
    editors = 9,
    either = 10,
    common = 11,
    editing = 12;
const loan = (type, content) => ({ kind: "loan", type, content }),
    lend = (to, from, access) => ({ kind: "lend", to, from, access }),
    write = (to, value) => ({ kind: "write", to, value });
const shared = (name, members, type = int) => ({ shared: name, type, members });

test("a common field is apart from another one, and from a field that it cannot be", () => {
    // `x` is field 1 of a pair and field 0 of the small class.
    const x = shared("x", [
            [pair, 1],
            [small, 0],
        ]),
        y = shared("y", [
            [pair, 0],
            [small, 1],
        ]),
        first = shared("w", [
            [pair, 0],
            [small, 0],
        ]),
        open = shared("w", [
            [pair, 0],
            [small, null],
        ]),
        unknown = shared("w", [
            [pair, null],
            [small, 0],
        ]);
    const both = (one, other, second = int) =>
        lending.check({
            slots: [{ kind: "input", type: either, content: "mut" }, loan(int, "mut"), loan(second, "mut")],
            operations: [lend(1, [0, "*", ...one], "mut"), lend(2, [0, "*", ...other], "mut"), call(0, [1, 2])],
        });
    const excluded = ["ACCESS03 1 0"],
        arm = (type, field) => [{ arm: type }, field];
    assert.deepEqual([both([x], [y]), both([x], [x]), both([x], [], either)], [[], excluded, excluded]);
    assert.deepEqual(
        [both([x], arm(pair, 1)), both([x], arm(small, 0)), both([first], arm(pair, 1))],
        [excluded, excluded, []],
    );
    assert.deepEqual(
        [
            both(arm(pair, 1), [x]),
            both(arm(pair, 1), [first]),
            both(arm(pair, 1), [open]),
            both(arm(pair, 1), [unknown]),
        ],
        [excluded, [], [], excluded],
    );
});

test("a change of the whole breaks the loan of a common field, and one of a neighbour does not", () => {
    // const m: borrow<int32> = u.x; <change>; m;
    const x = shared("x", [
            [pair, 1],
            [small, 0],
        ]),
        y = shared("y", [
            [pair, 0],
            [small, 1],
        ]);
    const after = (...change) =>
        lending.check({
            slots: [
                { kind: "input", type: either },
                loan(int, "read"),
                { kind: "local", type: int, content: "read" },
                temporary(),
                temporary(either),
            ],
            operations: [lend(1, [0, x], "read"), write(2, 1), ...change, { kind: "copy", to: 3, from: [2, "*"] }],
        });
    assert.deepEqual(after(set([0, y])), []);
    assert.deepEqual(after(set([0, x])), ["LOAN02 3 s2"]);
    assert.deepEqual(after(call(0, [], 4), write(0, 4)), ["LOAN02 4 s2"]);
});

test("a loan does not go into a common field if a member has shared objects", () => {
    // let a = 1; let u = make(); u.ed = edit(a);
    const into = member =>
        lending.check({
            slots: [local(int), local(either), temporary(either), loan(int, "mut"), temporary(editor)],
            operations: [
                set(0),
                call(0, [], 2),
                write(1, 2),
                lend(3, 0, "mut"),
                call(1, [3], 4),
                write(
                    [
                        1,
                        shared(
                            "ed",
                            [
                                [outer, 0],
                                [member, 0],
                            ],
                            editor,
                        ),
                    ],
                    4,
                ),
            ],
        });
    assert.deepEqual(into(outer), []);
    assert.equal(into(common).length, 1);
});

test("the loans inside of a part stay in it", () => {
    // const { ed, n } = wrap(edit(a)); a = 1; <use>;
    const body = (...use) =>
        lending.check({
            slots: [
                local(int),
                loan(int, "mut"),
                temporary(editor),
                temporary(outer),
                temporary(editor),
                temporary(int),
                local(editor),
                local(int),
                temporary(),
            ],
            operations: [
                set(0),
                lend(1, 0, "mut"),
                call(1, [1], 2),
                call(8, [2], 3),
                { kind: "unpack", from: 3, parts: [4, 5] },
                write(6, 4),
                write(7, 5),
                set(0),
                ...use,
            ],
        });
    assert.deepEqual(body(), []);
    assert.deepEqual(body({ kind: "copy", to: 8, from: 7 }), []);
    assert.deepEqual(body({ kind: "copy", to: 8, from: [6, 0, "*"] }), ["LOAN02 8 s6"]);
});

test("each element of a list can have the loans of all", () => {
    // const [one, two] = [edit(a), edit(b)]; a = 1; two;
    const body = (changed, used) =>
        lending.check({
            slots: [
                local(int),
                local(int),
                loan(int, "mut"),
                loan(int, "mut"),
                temporary(editor),
                temporary(editor),
                temporary(editors),
                temporary(int),
                temporary(editor),
                temporary(editor),
                local(editor),
                local(editor),
                temporary(),
            ],
            operations: [
                set(0),
                set(1),
                lend(2, 0, "mut"),
                lend(3, 1, "mut"),
                call(1, [2], 4),
                call(1, [3], 5),
                { kind: "array", to: 6, inputs: [4, 5] },
                {
                    kind: "divide",
                    from: 6,
                    count: 7,
                    width: 2,
                    named: [
                        [0, 8],
                        [1, 9],
                    ],
                },
                write(10, 8),
                write(11, 9),
                ...changed,
                { kind: "copy", to: 12, from: [used, 0, "*"] },
            ],
        });
    assert.deepEqual([body([], 10), body([], 11)], [[], []]);
    for (const used of [10, 11]) {
        for (const changed of [0, 1]) {
            assert.deepEqual(body([set(changed)], used), ["LOAN02 11 s" + used]);
        }
    }
});

test("the fields of a value keep their loans apart, before and after it is taken apart", () => {
    // const row = new Editing(edit(a), edit(b)); a = 1; row.one;
    const slots = [
        local(int),
        local(int),
        loan(int, "mut"),
        loan(int, "mut"),
        temporary(editor),
        temporary(editor),
        temporary(editing),
        local(editing),
        temporary(),
        temporary(editing),
        temporary(editor),
        temporary(editor),
        local(editor),
        local(editor),
    ];
    const made = [
        set(0),
        set(1),
        lend(2, 0, "mut"),
        lend(3, 1, "mut"),
        call(1, [2], 4),
        call(1, [3], 5),
        { kind: "begin", to: 6 },
        write([6, 0], 4),
        write([6, 1], 5),
        { kind: "complete", to: 6 },
        write(7, 6),
    ];
    const field = (changed, at) =>
        lending.check({ slots, operations: [...made, ...changed, { kind: "copy", to: 8, from: [7, at, 0, "*"] }] });
    assert.deepEqual([field([], 0), field([], 1)], [[], []]);
    for (const at of [0, 1]) {
        for (const changed of [0, 1]) {
            assert.deepEqual(field([set(changed)], at), at === changed ? ["LOAN02 12 s7"] : []);
        }
    }
    const part = (changed, used) =>
        lending.check({
            slots,
            operations: [
                ...made,
                { kind: "move", to: 9, from: 7 },
                { kind: "unpack", from: 9, parts: [10, 11] },
                write(12, 10),
                write(13, 11),
                ...changed,
                { kind: "copy", to: 8, from: [used, 0, "*"] },
            ],
        });
    for (const changed of [0, 1]) {
        for (const used of [12, 13]) {
            assert.deepEqual(part([set(changed)], used), used - 12 === changed ? ["LOAN02 16 s" + used] : []);
        }
    }
});

test("direct and derived field loans keep the backing through an intervening empty choice", () => {
    for (const derived of [false, true]) {
        const body = change => ({
            slots: [
                { kind: "input", type: pair },
                loan(int, "read"),
                loan(int, "read"),
                { kind: "local", type: int, content: "read" },
                temporary(),
                temporary(),
                temporary(pair),
                { kind: "local", type: int, content: "read" },
            ],
            operations: [
                lend(1, [0, 0], "read"),
                ...(derived ? [write(7, 1), lend(2, [7, "*"], "read")] : []),
                write(3, derived ? 2 : 1),
                set(4),
                { kind: "choose", test: 4, yes: [], no: [] },
                ...change,
                { kind: "copy", to: 5, from: [3, "*"] },
            ],
        });
        // A read reborrow no longer needs s7. Both paths use s3 directly.
        const index = derived ? 7 : 5,
            cause = " s3";
        assert.deepEqual(lending.check(body([set([0, 1])])), []);
        assert.deepEqual(lending.check(body([set([0, 0])])), ["LOAN02 " + index + cause]);
        assert.deepEqual(lending.check(body([call(0, [], 6), write(0, 6)])), ["LOAN02 " + (index + 1) + cause]);
    }
});
