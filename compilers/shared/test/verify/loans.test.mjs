import assert from "node:assert/strict";
import { before, test } from "node:test";
import { lendings } from "./loan-runs.mjs";
import { build } from "./bodies.mjs";
import { check, client, effects, findings, start, text, types } from "./check-loans.mjs";

const int = 0,
    pair = 1,
    editor = 2,
    view = 3,
    guard = 4,
    outer = 5,
    plain = 6,
    loans = 7,
    numbers = 8;
const arrow = 14;
before(start);

const local = (type, content = "owned", scope = 0) => ({ kind: "local", type, content, scope });
const temporary = (type, scope = 0) => ({ kind: "temporary", type, scope }),
    loan = (type, content, scope = 0) => ({ kind: "loan", type, content, scope });
const input = (type, content = "owned") => ({ kind: "input", type, content });
const set = to => ({ kind: "set", to }),
    lend = (to, from, access) => ({ kind: "lend", to, from, access });
const call = (instance, inputs, to = null) => ({ kind: "call", instance, inputs, to }),
    write = (to, value) => ({ kind: "write", to, value });
const copy = (to, from) => ({ kind: "copy", to, from });

test("two loans of one call exclude each other if one can change", () => {
    // let x = 1; two(x, x);
    const body = second => ({
        slots: [local(int), loan(int, "mut"), loan(int, second)],
        operations: [set(0), lend(1, 0, "mut"), lend(2, 0, second), call(0, [1, 2])],
    });
    assert.deepEqual(check(body("read")), ["ACCESS03 2 1"]);
    assert.deepEqual(check(body("mut")), ["ACCESS03 2 1"]);
    const reads = body("read");
    reads.slots[1].content = reads.operations[1].access = "read";
    assert.deepEqual(check(reads), []);
});

test("a held place breaks if it is replaced, moved or ended as a whole", () => {
    // s is a pair behind an input: s.0 = f(X);
    const body = (from, type, access = "mut") => ({
        slots: [input(pair, "mut"), loan(pair, "read"), loan(type, access), temporary(int)],
        operations: [
            { kind: "pin", to: 1, from: [0, "*"] },
            lend(2, from, access),
            call(0, [2], 3),
            { kind: "unpin", from: 1 },
            write([0, "*", 0], 3),
        ],
    });
    assert.deepEqual(check(body([0, "*"], pair)), ["ACCESS03 1 0"]);
    assert.deepEqual(check(body([0, "*"], pair, "read")), []);
    assert.deepEqual(check(body([0, "*", 0], int)), []);
    assert.deepEqual(check(body([0, "*", 1], int)), []);
    // The access of the place reports a name that is broken too: const m: mut<P> = s; m.0 = f(s);
    const named = {
        slots: [
            input(pair, "mut"),
            loan(pair, "mut"),
            local(pair, "mut"),
            loan(pair, "read"),
            loan(pair, "mut"),
            temporary(int),
        ],
        operations: [
            lend(1, [0, "*"], "mut"),
            write(2, 1),
            { kind: "pin", to: 3, from: [2, "*"] },
            lend(4, [0, "*"], "mut"),
            call(0, [4], 5),
            { kind: "unpin", from: 3 },
            write([2, "*", 0], 5),
        ],
    };
    assert.deepEqual(check(named), ["LOAN02 6 s2"]);
});

test("a held place breaks if an object on the way to it is changed, however deep it is", () => {
    // o.0 is an object with a loan of a number, and o.1 a number beside it: o.0.0 = f(X);
    const body = (from, type, access = "mut") => ({
        slots: [local(int), loan(int, "mut"), temporary(editor), local(outer), loan(int, "read"), loan(type, access)],
        operations: [
            set(0),
            lend(1, 0, "mut"),
            call(1, [1], 2),
            call(8, [2], 3),
            { kind: "pin", to: 4, from: [3, 0, 0, "*"] },
            lend(5, from, access),
            call(0, [5]),
            { kind: "unpin", from: 4 },
        ],
    });
    assert.deepEqual(check(body([3, 0], editor)), ["ACCESS03 5 4"]);
    assert.deepEqual(check(body([3], outer)), ["ACCESS03 5 4"]);
    assert.deepEqual(check(body([3, 0], editor, "read")), []);
    assert.deepEqual(check(body([3, 1], int)), []);
});

