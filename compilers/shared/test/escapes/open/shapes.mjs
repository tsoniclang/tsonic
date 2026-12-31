// More generic functions of the kind of `open-ways.mjs`, one by one: what the error of a type parameter passes on the way to a
// handler. Constructors, results that wait, functions, methods, arrows, sequences, tasks, unions and loans. What stands in ‹ › is
// there in the generic text only. The twin has the types of the instance in its place.
import { head } from "./ways.mjs";

// `HOLD` is what can fail. The function has `n`, `us: mut<T[]>`, `t: mut<T>`, `kept`, `others` and `maybes` for values of X,
// and owns `a`, `b`, `c` and `d` of X.
const both = "‹<T extends Clone, X extends Clone>›",
    given = "‹<T, X>›";
const shapes = [
    {
        name: "field set after the error",
        more: [
            `class Two${both} { a: ‹origins<›X‹, a | c>›; constructor(a: owned<X>, c: owned<X>, us: mut<T[]>) { try { us.clear(); this.a = move(a); } catch { this.a = move(c); } } }`,
        ],
        body: `const two = new Two${given}(move(a), move(b), us); n += 1;`,
    },
    {
        name: "field after the error",
        more: [
            `class Late${both} { a: ‹origins<›X‹, a>›; b: ‹origins<›X‹, b>›; constructor(a: owned<X>, b: owned<X>, us: mut<T[]>) { this.a = move(a); us.clear(); this.b = move(b); } }`,
        ],
        body: `const late = new Late${given}(move(a), move(b), us); n += 1;`,
    },
    {
        name: "field replaced in a constructor",
        more: [
            `class Again${both} { a: ‹origins<›X‹, a | c>›; constructor(a: owned<X>, c: owned<X>, us: mut<T[]>) { this.a = move(a); try { us.clear(); } catch { this.a = move(c); } } }`,
        ],
        body: `let again = new Again${given}(move(a), move(b), us); again = new Again${given}(move(c), move(d), us);`,
    },
    {
        name: "result that waits",
        more: [
            `function wait${both}(a: owned<X>, us: mut<T[]>): ‹origins<›X‹, a>› { try { return move(a); } finally { us.clear(); } }`,
        ],
        body: `kept.push(wait${given}(move(a), us));`,
    },
    {
        name: "result that waits in a handler",
        more: [
            `function wait${both}(a: owned<X>, us: mut<T[]>): ‹origins<›X‹, a>› { try { return move(a); } finally { us.clear(); } }`,
        ],
        body: `try { kept.push(wait${given}(move(a), us)); } catch { kept.push(move(b)); }`,
    },
    {
        name: "result that fails in a finalizer",
        more: [
            `function other${both}(a: owned<X>, us: mut<T[]>): ‹origins<›X‹, a>› { try { return move(a); } finally { try { us.clear(); } catch { throw new Error("end"); } } }`,
        ],
        body: `kept.push(other${given}(move(a), us));`,
    },
    {
        name: "result that nobody wants",
        more: [
            `function wait${both}(a: owned<X>, us: mut<T[]>): ‹origins<›X‹, a>› { try { return move(a); } finally { us.clear(); } }`,
        ],
        body: `try { wait${given}(move(a), us); } catch { n += 2; }`,
    },
    {
        name: "result kept by a local",
        body: "try { const p = move(a); try { return 4; } finally { HOLD } } catch { kept.push(move(b)); }",
    },
    {
        name: "function that loses it",
        more: ["function lose‹<X extends Clone>›(a: owned<X>): void { }"],
        body: "try { HOLD lose‹<X>›(move(a)); } catch { lose‹<X>›(move(b)); }",
    },
    {
        name: "function that fails",
        more: ["function clear‹<T extends Clone>›(us: mut<T[]>): void { us.clear(); }"],
        body: "try { clear‹<T>›(us); kept.push(move(a)); } catch { kept.push(move(b)); }",
    },
    {
        name: "function that fails and owns",
        more: [`function hold${both}(us: mut<T[]>, a: owned<X>): void { us.clear(); }`],
        body: `try { hold${given}(us, move(a)); } catch { kept.push(move(b)); }`,
    },
    {
        name: "recursion",
        more: [
            `function down${both}(n: int32, us: mut<T[]>, a: owned<X>): ‹origins<›X‹, a>› { if (n === 0) { us.clear(); return move(a); } return down${given}(n - 1, us, move(a)); }`,
        ],
        body: `try { kept.push(down${given}(3, us, move(a))); } catch { kept.push(move(b)); }`,
    },
    {
        name: "circle with a handler",
        more: [
            `function even${both}(n: int32, us: mut<T[]>, a: owned<X>): int32 { try { if (n === 0) us.clear(); else return odd${given}(n - 1, us, move(a)); } catch { return n; } return n + 5; }`,
            `function odd${both}(n: int32, us: mut<T[]>, a: owned<X>): int32 { return even${given}(n - 1, us, move(a)); }`,
        ],
        body: `n = even${given}(4, us, move(a));`,
    },
    {
        name: "finished after the error",
        body: "const w = new Work<X>(move(a)); try { HOLD } catch { move(w).done(); return 3; } move(w).done();",
    },
    {
        name: "finished without the error",
        body: "const w = new Work<X>(move(a)); try { HOLD } catch { move(w).done(); return 3; } kept.push(move(b)); move(w).done();",
    },
    {
        name: "finished in a finalizer",
        body: "const w = new Work<X>(move(a)); try { HOLD } finally { move(w).done(); }",
    },
    {
        name: "method",
        more: [
            `class Does { n: int32; constructor() { this.n = 0; } go${both}(us: mut<T[]>, a: owned<X>, kept: mut<X[]>): void { try { us.clear(); } catch { kept.push(move(a)); } } }`,
        ],
        body: `const does = new Does(); does.go${given}(us, move(a), kept);`,
    },
    {
        name: "method of a generic class",
        more: [
            "class Pool‹<X extends Clone>› { all: X[]; constructor() { this.all = []; } put(this: mut<Pool‹<X>›>, a: owned<X>): void { this.all.push(move(a)); } empty(this: mut<Pool‹<X>›>): void { this.all.clear(); } }",
        ],
        body: "let pool = new Pool‹<X>›(); pool.put(move(a)); try { pool.empty(); } catch { pool.put(move(b)); } pool.put(move(c));",
    },
    {
        name: "arrow",
        body: "const f = (us: mut<T[]>): void => { us.clear(); }; try { f(us); } catch { kept.push(move(a)); return 3; }",
    },
    {
        name: "arrow that catches",
        body: "const f = (us: mut<T[]>): int32 => { try { us.clear(); } catch { return 1; } return 2; }; n += f(us); kept.push(move(a));",
    },
    {
        name: "arrow that owns",
        more: ["function look‹<X extends Clone>›(a: X): int32 { return 1; }"],
        body: "{ const f = move((): int32 => look‹<X>›(a)); n += f(); HOLD } kept.push(move(b));",
    },
    {
        name: "arrow that owns and is lost",
        more: ["function look‹<X extends Clone>›(a: X): int32 { return 1; }"],
        body: "try { const f = move((): int32 => look‹<X>›(a)); } catch { kept.push(move(b)); } HOLD",
    },
    {
        name: "function that gets an arrow",
        more: ["function pass‹<T extends Clone>›(us: mut<T[]>, f: (us: mut<T[]>) => void): void { f(us); }"],
        body: "try { pass‹<T>›(us, (us: mut<T[]>): void => { us.clear(); }); } catch { kept.push(move(a)); }",
    },
    {
        name: "sequence",
        more: ["function* one‹<X extends Clone>›(a: owned<X>): Sequence<int32> { yield 1; yield 2; }"],
        body: "for (const i of one‹<X>›(move(a))) { HOLD n += i; }",
    },
    {
        name: "sequence that is left",
        more: ["function* one‹<X extends Clone>›(a: owned<X>): Sequence<int32> { yield 1; yield 2; }"],
        body: "for (const i of one‹<X>›(move(a))) { try { HOLD } catch { break; } n += i; } kept.push(move(b));",
    },
    {
        name: "sequence that fails",
        more: [`function* gone${both}(us: owned<T[]>, a: owned<X>): Sequence<int32> { yield 1; us.clear(); yield 2; }`],
        owned: true,
        body: `try { for (const i of gone${given}(move(own), move(a))) n += i; } catch { kept.push(move(b)); }`,
    },
    {
        name: "sequence closed in a finalizer",
        more: [
            `function* gone${both}(us: owned<T[]>, a: owned<X>): Sequence<int32> { try { yield 1; } finally { us.clear(); } }`,
        ],
        owned: true,
        body: `try { for (const i of gone${given}(move(own), move(a))) { break; } } catch { kept.push(move(b)); }`,
    },
    {
        name: "items of a sequence",
        more: [
            `function* items${both}(us: owned<T[]>, a: owned<X>, b: owned<X>): Sequence<X> { yield move(a); us.clear(); yield move(b); }`,
        ],
        owned: true,
        body: `try { for (const x of items${given}(move(own), move(a), move(b))) { kept.push(move(x)); } } catch { kept.push(move(c)); }`,
    },
    {
        name: "task that is closed",
        more: [
            `async function later${both}(us: owned<T[]>, a: owned<X>): Task<int32> { us.clear(); await none(); return 1; }`,
        ],
        owned: true,
        waits: true,
        body: `try { const w = later${given}(move(own), move(a)); } catch { kept.push(move(b)); }`,
    },
    {
        name: "task that holds",
        more: [
            `async function later${both}(us: owned<T[]>, a: owned<X>): Task<int32> { try { us.clear(); } catch { return 1; } await none(); return 2; }`,
        ],
        owned: true,
        waits: true,
        body: `try { const w = later${given}(move(own), move(a)); } catch { kept.push(move(b)); }`,
    },
    {
        name: "task closed with a finalizer",
        more: [
            `async function later${both}(us: owned<T[]>, a: owned<X>): Task<int32> { try { await none(); } finally { us.clear(); } return 2; }`,
        ],
        owned: true,
        waits: true,
        body: `try { const w = later${given}(move(own), move(a)); } catch { kept.push(move(b)); }`,
    },
    {
        name: "nothing after the error",
        body: "let p: X | null = move(a); try { HOLD } catch { p = null; } if (p !== null) kept.push(move(p));",
    },
    {
        name: "nothing without the error",
        body: "let p: X | null = move(a); try { HOLD if (n !== 3) p = null; } catch { } if (p !== null) { kept.push(move(p)); } p = move(b);",
    },
    {
        name: "value in place of nothing",
        body: "let p: X | null = null; try { HOLD } catch { p = move(a); } if (p === null) p = move(b); maybes.push(move(p));",
    },
    {
        name: "work that is perhaps there",
        body: "let w: Work<X> | null = new Work<X>(move(a)); try { HOLD } catch { if (w !== null) move(w).done(); return 3; } if (w !== null) move(w).done();",
    },
    {
        name: "errors in a row",
        body: "let p = move(a); try { HOLD } catch { p = move(b); } try { others.clear(); } catch { p = move(c); } kept.push(move(p));",
    },
    {
        name: "errors inside of each other",
        body: "let p = move(a); try { HOLD } catch { try { others.clear(); p = move(b); } catch { p = move(c); } } kept.push(move(p));",
    },
    {
        name: "finalizers in a row",
        body: "let p = move(a); try { try { HOLD } finally { p = move(b); } } finally { others.clear(); }",
    },
    {
        name: "finalizers inside of each other",
        body: "let p = move(a); try { HOLD } finally { try { others.clear(); } finally { p = move(b); } }",
    },
    {
        name: "error from a finalizer",
        body: 'const p = move(a); try { HOLD } finally { if (n === 5) throw new Error("end"); }',
    },
    {
        name: "error in the finalizer of a loop",
        body: "for (let i: int32 = 0; i < 3; i += 1) { try { if (i === 1) continue; n += 1; } finally { others.clear(); } }",
    },
    {
        name: "loan of another value",
        more: ["class Seen‹<X>› { r: borrow<X>; constructor(r: X) { this.r = r; } see(): int32 { return 1; } }"],
        body: "let p = move(a); const q = move(b); let r = new Seen‹<X>›(p); try { HOLD r = new Seen‹<X>›(q); } catch { return 3; } p = move(c); n += r.see();",
    },
    {
        name: "loan after the error",
        more: ["class Seen‹<X>› { r: borrow<X>; constructor(r: X) { this.r = r; } see(): int32 { return 1; } }"],
        body: "let p = move(a); const q = move(b); let r = new Seen‹<X>›(q); try { HOLD } catch { r = new Seen‹<X>›(p); n += r.see(); return 3; } p = move(c); n += r.see();",
    },
    {
        name: "loan that ends",
        more: ["class Seen‹<X>› { r: borrow<X>; constructor(r: X) { this.r = r; } see(): int32 { return 1; } }"],
        body: "let p = move(a); try { const r = new Seen‹<X>›(p); HOLD n += r.see(); } catch { p = move(b); } p = move(c);",
    },
    {
        name: "throw that a release replaces",
        body: 'try { const p = move(a); throw new Error("q"); } catch { kept.push(move(b)); } HOLD',
    },
    {
        name: "container",
        body: "let m = new Items<X>(); m.push(move(a)); try { HOLD m.set(0, move(b)); } catch { m.remove(0); } if (m.values.len() === 0) m.push(move(c)); else m.set(0, move(c));",
    },
    {
        name: "pattern",
        body: "const pair: { a: X, b: X } = { a: move(a), b: move(b) }; try { const { a: x, b: y } = move(pair); HOLD kept.push(move(x)); } catch { kept.push(move(c)); }",
    },
    {
        name: "choice",
        body: "const p = n === 5 ? move(a) : move(b); try { HOLD } catch { kept.push(move(p)); return 3; }",
    },
    {
        name: "condition",
        body: "if (n === 5) { try { HOLD } catch { kept.push(move(a)); } } else kept.push(move(a)); HOLD",
    },
];

