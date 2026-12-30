import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

// A test in an instance has the answer that typing gives for the same body with the closed types written out. Each program
// here is checked twice. `Y0;` and `N0;` stand in the two branches of the test number 0. In the generic program they are
// calls of functions that exist only if an instance has the call. In the other program they are nothing, and SHAPE01 at a
// test says that its answer is known.
let api;
before(async () => {
    api = await compileClient("test/program/entry/queries.tsonic.ts", { roots: ["src/index.ts"] });
});

const shapes = `import { Copy, Clone, Send } from "lang:capabilities";
import { Sequence } from "lang:sequences";
import { comptime, has } from "lang:comptime";
type A = { a: int32 }; type B = { b: int32 }; type C = { c: int32 }; type D = { a: int32, c: int32 };
function yes<N extends comptime<uint32>>(): void {}
function no<N extends comptime<uint32>>(): void {}
`;

function check(text) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    api.addModule(project, "app", "entry.ts", Buffer.from(text));
    api.addRoot(project, "app", "entry.ts");
    return api.checkSource(project);
}

const found = (result, text) =>
    [...result.diagnostics].map(
        row => `${row.code} ${text.split("\n")[row.site.line]?.slice(row.site.column, row.site.column + 40)}`,
    );

// The answers of the tests of `f` with this type: for each number `yes`, `no`, `open`, or `dead` if nothing gets there.
function generic(body, type, use) {
    const calls = value =>
        shapes + value.replace(/\bY(\d+);/g, "yes<$1>();").replace(/\bN(\d+);/g, "no<$1>();") + "\n" + use(type);
    // An answer already proved by the definition is an error even in a template.
    // Check its exact site and answer. Then write the proved arm directly so
    // the remaining tests still have to specialize and survive verification.
    const original = calls(body);
    const known = [...original.matchAll(/\/\*known\*\/ if \(has<(\w+)>/g)];
    let text = original;
    if (known.length !== 0) {
        const rejected = check(original);
        assert.equal(rejected.assembly, null);
        assert.equal(rejected.limit, null);
        assert.equal(rejected.issue, null);
        assert.deepEqual(
            rejected.diagnostics.map(d => [d.code, d.spelling ?? d.actual, d.site.start, d.site.end]),
            known.map(m => {
                const end = m.index + m[0].length - 1;
                return ["SHAPE01", "Always", end - m[1].length, end];
            }),
        );
        const simpler = body.replace(
            /\/\*known\*\/ if \(has<\w+>\([\w.\[\]]+\)\) \{ Y(\d+); \} else \{ N\1; \}/g,
            "Y$1;",
        );
        assert.ok(!simpler.includes("/*known*/"));
        text = calls(simpler);
    }
    const result = check(text);
    assert.deepEqual(found(result, text), []);
    assert.ok(result.assembly);
    const { program } = result.assembly;
    assert.equal(api.consistent(program), true);
    assert.deepEqual([...new Set(api.idleRows(program))], [0]);
    assert.ok(api.verifyAgain(result.assembly) > 0);
    const live = new Set();
    for (let i = 0; i < api.instanceCount(program); i += 1) {
        live.add(api.instanceText(program, i));
    }
    return numbers(body).map(n =>
        live.has(`yes<${n}>`) ? (live.has(`no<${n}>`) ? "open" : "yes") : live.has(`no<${n}>`) ? "no" : "dead",
    );
}

const numbers = body => [...new Set([...body.matchAll(/\bY(\d+);/g)].map(row => Number(row[1])))].sort((a, b) => a - b);

// What typing says of the same tests. The test number n is the last one before `Yn;`.
function written(body, type) {
    let plain = body.replace(/<T extends [A-Za-z &]+>|<T>(?=\()/g, "").replace(/\bT\b/g, `(${type})`);
    const starts = new Map();
    for (const row of plain.matchAll(/\bY(\d+);/g)) {
        starts.set(Number(row[1]), plain.lastIndexOf("has<", row.index));
    }
    plain = shapes + plain.replace(/\b[YN]\d+;/g, mark => " ".repeat(mark.length));
    const result = check(plain);
    const answers = new Map(),
        others = [];
    for (const row of result.diagnostics) {
        const at = plain.split("\n").slice(0, row.site.line).join("\n").length + 1 + row.site.column - shapes.length;
        if (row.code !== "SHAPE01") {
            others.push(`${row.code} ${plain.slice(at + shapes.length).split("\n")[0]}`);
        }
        for (const [n, start] of starts) {
            if (row.code === "SHAPE01" && at === start + 4) {
                answers.set(n, (row.spelling ?? row.actual) === "Never" ? "no" : "yes");
            }
        }
    }
    assert.deepEqual(others, []);
    return numbers(body).map(n => answers.get(n) ?? "open");
}

const byValue = type => `export function run(x: ${type}, y: ${type}, n: int32): void { f<${type}>(x, y, n); }`;
const groups = [];
const same = (name, body, answers, use = byValue) => groups.push({ name, body, answers, use });
const head = "function f<T extends Copy>(x: T, y: T, n: int32): void {";
const changing = "function f<T extends Copy>(x: mut<T>, y: T, n: int32): void {";
const byChange = type => `export function run(x: mut<${type}>, y: ${type}, n: int32): void { f<${type}>(x, y, n); }`;
const three = "A | B | C",
    four = "A | B | C | D";

same(
    "the same test again",
    `${head} if (has<A>(x)) { Y0; /*known*/ if (has<A>(x)) { Y1; } else { N1; } if (has<B>(x)) { Y2; } else { N2; } } else { N0; if (has<A>(x)) { Y3; } else { N3; } } }`,
    {
        [three]: "open yes no no",
        "A | C": "open yes no no",
        [four]: "open yes no no",
        A: "yes yes no dead",
        B: "no dead dead no",
    },
);
same(
    "what is left behind both sides of ||",
    `${head} if (has<A>(x) || has<B>(x)) { if (has<C>(x)) { Y0; } else { N0; } } else { if (has<C>(x)) { Y1; } else { N1; } } }`,
    { [three]: "no yes", [four]: "open yes", "A | B": "no dead", "B | D": "open dead" },
);
same(
    "both sides of && and a negation",
    `${head} if (!(has<A>(x) && has<C>(x))) { if (has<A>(x)) { Y0; if (has<C>(x)) { Y1; } else { N1; } } else { N0; } } else { /*known*/ if (has<D>(x)) { Y2; } else { N2; } } }`,
    { [three]: "open no dead", [four]: "open no yes" },
);
same(
    "a conditional value",
    `${head} if (n > 0 ? has<A>(x) : has<B>(x)) { if (has<C>(x)) { Y0; } else { N0; } } else { if (has<C>(x)) { Y1; } else { N1; } } }`,
    { [three]: "no open", [four]: "open open" },
);
same(
    "a test that ends the function",
    `${head} if (!has<A>(x)) { return; } if (has<B>(x)) { Y0; } else { N0; } if (has<C>(x)) { Y1; } else { N1; } }`,
    { [three]: "no no", [four]: "no open", B: "dead dead" },
);
same(
    "a join of branches with different shapes",
    `${head} if (has<A>(x)) { if (n > 3) { return; } } else { if (has<C>(x)) { return; } } if (has<C>(x)) { Y0; } else { N0; } if (has<B>(x)) { Y1; } else { N1; } }`,
    { [three]: "no open", [four]: "open open" },
);
same(
    "a new value in one branch",
    `${changing} if (n > 0) { x = y; if (!has<A>(x)) { return; } } else { if (!has<B>(x)) { return; } } if (has<C>(x)) { Y0; } else { N0; } }`,
    { [three]: "no", [four]: "open" },
    byChange,
);
same(
    "a new value between two tests",
    `${changing} if (has<A>(x)) { x = y; if (has<A>(x)) { Y0; } else { N0; } } }`,
    { [three]: "open", A: "yes" },
    byChange,
);
same(
    "a loan for change between two tests",
    `function set<T>(x: mut<T>): void {}
${changing} if (has<A>(x)) { if (has<B>(x)) { Y0; } else { N0; } set(x); if (has<B>(x)) { Y1; } else { N1; } } }`,
    { [three]: "no open" },
    byChange,
);
same(
    "a closure that has the place",
    `${head} let z = x; if (has<A>(z)) { let set = (): void => { z = y; }; set(); if (has<A>(z)) { Y0; } else { N0; } } }`,
    { [three]: "open" },
);
same(
    "a loop whose body gives the place a value",
    `${changing} for (let i: int32 = 0; i < n; i += 1) { if (has<A>(x)) { Y0; } else { N0; } if (!has<B>(x)) { x = y; } } if (has<A>(x)) { Y1; } else { N1; } }`,
    { [three]: "open open" },
    byChange,
);
same(
    "a loop that gives a value only at its end",
    `${changing} if (!has<A>(x)) { return; } for (let i: int32 = 0; i < n; i += 1) { if (has<B>(x)) { Y0; } else { N0; } x = y; if (!has<B>(x)) { return; } } if (has<C>(x)) { Y1; } else { N1; } if (has<A>(x)) { Y2; } else { N2; } }`,
    { [three]: "open no open", [four]: "open open open" },
    byChange,
);
same(
    "a loop without a change",
    `${head} if (!has<A>(x)) { return; } for (let i: int32 = 0; i < n; i += 1) { /*known*/ if (has<A>(x)) { Y0; } else { N0; } if (n > 5) { continue; } if (has<B>(x)) { Y1; } else { N1; } } }`,
    { [three]: "yes no" },
);
same(
    "a loop back edge may strengthen the original fact on either branch",
    `${head} if (!has<A>(x)) { return; } while (n > 0) { if (n > 1) { if (has<B>(x)) { continue; } } else if (has<C>(x)) { continue; } /*known*/ if (has<A>(x)) { Y0; } else { N0; } } if (has<B>(x)) { Y1; } else { N1; } }`,
    { [three]: "yes no", [four]: "yes no" },
);
same(
    "the way out of a loop",
    `${head} while (true) { if (has<A>(x)) { break; } if (n > 1) { return; } } /*known*/ if (has<A>(x)) { Y0; } else { N0; } }`,
    { [three]: "yes", A: "yes" },
);
same(
    "a name of an earlier round",
    `${head} for (let i: int32 = 0; i < n; i += 1) { const z = i > 1 ? x : y; if (has<A>(z)) { Y0; if (has<B>(z)) { Y1; } else { N1; } } else { N0; } } }`,
    { [three]: "open no" },
);
same(
    "an error and its handler",
    `function risk(n: int32): void { if (n > 3) { throw new Error("n"); } }
${changing} if (!has<A>(x)) { return; } try { risk(n); x = y; if (!has<B>(x)) { return; } risk(n); } catch (e) { if (has<A>(x)) { Y0; } else { N0; } if (has<C>(x)) { Y1; } else { N1; } return; } /*known*/ if (has<B>(x)) { Y2; } else { N2; } }`,
    { [three]: "open no yes", [four]: "open open yes" },
    byChange,
);
same(
    "a finalizer that changes the place",
    `function risk(n: int32): void { if (n > 3) { throw new Error("n"); } }
${changing} if (!has<A>(x)) { return; } try { risk(n); /*known*/ if (has<A>(x)) { Y0; } else { N0; } } finally { if (n > 1) { x = y; } } if (has<A>(x)) { Y1; } else { N1; } }`,
    { [three]: "yes open" },
    byChange,
);
same(
    "a finalizer that tests the place",
    `function risk(n: int32): void { if (n > 3) { throw new Error("n"); } }
${head} try { risk(n); if (!has<A>(x)) { return; } } finally { if (has<A>(x)) { Y0; } else { N0; } } /*known*/ if (has<A>(x)) { Y1; } else { N1; } }`,
    { [three]: "open yes" },
);
same(
    "a wait",
    `async function f<T extends Copy & Send>(x: owned<T>, y: owned<T>, n: owned<int32>, w: owned<Task<void>>): Task<void> { const z = x; if (has<A>(z)) { await move(w); /*known*/ if (has<A>(z)) { Y0; } else { N0; } } }`,
    { [three]: "yes" },
    type =>
        `export async function run(x: owned<${type}>, y: owned<${type}>, n: owned<int32>, w: owned<Task<void>>): Task<void> { await f<${type}>(x, y, n, move(w)); }`,
);
same(
    "a value that a sequence gives and one that it takes",
    `function* all<T extends Copy>(x: owned<T>, y: owned<T>): Sequence<T> { yield x; yield y; }
${head} for (const z of all<T>(x, y)) { if (has<A>(z)) { Y0; if (has<B>(z)) { Y1; } else { N1; } } else { N0; } if (has<A>(x)) { Y2; /*known*/ if (has<A>(x)) { Y3; } else { N3; } } else { N2; } } }`,
    { [three]: "open no open yes" },
);
same(
    "a wait of a generator",
    `function* f<T extends Copy>(x: owned<T>, y: owned<T>, n: owned<int32>): Sequence<int32> { const z = x; if (has<A>(z)) { yield 1; /*known*/ if (has<A>(z)) { Y0; } else { N0; } } }`,
    { [three]: "yes" },
    type => `export function run(x: ${type}, y: ${type}, n: int32): void { for (const i of f<${type}>(x, y, n)) {} }`,
);
same("a name for the answer", `${head} const p = has<A>(x); if (p) { if (has<A>(x)) { Y0; } else { N0; } } }`, {
    [three]: "open",
});
same(
    "a field and its record",
    `function f<T extends Copy>(x: mut<{ v: T, w: T }>, y: T, n: int32): void {
if (has<A>(x.v)) { if (has<A>(x.w)) { Y0; } else { N0; } x.w = y; /*known*/ if (has<A>(x.v)) { Y1; } else { N1; } x = { v: y, w: y }; if (has<A>(x.v)) { Y2; } else { N2; } } }`,
    { [three]: "open yes open" },
    type =>
        `export function run(x: mut<{ v: ${type}, w: ${type} }>, y: ${type}, n: int32): void { f<${type}>(x, y, n); }`,
);
same(
    "elements with a known and an unknown index",
    `function f<T extends Copy>(x: mut<T[3]>, y: T, i: uint32): void {
if (has<A>(x[0]) && has<A>(x[1])) { x[1] = y; /*known*/ if (has<A>(x[0])) { Y0; } else { N0; } if (has<A>(x[1])) { Y1; } else { N1; } x[i] = y; if (has<A>(x[0])) { Y2; } else { N2; } }
if (has<A>(x[i])) { if (has<A>(x[i])) { Y3; } else { N3; } } }`,
    { [three]: "yes open open open" },
    type =>
        `export function run(x: mut<${type.includes("|") ? `(${type})` : type}[3]>, y: ${type}, i: uint32): void { f<${type}>(x, y, i); }`,
);
same(
    "a loan with a name of its own",
    `${changing} if (has<A>(x)) { const p: borrow<T> = x; if (has<A>(p)) { Y0; /*known*/ if (has<A>(p)) { Y1; } else { N1; } /*known*/ if (has<A>(x)) { Y2; } else { N2; } } else { N0; } } }`,
    { [three]: "open yes yes" },
    byChange,
);
same(
    "the null of the declared type",
    `function f<T extends Copy>(x: T | null, y: T, n: int32): void { if (x === null) { return; } if (has<A>(x)) { Y0; } else { N0; } if (has<B>(x) || has<A>(x)) { if (has<C>(x)) { Y1; } else { N1; } } }`,
    { [three]: "open no", A: "yes no" },
);

same(
    "a value that is moved away and a new one",
    `function f<T extends Clone>(x: owned<T>, y: owned<T>, n: int32): void { let z = move(x); if (has<A>(z)) { const gone = move(z); z = move(y); if (has<A>(z)) { Y0; } else { N0; } } }`,
    { [three]: "open" },
    type =>
        `export function run(x: owned<${type}>, y: owned<${type}>, n: int32): void { f<${type}>(move(x), move(y), n); }`,
);
same(
    "a switch and a test behind it",
    `${head} switch (x) { case has<A>: if (has<C>(x)) { Y0; } else { N0; } case has<B>: return; default: if (has<A>(x)) { Y1; } else { N1; } } if (has<B>(x)) { Y2; } else { N2; } }`,
    { [three]: "no no no", [four]: "open no no" },
);
same(
    "a change through another name of an object",
    `/** @reference */ class Cell<U extends Copy> { v: U; constructor(v: U) { this.v = v; } set(this: mut<this>, v: U): void { this.v = v; } }
function f<T extends Copy>(x: mut<Cell<T>>, y: T, n: int32): void { if (has<A>(x.v)) { /*known*/ if (has<A>(x.v)) { Y0; } else { N0; } x.set(y); if (has<A>(x.v)) { Y1; } else { N1; } } }`,
    { [three]: "yes open" },
    type => `export function run(x: mut<Cell<${type}>>, y: ${type}, n: int32): void { f<${type}>(x, y, n); }`,
);

same(
    "the value of another place",
    `${changing} if (has<A>(y)) { x = y; if (has<A>(x)) { Y0; } else { N0; } } else { x = y; if (has<A>(x)) { Y1; } else { N1; } if (has<B>(x)) { Y2; } else { N2; } } }`,
    { [three]: "yes no open", [four]: "yes no open" },
    byChange,
);
same(
    "a new name for a value",
    `${head} if (!has<A>(y)) { return; } const z = y; if (has<B>(z)) { Y0; } else { N0; } const w = z; if (has<A>(w)) { Y1; } else { N1; } }`,
    { [three]: "no yes", [four]: "no yes" },
);
same(
    "a value that is moved into a place",
    `function f<T extends Clone>(x: owned<T>, y: owned<T>, n: int32): void { let z = move(x); if (has<A>(y)) { z = move(y); if (has<C>(z)) { Y0; } else { N0; } } }`,
    { [three]: "no", [four]: "open" },
    type =>
        `export function run(x: owned<${type}>, y: owned<${type}>, n: int32): void { f<${type}>(move(x), move(y), n); }`,
);
same(
    "a choice between two values",
    `${changing} if (!has<A>(y)) { return; } if (has<C>(x)) { return; } const z = x; x = n > 0 ? y : z; if (has<C>(x)) { Y0; } else { N0; } if (has<B>(x)) { Y1; } else { N1; } x = n > 1 ? y : y; if (has<B>(x)) { Y2; } else { N2; } }`,
    { [three]: "no open no", [four]: "open open no" },
    byChange,
);
same(
    "a value for a field and for an element",
    `function f<T extends Copy>(x: mut<{ v: T, w: T[2] }>, y: T, n: int32): void { if (!has<A>(y)) { return; } x.v = y; if (has<B>(x.v)) { Y0; } else { N0; } x.w[1] = y; if (has<B>(x.w[1])) { Y1; } else { N1; } if (has<B>(x.w[0])) { Y2; } else { N2; } const u = x.v; if (has<A>(u)) { Y3; } else { N3; } }`,
    { [three]: "no no open yes" },
    type =>
        `export function run(x: mut<{ v: ${type}, w: (${type})[2] }>, y: ${type}, n: int32): void { f<${type}>(x, y, n); }`,
);
same(
    "a value for a larger union",
    `function f<T extends Copy>(x: mut<T | null>, y: T, n: int32): void { if (!has<A>(y)) { return; } x = y; if (x === null) { return; } if (has<B>(x)) { Y0; } else { N0; } }`,
    { [three]: "no" },
    type => `export function run(x: mut<${type} | null>, y: ${type}, n: int32): void { f<${type}>(x, y, n); }`,
);
same(
    "a value that a loop passes on",
    `${head} let z = x; let w = y; if (!has<A>(x)) { return; } for (let i: int32 = 0; i < n; i += 1) { if (has<A>(z)) { Y0; } else { N0; } z = w; w = x; } if (has<A>(w)) { Y1; } else { N1; } }`,
    { [three]: "open open" },
);

const byElement = type =>
    `export function run(x: mut<${type.includes("|") ? `(${type})` : type}[]>, y: ${type}, i: uint32): void { f<${type}>(x, y, i); }`;
same(
    "an element and its neighbours",
    `function f<T extends Copy>(x: mut<T[]>, y: T, i: uint32): void {
if (has<A>(x[0])) { if (has<C>(x[0])) { Y0; } else { N0; } if (has<C>(x[1])) { Y1; } else { N1; } if (has<C>(x[i])) { Y2; } else { N2; } x[0] = y; if (has<C>(x[0])) { Y3; } else { N3; } }
const p: borrow<T> = x[1]; if (has<A>(x[1])) { if (has<C>(p)) { Y4; } else { N4; } } }`,
    { [three]: "no open open open open" },
    byElement,
);
same(
    "a name that gets its value later",
    `${head} if (!has<A>(y)) { return; } let p: T; p = y; if (has<C>(p)) { Y0; } else { N0; } }`,
    { [three]: "no", [four]: "open" },
);

// The ways of a value in which an instance knows more than typing: see part 5. The corpus runs these programs with each member.
const more = [
    [
        "a constant with a written type",
        `if (!has<A>(y)) { return; } const z: T = y; if (has<B>(z)) { Y0; } else { N0; }`,
        "no",
        "open",
    ],
    [
        "a variable with a written type",
        `if (!has<A>(y)) { return; } let z: T = y; if (has<B>(z)) { Y0; } else { N0; }`,
        "no",
        "open",
    ],
    [
        "a choice with the type of its place",
        `if (!has<A>(y) || !has<B>(x)) { return; } let z: T; z = n > 0 ? x : y; if (has<C>(z)) { Y0; } else { N0; }`,
        "no",
        "open",
    ],
    [
        "the same choice as two writes",
        `if (!has<A>(y) || !has<B>(x)) { return; } let z: T; if (n > 0) { z = x; } else { z = y; } if (has<C>(z)) { Y0; } else { N0; }`,
        "no",
        "no",
    ],
    [
        "a later write of such a value",
        `if (!has<A>(y)) { return; } const z: T = y; let w: T; w = z; if (has<B>(w)) { Y0; } else { N0; }`,
        "no",
        "open",
    ],
];
for (const [name, body, inside, typed] of more) {
    test(`known only in an instance: ${name}`, () => {
        assert.deepEqual(
            [generic(`${head} ${body} }`, three, byValue), written(`${head} ${body} }`, three)],
            [[inside], [typed]],
        );
    });
}

for (const { name, body, answers, use } of groups) {
    test(name, () => {
        for (const [type, expected] of Object.entries(answers)) {
            const inside = generic(body, type, use);
            assert.equal(inside.join(" "), expected, type);
            const concrete = written(body, type);
            // Nothing gets to a dead test, so an instance does not have it.
            assert.equal(
                inside.map((answer, i) => (answer === "dead" ? "dead" : concrete[i])).join(" "),
                expected,
                `${type} written out`,
            );
        }
    });
}

test("specializing both switch labels keeps the retained predicate after its truth installation is gone", () => {
    const text = `function label<T extends int32 | float64>(x: T): string {
        switch (x) { case is<int32>: return "i"; case is<float64>: return "f"; }
    }
    export function run(): string { return label(1.5) + label(int32(1)); }`;
    const result = check(text);
    assert.deepEqual(found(result, text), []);
    assert.ok(result.assembly);
    assert.equal(api.consistent(result.assembly.program), true);
    assert.ok(api.verifyAgain(result.assembly) > 0);
});