test("a pin reads the way to its place, also if nothing comes to the place later", () => {
    // const m: mut<P> = s; s = new P(); m.0 = fail();
    const body = (between, from, inside = []) => ({
        slots: [
            local(pair),
            loan(pair, "mut"),
            local(pair, "mut"),
            temporary(pair),
            loan(pair, "read"),
            temporary(int),
        ],
        operations: [
            call(0, [], 0),
            lend(1, 0, "mut"),
            write(2, 1),
            ...between,
            { kind: "pin", to: 4, from },
            ...inside,
            set(5),
            { kind: "throw", error: 5 },
        ],
    });
    const again = [call(0, [], 3), write(0, 3)];
    assert.deepEqual(check(body([], [2, "*"])), []);
    assert.deepEqual(check(body(again, [2, "*"])), ["LOAN02 5 s2"]);
    // The older loan of the whole ends, one for reading does not.
    assert.deepEqual(check(body([], [0], [lend(1, [2, "*"], "mut"), call(0, [1])])), ["LOAN02 4 s2"]);
    assert.deepEqual(check(body([], [0], [])), []);
});

test("a broken loan that nobody uses is no finding", () => {
    const body = {
        slots: [local(int), loan(int, "mut"), loan(int, "mut")],
        operations: [set(0), lend(1, 0, "mut"), set(0), lend(2, 0, "mut"), call(0, [2])],
    };
    assert.deepEqual(check(body), []);
});

test("each use of a broken name is a finding with its declaration", () => {
    // let x = 1; const m: borrow<int32> = x; x = 2; m; m;
    const body = {
        slots: [local(int), loan(int, "read"), local(int, "read"), temporary(int), temporary(int)],
        operations: [set(0), lend(1, 0, "read"), write(2, 1), set(0), copy(3, [2, "*"]), copy(4, [2, "*"])],
    };
    assert.deepEqual(check(body), ["LOAN02 4 s2", "LOAN02 5 s2"]);
});

test("a test of the arm uses all loans of the value", () => {
    // let v = new V(x, x); x = 2; if (v !== null) see(v.a);
    const body = last => ({
        slots: [
            local(int),
            local(view),
            loan(int, "read"),
            loan(int, "read"),
            temporary(view),
            temporary(int),
            temporary(int),
        ],
        operations: [
            set(0),
            lend(2, 0, "read"),
            lend(3, 0, "read"),
            call(2, [2, 3], 4),
            write(1, 4),
            ...last,
            { kind: "test", to: 5, from: 1 },
            copy(6, [1, 0, "*"]),
        ],
    });
    assert.deepEqual(check(body([])), []);
    assert.deepEqual(check(body([set(0)])), ["LOAN02 6 s1", "LOAN02 7 s1"]);
});

test("a call that takes a loan made through a broken name points at the name", () => {
    // const q: mut<P> = p; g(q.n, p.n);
    const body = {
        slots: [
            local(pair),
            temporary(pair),
            loan(pair, "mut"),
            local(pair, "mut"),
            loan(int, "mut"),
            loan(int, "read"),
        ],
        operations: [
            call(0, [], 1),
            write(0, 1),
            lend(2, 0, "mut"),
            write(3, 2),
            lend(4, [3, "*", 0], "mut"),
            lend(5, [0, 0], "read"),
            call(0, [4, 5]),
        ],
    };
    assert.deepEqual(check(body), ["LOAN02 4 s3"]);
});

