import assert from "node:assert/strict";
import { before, test } from "node:test";
import { bodyClient, compileEntries, readBody } from "../bodies.mjs";
import { frameSource, withCaseDriver } from "../entry/executor.mjs";

// Which operand waits in a home. One small program for each reason, and beside it the same form without that reason.

let api;
before(async () => {
    api = await bodyClient(["test/program/bodies/variants.tsonic.ts"]);
});

const shared = `
const limit: int32 = 5;
class Box {
    count: int32;
    constructor(count: int32) { this.count = count; }
    add(this: mut<Box>): int32 { this.count += 1; return this.count; }
}
const corner = new Box(7);
function pair(x: int32, y: int32): int32 { return x - y; }
function next(): int32 { return 3; }
function at(): uint32 { return 1; }
function failing(x: int32): int32 { if (x > 2) { throw new Error("too large"); } return x; }
function odd(x: int32): boolean { return x % 2 !== 0; }
function present(x: string | null): boolean { return x !== null; }
function count(x: int32 | null): int32 { return x ?? 0; }
function pin(x: int32): borrow<int32, x> { return x; }
async function later(x: int32): Task<int32> { return x; }
`;

function bodyOf(text) {
    const driver = (client, project) => withCaseDriver(client, frameSource).installCaseDriver(project);
    return readBody(
        api,
        compileEntries(api, `${shared}\nexport ${text}`, text.startsWith("async") ? driver : null)("run"),
    );
}

function inputs(text, count) {
    const calls = bodyOf(text)
        .named("call")
        .filter(row => row.value.inputs.length === count);
    assert.equal(calls.length, 1, text);
    return calls[0].value.inputs.map(use => use.save !== null);
}

// The result of `pin` lends the sum, so the sum needs a place until `pair` has read it. A choice has no single producer.
for (const [name, text, expected] of [
    ["a steady field", "function run(): int32 { const x = new Box(1); return pair(x.count, next()); }", [false, false]],
    ["a module constant", "function run(): int32 { return pair(limit, next()); }", [false, false]],
    ["a field of a module constant", "function run(): int32 { return pair(corner.count, next()); }", [false, false]],
    ["a lent module constant", "function run(): boolean { return odd(limit); }", [false]],
    ["a changed field", "function run(): int32 { let x = new Box(1); return pair(x.count, x.add()); }", [true, false]],
    ["a literal", "function run(): int32 { let x = new Box(1); return pair(5, x.add()); }", [false, false]],
    [
        "steady sums",
        "function run(): int32 { const x = new Box(1); return pair(x.count + 1, next()); }",
        [false, false],
    ],
    [
        "changed sums",
        "function run(): int32 { let x = new Box(1); return pair(x.count + 1, x.add()); }",
        [false, false],
    ],
    ["an absent value", "function run(): boolean { return present(null); }", [false]],
    ["a text that becomes an optional one", "function run(): boolean { return present('a'); }", [false]],
    ["a number that becomes an optional one", "function run(): int32 { return count(5); }", [false]],
    ["a result that becomes an optional one", "function run(): int32 { return count(next()); }", [false]],
    [
        "a converted value whose loan comes back",
        "function run(): int32 { return back(5) ?? 1; } function back(x: int32 | null): borrow<int32 | null, x> { return x; }",
        [true],
    ],
    [
        "a converted value and a later operand in order",
        "function run(): int32 { return two(next(), next()); } function two(x: int32 | null, y: int32): int32 { return (x ?? 0) - y; }",
        [false, false],
    ],
    [
        "a loan of a local",
        "function run(): int32 { let x = new Box(1); return grow(x, failing(1)); } function grow(b: mut<Box>, n: int32): int32 { return b.add() + n; }",
        [false, false],
    ],
    [
        "a loan through an input",
        "function run(x: mut<Box>): int32 { return grow(x, failing(1)); } function grow(b: mut<Box>, n: int32): int32 { return b.add() + n; }",
        [false, false],
    ],
    [
        "a loan of a field",
        "function run(x: mut<Pair>): int32 { return grow(x.left, failing(1)); } class Pair { left: Box; constructor() { this.left = new Box(1); } } function grow(b: mut<Box>, n: int32): int32 { return b.add() + n; }",
        [false, false],
    ],
    [
        "a loan of an element",
        "function run(x: mut<Box[]>): int32 { return grow(x[at()], failing(1)); } function grow(b: mut<Box>, n: int32): int32 { return b.add() + n; }",
        [true, false],
    ],
    ["two calls", "function run(): int32 { return pair(next(), failing(4)); }", [false, false]],
    [
        "a new value that becomes a union before another new value",
        "function run(): int32 { return record(new Push(next()), new Pop(failing(4))); } class Push { n: int32; constructor(n: int32) { this.n = n; } } class Pop { n: int32; constructor(n: int32) { this.n = n; } } function record(a: owned<Push | Pop>, b: owned<Push | Pop>): int32 { return is<Push>(a) ? 1 : 2; }",
        [false, false],
    ],
    [
        "a field that becomes an optional before its owner changes",
        "function run(): int32 { let x = new Box(1); return chosen(x.count, x.add()); } function chosen(a: int32 | null, b: int32): int32 { return (a ?? 0) - b; }",
        [true, false],
    ],
    ["a later index", "function run(): int32 { const a = [1, 2]; return pair(next(), a[at()]); }", [true, false]],
    [
        "a steady value before an index",
        "function run(): int32 { const a = [1, 2]; return pair(7, a[at()]); }",
        [false, false],
    ],
    ["a lent literal", "function run(): boolean { return odd(5); }", [false]],
    ["a lent sum", "function run(n: int32): boolean { return odd(n + 1); }", [false]],
    [
        "a result that lends its input",
        "function run(n: int32): int32 { return pair(pin(n + 1), next()); }",
        [true, false],
    ],
    [
        "a read input before a choice",
        "function run(n: int32, b: boolean): int32 { return pair(n, b ? failing(1) : 2); }",
        [false, true],
    ],
    [
        "a field of a read input before a choice",
        "function run(x: Box, b: boolean): int32 { return pair(x.count, b ? failing(1) : 2); }",
        [false, true],
    ],
    [
        "a field of a changing input before a choice",
        "function run(x: mut<Box>, b: boolean): int32 { return pair(x.count, b ? x.add() : 2); }",
        [true, true],
    ],
    [
        "a call before a choice",
        "function run(b: boolean): int32 { return pair(next(), b ? failing(1) : 2); }",
        [true, true],
    ],
]) {
    test(name, () => assert.deepEqual(inputs(text, expected.length), expected));
}