const gates = [
    ["elements", "us.clear();", false],
    ["store", "t = move(u);", true],
];
const guards = [
    ["handler", body => `try { ${body} } catch { record(8); return 2; }`],
    ["finalizer", body => `try { ${body} } finally { record(9); }`],
    ["nothing", body => body],
];
const types = ["int32", "Good", "Bad"];
const classes = new Map([
    ["Good", "Quiet"],
    ["Bad", "Loud"],
]);
const valueOf = (type, digit) => (type === "int32" ? String(digit) : `new ${classes.get(type)}(${digit})`);
const marked = text => text.replaceAll(/[‹›]/g, "");
const twin = (text, t, x) =>
    text
        .replaceAll(/‹[^›]*›/g, "")
        .replaceAll(/\bT\b/g, t)
        .replaceAll(/\bX\b/g, x);

function textOf(shape, [, hold, taken], [, guard], waits) {
    if (waits) {
        const inside = guard(
            `try { const w = await later${given}(move(own), move(a)); n += w; } catch { kept.push(move(b)); }`,
        );
        const text = `async function g${both}(n0: int32, own: owned<T[]>, a: owned<X>, b: owned<X>): Task<int32> { let n = n0; let kept: X[] = []; ${inside} return n; }`;
        const call = (t, x) =>
            `code = await g‹<${t}, ${x}>›(n, [${valueOf(t, 4)}, ${valueOf(t, 5)}], ${valueOf(x, 6)}, ${valueOf(x, 7)});`;
        return { text: [...shape.more, text].join("\n"), call };
    }
    const held = shape.body.includes("HOLD") && taken;
    const inside = guard(`{ ${shape.body} }`).replaceAll("HOLD", hold);
    const used = ["a", "b", "c", "d"].filter(name =>
        new RegExp(`\\bmove\\(${name}\\)|\\bf = move.*\\(${name}\\)`).test(inside),
    );
    const inputs = `n0: int32, t: mut<T>, us: mut<T[]>, kept: mut<X[]>, others: mut<X[]>, maybes: mut<(X | null)[]>${held ? ", u: owned<T>" : ""}${shape.owned ? ", own: owned<T[]>" : ""}${used.map(name => `, ${name}: owned<X>`).join("")}`;
    const parts = [...(shape.more ?? []), `function g${both}(${inputs}): int32 { let n = n0; ${inside} return n; }`];
    const call = (t, x) =>
        `code = g‹<${t}, ${x}>›(n, t, us, kept, others, maybes${held ? `, ${valueOf(t, 3)}` : ""}${shape.owned ? `, [${valueOf(t, 4)}, ${valueOf(t, 5)}]` : ""}${used.map((name, i) => `, ${valueOf(x, i + 6)}`).join("")});`;
    return { text: parts.join("\n"), call };
}