test("different fields and different known elements do not touch each other", () => {
    const fields = other => ({
        slots: [input(pair), loan(int, "mut"), loan(int, "mut")],
        operations: [lend(1, [0, 0], "mut"), lend(2, [0, other], "mut"), call(0, [1, 2])],
    });
    assert.deepEqual([check(fields(1)), check(fields(0))], [[], ["ACCESS03 1 0"]]);
    const elements = other => ({
        slots: [input(numbers), loan(int, "mut"), loan(int, "mut"), input(int)],
        operations: [lend(1, [0, "#1"], "mut"), lend(2, [0, other], "mut"), call(0, [1, 2])],
    });
    assert.deepEqual(
        [check(elements("#2")), check(elements("#1")), check(elements("@3"))],
        [[], ["ACCESS03 1 0"], ["ACCESS03 1 0"]],
    );
});

test("a loan does not outlive the scope of what it refers to", () => {
    // let m: borrow<int32>; { let b = 2; m = b; } m;
    const body = last => ({
        slots: [local(int, "read"), local(int, "owned", 1), loan(int, "read", 1), temporary(int)],
        scopes: 2,
        operations: [{ kind: "scope", mark: 1, body: [set(1), lend(2, 1, "read"), write(0, 2)] }, ...last],
    });
    assert.deepEqual(check(body([copy(3, [0, "*"])])), ["LOAN02 4 s0"]);
    assert.deepEqual(check(body([])), []);
});

test("the hook of an owner needs what its loans refer to", () => {
    // { let r = 1; let g = new G(r); } in both orders of declaration
    const body = (owner, number) => ({
        slots: [
            local(owner === 0 ? guard : int, "owned", 1),
            local(owner === 0 ? int : guard, "owned", 1),
            loan(int, "mut", 1),
            temporary(guard, 1),
        ],
        scopes: 2,
        operations: [
            { kind: "scope", mark: 1, body: [set(number), lend(2, number, "mut"), call(3, [2], 3), write(owner, 3)] },
        ],
    });
    assert.deepEqual(check(body(1, 0)), []);
    assert.deepEqual(check(body(0, 1)), ["LOAN02 }4 s0"]);
    const changed = body(1, 0);
    changed.operations[0].body.push(set(0));
    assert.deepEqual(check(changed), ["LOAN02 }5 s1"]);
});

test("a loop finds the loan of the round before", () => {
    // let m: borrow<int32> = a; while (true) { m; x = 1; m = x; }
    const body = {
        slots: [
            input(int),
            local(int),
            loan(int, "read"),
            local(editor),
            temporary(editor),
            temporary(int, 1),
            loan(int, "mut", 1),
            temporary(editor, 1),
            loan(int, "mut"),
        ],
        scopes: 2,
        loops: 1,
        operations: [
            set(1),
            lend(8, 1, "mut"),
            call(1, [8], 4),
            write(3, 4),
            {
                kind: "loop",
                mark: 0,
                step: [],
                body: [
                    {
                        kind: "scope",
                        mark: 1,
                        body: [
                            copy(5, [3, 0, "*"]),
                            { kind: "choose", test: 5, yes: [{ kind: "return" }], no: [] },
                            set(1),
                        ],
                    },
                ],
            },
        ],
    };
    assert.deepEqual(check(body), ["LOAN02 4 s3"]);
});

test("a reborrow through an editor cannot replace its longer lived input", () => {
    // function put(e: mut<Editor>, m: mut<int32>): void { e = new Editor(...); }
    const body = from => ({
        slots: [input(editor, "mut"), input(int, "mut"), local(int), loan(int, "mut"), temporary(editor)],
        operations: [set(2), lend(3, from, "mut"), call(1, [3], 4), write([0, "*"], 4)],
    });
    assert.deepEqual(check(body(2)), ["ORIGIN02 2 s2"]);
    assert.deepEqual(check(body([1, "*"])), ["ORIGIN02 2 s1"]);
    assert.deepEqual(check(body([0, "*", 0, "*"])), ["ORIGIN02 2 s0"]);
});

