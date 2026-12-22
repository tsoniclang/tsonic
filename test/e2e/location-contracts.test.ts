import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

function refusal(label: string, source: string, expected: string, near: string) {
    test(label, () => {
        const result = check(source + good);
        assert.equal(result.kind(), Rejected, source);
        assert.throws(() => result.program());
        const first = result.diagnostics().at(0);
        const start = source.lastIndexOf(near);
        assert.ok(start >= 0, near);
        assert.equal(first.code(), expected, source.slice(first.span().start(), first.span().end()));
        assert.ok(first.span().start() >= start && first.span().start() <= start + near.length,
            source.slice(first.span().start(), first.span().end()) + " at " + first.span().start() + " expected " + near);
    });
}

const update = `
function clear(v: mut<int32 | null>): void { v = null; }
function inc(v: mut<int32>): void { v += 1; }
function edit(v: mut<int32>): mut<int32> { return v; }
`;

test("the same optional parameter supplies a proven payload and then its entire slot", () => {
    const source = update + `function update(v: mut<int32 | null>): void {
        if (v !== null) inc(v);
        clear(v);
    }`;
    const result = check(source + good);
    assert.equal(result.kind(), Accepted);
    const { unit, use } = observe(result.program());
    const nodes = unit.nodes();
    const places: string[] = [];
    for (let i = 0; i < nodes.count(); i += 1) {
        const ref = nodes.at(i);
        const span = unit.node(ref).value().span();
        const text = source.slice(span.start(), span.end());
        if (text === "inc(v)" || text === "clear(v)") places.push(use(ref).argumentPlace(0));
    }
    assert.deepEqual(places, ["Payload", "Whole"]);
});

refusal("a plain scalar is not an optional slot", update +
    "function f(x: mut<int32>): void { clear(x); }", "ACCESS02", "clear(x)");
refusal("a payload update requires a current proof", update +
    "function f(x: mut<int32 | null>): void { inc(x); }", "CALL03", "inc(x)");
// The interfering operation ends the loan. A diagnostic becomes necessary
// at the next use of that loan, since an unused grant can end early.
refusal("a returned payload grant prevents a whole-slot switch until its last use", update +
    `function f(x: mut<int32 | null>): void {
        if (x === null) return;
        let child: mut<int32> = edit(x);
        clear(x);
        inc(child);
    }`, "LOAN02", "inc(child)");
refusal("a live reborrow suspends its parent", update +
    `function f(x: mut<int32>): void {
        let parent: mut<int32> = edit(x);
        let child: mut<int32> = edit(parent);
        inc(parent);
        inc(child);
    }`, "LOAN02", "inc(child)");
refusal("two inputs cannot silently choose a mutable result origin",
    "function f(a: mut<int32>, b: mut<int32>): mut<int32> { return a; }", "ORIGIN01", "mut<int32> {");
refusal("a read input cannot supply a writable result",
    "function f(a: int32): mut<int32, a> { return a; }", "ORIGIN01", "mut<int32, a>");
refusal("the named backup is not permission to return another input",
    "function f(a: mut<int32>, b: mut<int32>): mut<int32, a> { return b; }", "ORIGIN02", "return b");
refusal("a pending result keeps its backing live through finally",
    "function f(a: mut<int32>): mut<int32> { try { return a; } finally { a = 0; } }", "LOAN02", "a = 0");
refusal("an exclusive capture cannot be erased into a read-call promise",
    "function read(f: () => void): void { f(); } function bad(): void { let x = 0; read(() => { x += 1; }); }",
    "ARROW02", "read(() => { x += 1; })");
refusal("a returned reader cannot borrow a local",
    "function bad(a: int32): () => int32 { const x = a; return () => x; }", "ORIGIN02", "return () => x");
refusal("a bad unchosen operand is still checked",
    "function bad(): boolean { return false && missing(); }", "BIND04", "missing()");
refusal("string coercion is not implicit",
    'function bad(n: int32): string { return "x" + n; }', "BODY03", '"x" + n');

const views = `
class View {
    x: borrow<int32, source>;
    constructor(source: int32) { this.x = source; }
}
class Stereo {
    left: borrow<int32, a>;
    right: borrow<int32, b>;
    constructor(a: int32, b: int32) { this.left = a; this.right = b; }
}
function identity(v: mut<View>): mut<View> { return v; }
`;

test("a fully initialized view can move through a wrapper and keep separate result providers", () => {
    const text = views + `
        class Wrap {
            part: View;
            constructor(v: owned<View>) { this.part = move(v); }
        }
        function wrap(x: int32): Wrap { const item = new View(x); return new Wrap(move(item)); }
        function pair(a: int32, b: int32): origins<Stereo, { left: a; right: b }> {
            return new Stereo(a, b);
        }
    `;
    const result = check(text + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { item, use } = observe(program);
    const pair = program.type(use(item(5)).callableType()).value();
    assert.equal(pair.originCount(), 2);
    assert.equal(pair.originParameter(0), 0);
    assert.equal(pair.originParameter(1), 1);
    assert.equal(program.declaration(pair.originField(0, 0)).value().name(), "left");
    assert.equal(program.declaration(pair.originField(1, 0)).value().name(), "right");
});

refusal("two same-type providers cannot be reversed", views +
    `function pair(a: int32, b: int32): origins<Stereo, { left: a; right: b }> {
        return new Stereo(b, a);
    }`, "ORIGIN02", "return new Stereo(b, a)");
refusal("an origin map cannot name a field outside the result", views +
    "function pair(a: int32, b: int32): origins<Stereo, { left: a; missing: b }> { return new Stereo(a, b); }",
    "ORIGIN01", "origins<Stereo, { left: a; missing: b }>");
for (const indirect of [true, false]) {
    const target = indirect ? "identity(v)" : "v";
    const setup = indirect ? "let dest: mut<View> = identity(v);" : "";
    const assignment = (indirect ? "dest" : "v") + " = new View(local)";
    refusal("shorter-lived backing cannot replace caller storage through " + target, views +
        `function replace(v: mut<View>, n: int32): void {
            let local: int32 = 41;
            ${setup}
            ${assignment};
            const failure = 1 / n;
        }`, "ORIGIN02", assignment);
}