const caller = (call, t, x, waits) =>
    `export ${waits ? "async " : ""}function run(n: int32): ${waits ? "Task<string>" : "string"} { let code: int32 = 0; try { let t: ${t} = ${valueOf(t, 1)}; let us: ${t}[] = [${valueOf(t, 2)}]; let kept: ${x}[] = []; let others: ${x}[] = [${valueOf(x, 9)}]; let maybes: (${x} | null)[] = []; ${call} record(0); } catch { code += 90; } return \`\${history()} \${code}\`; }`;

export function* programs(every = 1, from = 0, fixture) {
    let count = 0;
    for (const shape of shapes) {
        for (const gate of shape.body.includes("HOLD") ? gates : [gates[0]]) {
            for (const guard of guards) {
                for (const t of types) {
                    for (const x of types) {
                        count += 1;
                        if (count % every !== from) {
                            continue;
                        }
                        const waits = shape.waits && fixture;
                        const { text, call } = textOf(shape, gate, guard, waits),
                            template = `${marked(head(fixture))}${marked(text)}\n`;
                        yield {
                            name: [shape.name, gate[0], guard[0], t, x].join(" / "),
                            template,
                            generic: template + marked(caller(call(t, x), t, x, waits)),
                            written: `${marked(head(fixture))}${twin(text, t, x)}\n${twin(caller(call(t, x), t, x, waits), t, x)}`,
                        };
                    }
                }
            }
        }
    }
}