test("a result depends on the declared inputs, also on what their loans refer to", () => {
    const body = (first, from) => ({
        slots: [
            input(first, "mut"),
            { kind: "result", type: int, content: "mut" },
            input(int, "mut"),
            local(int),
            loan(int, "mut"),
        ],
        operations: [set(3), lend(4, from, "mut"), write(1, 4), { kind: "return" }],
    });
    assert.deepEqual(check(body(pair, [0, "*", 1])), []);
    assert.deepEqual(check(body(editor, [0, "*", 0, "*"])), []);
    assert.deepEqual(check(body(pair, [2, "*"])), ["ORIGIN02 1 s2"]);
    assert.deepEqual(check(body(pair, 3)), ["ORIGIN02 1 s3"]);
});

test("all loans of an array are one", () => {
    // const xs = [a, b]; b = 1; xs[0];
    const body = changed => ({
        slots: [
            local(int),
            local(int),
            loan(int, "read"),
            loan(int, "read"),
            temporary(loans),
            local(loans),
            temporary(int),
        ],
        operations: [
            set(0),
            set(1),
            lend(2, 0, "read"),
            lend(3, 1, "read"),
            { kind: "array", to: 4, inputs: [2, 3] },
            write(5, 4),
            ...changed,
            copy(6, [5, "#0", "*"]),
        ],
    });
    assert.deepEqual(check(body([])), []);
    assert.deepEqual(check(body([set(1)])), ["LOAN02 7 s5"]);
});

test("a detached read survives replacing a view but a loan of an owned field ends", () => {
    // const q: mut<V> = v; const m: borrow<int32> = q.a; q = new V(a, a); m;
    const body = last => ({
        slots: [
            input(int, "read"),
            input(view),
            loan(view, "mut"),
            local(view, "mut"),
            loan(int, "read"),
            local(int, "read"),
            loan(int, "read"),
            loan(int, "read"),
            temporary(view),
            temporary(int),
        ],
        operations: [
            lend(2, 1, "mut"),
            write(3, 2),
            lend(4, [3, "*", 0, "*"], "read"),
            write(5, 4),
            lend(6, [0, "*"], "read"),
            lend(7, [0, "*"], "read"),
            call(2, [6, 7], 8),
            last,
            copy(9, [5, "*"]),
        ],
    });
    assert.deepEqual(check(body(write([3, "*"], 8))), []);
    assert.deepEqual(check(body(call(0, [8]))), []);
    const own = {
        slots: [
            input(pair),
            loan(pair, "mut"),
            local(pair, "mut"),
            loan(int, "read"),
            local(int, "read"),
            temporary(pair),
            temporary(int),
        ],
        operations: [
            lend(1, 0, "mut"),
            write(2, 1),
            lend(3, [2, "*", 0], "read"),
            write(4, 3),
            call(0, [], 5),
            write([2, "*"], 5),
            copy(6, [4, "*"]),
        ],
    };
    assert.deepEqual(check(own), ["LOAN02 6 s4"]);
});

test("reading a loan field directly or by a call keeps its backing when the view is rebuilt", () => {
    // v = new V(v.a, first(v)). Neither read needs the wrapper after acquisition.
    const body = {
        slots: [input(view), loan(int, "read"), loan(view, "read"), loan(int, "read"), temporary(view)],
        operations: [
            lend(1, [0, 0, "*"], "read"),
            lend(2, 0, "read"),
            call(5, [2], 3),
            call(2, [1, 3], 4),
            write(0, 4),
        ],
    };
    assert.deepEqual(check(body), []);
    assert.deepEqual(lendings(body).finds, []);
});

test("a read derived from a mutable field keeps its exclusive parent", () => {
    // A read of e.n still needs the right in e, which the replacement ends.
    const body = {
        slots: [
            input(editor),
            input(int, "mut"),
            loan(int, "read"),
            local(int, "read"),
            loan(int, "mut"),
            temporary(editor),
            temporary(int),
        ],
        operations: [
            lend(2, [0, 0, "*"], "read"),
            write(3, 2),
            lend(4, [1, "*"], "mut"),
            call(1, [4], 5),
            write(0, 5),
            copy(6, [3, "*"]),
        ],
    };
    assert.deepEqual(check(body), ["LOAN02 5 s3"]);
    assert.deepEqual(lendings(body).finds, [[{ kills: 4, use: "5", root: 3 }]]);
});