// The old value of `n += next()` stands in the computation unless something between the two can change `n`.
for (const [name, text, expected] of [
    ["an update by a call", "function run(): int32 { let n = 1; n += next(); return n; }", false],
    [
        "an update across a wait",
        "async function run(): Task<int32> { let n = 1; n += await later(2); return n; }",
        true,
    ],
]) {
    test(name, () => assert.equal(bodyOf(text).named("update")[0].value.saved !== null, expected));
}

// Evaluated only at the use, after the wait or the second call.
for (const [name, text, expected] of [
    ["the last read of a number", "function run(n: int32): int32 { return pair(n, next()); }", [false, false]],
    [
        "a comparison before its text is given away",
        "function run(): int32 { const s = word(); return chosen(s === 'abc', eat(move(s))); } function word(): string { return 'abc'; } function chosen(a: boolean, b: int32): int32 { return a ? b : 0; } function eat(s: owned<string>): int32 { return 1; }",
        [false, false],
    ],
    [
        "a comparison before its text is given away in front of a choice",
        "function run(b: boolean): int32 { const s = word(); return chosen(s === 'abc', eat(move(s)), b ? failing(1) : 2); } function word(): string { return 'abc'; } function chosen(a: boolean, b: int32, c: int32): int32 { return a ? b : c; } function eat(s: owned<string>): int32 { return 1; }",
        [true, true, true],
    ],
    [
        "the last read of an object",
        "function run(): int32 { const a = new Name('x'); return both(a, next()); } class Name { text: string; constructor(t: string) { this.text = t; } } function both(a: Name, b: int32): int32 { return b; }",
        [false, false],
    ],
]) {
    test(name, () => assert.deepEqual(inputs(text, expected.length), expected));
}

// An element selected by the variable itself needs no copy of the index while the variable keeps its value.
for (const [name, text, expected] of [
    [
        "an index that changes after the access",
        "function run(a: int32[], n: uint32): int32 { let total = 0; let i: uint32 = 0; while (i < n) { total += a[i]; i += 1; } return total; }",
        false,
    ],
    [
        "an index that changes after a loan has ended",
        "function run(a: mut<Box[]>, n: uint32): void { let i: uint32 = 0; while (i < n) { let box: mut<Box> = a[i]; box.add(); i += 1; } }",
        false,
    ],
    [
        "an index that changes while a loan uses it",
        "function run(a: mut<Box[]>): int32 { let i: uint32 = 1; let box: mut<Box> = a[i]; i = 0; return box.add(); }",
        true,
    ],
    [
        "an index that changes in one branch while a loan uses it",
        "function run(a: mut<Box[]>, b: boolean): int32 { let i: uint32 = 1; let box: mut<Box> = a[i]; if (b) { i = 0; } return box.add(); }",
        true,
    ],
    [
        "an index that changes in a later operand",
        "function run(a: int32[]): int32 { let i: uint32 = 1; return pair(a[i], moved(i)); } function moved(i: mut<uint32>): int32 { i = 0; return 1; }",
        false,
    ],
]) {
    test(name, () => {
        const body = bodyOf(text);
        const saves = body
            .named("projection")
            .filter(row => api.variantPart(row.value.part) === "Element")
            .map(row => row.value.part.value.selector.save !== null);
        assert.ok(saves.length !== 0);
        assert.deepEqual(
            saves,
            saves.map(() => expected),
        );
    });
}