test("a movable owner cannot install its own sibling as backing", () => {
    const body = from => ({
        slots: [input(outer), input(int, "mut"), loan(int, "mut"), temporary(editor)],
        operations: [lend(2, from, "mut"), call(1, [2], 3), write([0, 0], 3)],
    });
    const self = body([0, 1]),
        outside = body([1, "*"]);
    assert.deepEqual(check(self), ["LOAN02 2 0"]);
    assert.deepEqual(lendings(self).finds, [[{ sibling: 2 }]]);
    assert.deepEqual(check(outside), []);
    assert.deepEqual(lendings(outside).finds, []);
});

// What a hook or a finish method does with its receiver.
// A body is a closure if it has a number for that.
function group(...bodies) {
    const all = client.createGroup(),
        evidence = client.answersFor(text, types, "");
    bodies.forEach(({ role = "", closure, ...body }, instance) => {
        const id = closure === undefined ? client.instanceAt(20 + instance) : client.closureAt(closure);
        client.include(all, build(client, types, body), id, effects, client.answersFor(text, types, role));
    });
    return findings(client.close(all, evidence));
}
const helper = operations => ({ slots: [input(plain, "mut"), temporary(plain), loan(plain, "mut")], operations });
const replaces = helper([call(0, [], 1), write([0, "*"], 1)]),
    hands = to => helper([lend(2, [0, "*"], "mut"), call(to, [2])]);

test("a hook does not replace its receiver, also not through other functions", () => {
    assert.deepEqual(group({ ...replaces, role: "drop" }), ["DROP03 1 f"]);
    assert.deepEqual(group({ ...hands(21), role: "drop" }, hands(22), replaces), ["DROP03 0 f"]);
    assert.deepEqual(group({ ...hands(21), role: "drop" }, hands(22), hands(21)), []);
    assert.deepEqual(group(hands(21), replaces), []);
    const field = helper([set([0, "*", 0])]);
    assert.deepEqual(group({ ...hands(21), role: "drop" }, field), []);
});

test("a finish method owns its receiver and does not replace it either", () => {
    const body = operations => ({
        slots: [input(plain), temporary(plain), loan(plain, "mut")],
        operations,
        role: "finish",
    });
    assert.deepEqual(group(body([lend(2, 0, "mut"), call(21, [2])]), replaces), ["FINISH03 0 f"]);
    assert.deepEqual(group(body([lend(2, [0, 0], "mut"), call(21, [2])]), hands(22)), []);
});

test("loan queries reject an unclassified result and a capture without a filler", () => {
    const query = operation => {
        const body = build(client, types, {
            slots: [input(int), temporary(int), temporary(arrow)],
            operations: [operation],
        });
        client.checkProducer(body, effects, client.answersFor(text, types, ""));
    };
    assert.throws(() => query(copy(1, 0)), /The loans of this operation are not known/);
    assert.throws(
        () => query({ kind: "close", to: 2, closure: 0, captures: [[0, 0]] }),
        /The slot given away has no operation that filled it/,
    );
});

test("a closure must take its capture from a slot filled by an operation", () => {
    const body = source => ({
        slots: [input(int), temporary(int), temporary(arrow)],
        operations: [copy(1, 0), { kind: "close", to: 2, closure: 0, captures: [[source, 0]] }],
    });
    assert.deepEqual(check(body(1)), []);
    assert.throws(() => check(body(0)), /The slot given away has no operation that filled it/);
});

test("a hook does not replace its receiver through a closure", () => {
    // @drop end(this) { const k = () => { ... }; k(); }
    const close = (closure, called) => ({
        slots: [input(plain, "mut"), loan(plain, "mut"), temporary(numbers), loan(numbers, "read")],
        operations: [lend(1, [0, "*"], "mut"), { kind: "close", to: 2, closure, captures: [[1, [0, "*"]]] }, ...called],
    });
    const inside = (closure, operations) => ({
        closure,
        slots: [{ kind: "capture", type: plain, content: "mut" }, temporary(plain), loan(plain, "mut")],
        operations,
    });
    const stores = inside(0, [call(0, [], 1), write([0, "*"], 1)]),
        gives = inside(0, [lend(2, [0, "*"], "mut"), call(21, [2])]);
    const run = [lend(3, 2, "read"), { kind: "value", callee: 3, known: 0, inputs: [] }];
    assert.deepEqual(group({ ...close(0, run), role: "drop" }, stores), ["DROP03 0 f"]);
    assert.deepEqual(group(stores, { ...close(0, run), role: "drop" }), ["DROP03 0 f"]);
    // It is enough that the closure exists.
    assert.deepEqual(group({ ...close(0, []), role: "drop" }, replaces, gives), ["DROP03 0 f"]);
    assert.deepEqual(group({ ...close(0, run), role: "drop" }, hands(22), gives), []);
    assert.deepEqual(group(close(0, run), stores), []);
});

test("an input of a closure whose body is known is followed too", () => {
    const passes = known => ({
        role: "drop",
        slots: [input(plain, "mut"), input(numbers, "read"), loan(plain, "mut")],
        operations: [lend(2, [0, "*"], "mut"), { kind: "value", callee: 1, known, inputs: [2] }],
    });
    assert.deepEqual(group(passes(0), { ...replaces, closure: 0 }), ["DROP03 0 f"]);
    assert.deepEqual(group({ ...replaces, closure: 0 }, passes(0)), ["DROP03 0 f"]);
    assert.deepEqual(group(passes(0), { ...helper([]), closure: 0 }), []);
    // Nobody knows what another function does with it.
    assert.deepEqual(group(passes(undefined)), ["DROP03 0 f"]);
});

test("an operation without loans still brings them to the handler", () => {
    // let x = 1; const y = 1; const l: int32 = x; x = 1; try { y / y; } catch { one(l); }
    const body = divide => ({
        slots: [local(int), local(int), loan(int, "read"), temporary(int, 1), { kind: "error", type: int, scope: 2 }],
        scopes: 3,
        operations: [
            set(0),
            set(1),
            lend(2, 0, "read"),
            set(0),
            {
                kind: "protect",
                error: 4,
                body: [{ kind: "scope", mark: 1, body: [{ kind: "arithmetic", to: 3, left: 1, right: 1, divide }] }],
                handler: [{ kind: "scope", mark: 2, body: [call(0, [2])] }],
            },
        ],
    });
    assert.deepEqual(check(body(true)), ["ACCESS03 3 2"]);
    assert.deepEqual(check(body(false)), []);
});

test("work for loans is counted", () => {
    const body = () => ({
        slots: [local(int), ...Array.from({ length: 200 }, () => loan(int, "read"))],
        operations: [set(0), ...Array.from({ length: 200 }, (_, i) => lend(i + 1, 0, "read"))],
    });
    assert.deepEqual(check(body()), []);
    assert.equal(check(body(), "", 1000), "stopped");
});

test("the result of a return is needed until the last finalizer has ended", () => {
    // function f(n: mut<int32>): mut<int32> { try { return n; } finally { n = 2; } }
    const scope = (mark, ...body) => ({ kind: "scope", mark, body });
    const region = (last, rest = []) => ({
        slots: [
            input(int, "mut"),
            { kind: "result", type: int, content: "mut" },
            loan(int, "mut", 2),
            { kind: "pending", type: int, scope: 1 },
            loan(int, "mut", 2),
        ],
        scopes: 4,
        loops: 1,
        operations: [
            {
                kind: "loop",
                mark: 0,
                step: [],
                body: [
                    scope(1, {
                        kind: "protect",
                        body: [scope(2, lend(2, [0, "*"], "mut"), write(1, 2), { kind: "return" })],
                        pending: 3,
                        finalizer: [scope(3, ...last)],
                    }),
                ],
            },
            ...rest,
        ],
    });
    assert.deepEqual(check(region([])), []);
    assert.deepEqual(check(region([set([0, "*"])])), ["LOAN02 4 2"]);
    // The result comes from a local loan of the input: const m: mut<P> = p; return m.n;
    const local = last => ({
        slots: [
            input(pair, "mut"),
            { kind: "result", type: int, content: "mut" },
            loan(pair, "mut", 2),
            { kind: "local", type: pair, content: "mut", scope: 2 },
            loan(int, "mut", 2),
            { kind: "pending", type: int, scope: 1 },
        ],
        scopes: 4,
        operations: [
            scope(1, {
                kind: "protect",
                body: [
                    scope(2, lend(2, [0, "*"], "mut"), write(3, 2), lend(4, [3, "*", 0], "mut"), write(1, 4), {
                        kind: "return",
                    }),
                ],
                pending: 5,
                finalizer: [scope(3, ...last)],
            }),
        ],
    });
    assert.deepEqual(
        [[], [set([0, "*", 1])], [set([0, "*", 0])]].map(last => check(local(last))),
        [[], [], ["LOAN02 6 4"]],
    );
    // A break takes the place of the return. The result was needed until then.
    const again = [lend(4, [0, "*"], "mut"), write(1, 4), { kind: "return" }];
    const leaves = (...before) => {
        const body = region([...before, { kind: "break", mark: 0 }], again);
        body.slots[4].scope = 0;
        return check(body);
    };
    assert.deepEqual(leaves(), []);
    assert.deepEqual(leaves(set([0, "*"])), ["LOAN02 4 2"]);
});

test("an edit breaks a stored read on the arm that actually acquired it", () => {
    // Only the yes arm binds v to a. An edit of a on no leaves the read of b valid.
    const arm = conflict => ({
        slots: [
            input(int),
            input(int),
            input(int),
            loan(int, "read"),
            local(int, "read"),
            loan(int, "read"),
            temporary(int),
            temporary(int),
        ],
        operations: [
            copy(6, 2),
            {
                kind: "choose",
                test: 6,
                yes: [lend(5, 0, "read"), write(4, 5), ...(conflict ? [set(0)] : [])],
                no: [lend(3, 1, "read"), write(4, 3), ...(conflict ? [] : [set(0)])],
            },
            copy(7, [4, "*"]),
        ],
    });
    assert.deepEqual(check(arm(false)), []);
    assert.deepEqual(check(arm(true)), ["LOAN02 7 s4"]);
});

test("a result promise cannot expose the hidden cleanup of a captured owner", () => {
    // Both constructors return a value holding input 0. Only the guard has a hook.
    const result = (type, make) => ({
        slots: [
            input(int, "mut"),
            loan(int, "mut"),
            temporary(type),
            temporary(arrow),
            { kind: "result", type: arrow },
        ],
        operations: [
            lend(1, [0, "*"], "mut"),
            call(make, [1], 2),
            { kind: "close", to: 3, closure: 0, captures: [[2, 2]] },
            write(4, 3),
            { kind: "return" },
        ],
    });
    assert.deepEqual(check(result(editor, 1)), []);
    assert.deepEqual(check(result(guard, 3)), ["ORIGIN02 2 s0"]);
});

test("a known closure retaining its input reaches the caller in either body order", () => {
    const caller = {
        slots: [input(numbers, "read"), local(int), loan(int, "read"), temporary(arrow)],
        operations: [
            set(1),
            lend(2, 1, "read"),
            { kind: "close", to: 3, closure: 1, captures: [[2, 1]] },
            { kind: "value", callee: 0, known: 0, inputs: [3] },
        ],
    };
    const keeps = { closure: 0, role: "suspend", slots: [input(arrow)], operations: [{ kind: "start" }] };
    const drops = { closure: 0, slots: [input(arrow)], operations: [] };
    assert.deepEqual(group(caller, keeps), ["ORIGIN02 2 s1"]);
    assert.deepEqual(group(keeps, caller), ["ORIGIN02 2 s1"]);
    assert.deepEqual(group(caller, drops), []);
    assert.deepEqual(group(drops, caller), []);
});
