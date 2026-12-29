// Programs that give a value away and use its place later. In the right one the place has got a new value in between. Every object
// counts when it is made and when it is released, so the output of a right program shows whether each was released exactly once.

import { numbered, guard, items, owner, startLog } from "../support/owners.mjs";

export const shared = "Logs";
const logSource = numbered;
const local = [
    owner,
    guard,
    items,
    `class K { n: int32; id: int32; constructor(log: ${shared}) { this.n = 1; this.id = fresh(log); }` +
        " look(): boolean { return this.n > 0; } change(this: mut<K>): void { this.n += 1; } eat(this: owned<K>): boolean { return this.n > 0; }" +
        " @drop close(this: mut<K>): void { record(this.id); } }",
    "class Has { k: K; b: int32; constructor(k: owned<K>) { this.k = move(k); this.b = 1; } fine(): boolean { return this.b > 0; } }",
    "class Outer { h: Has; constructor(h: owned<Has>) { this.h = move(h); } fine(): boolean { return this.h.fine(); } }",
    "class Pair { a: origins<K, a>; k: origins<K, k>; constructor(a: owned<K>, k: owned<K>) { this.a = move(a); this.k = move(k); } fine(): boolean { return this.a.look() && this.k.look(); } }",
    "class Box<T> { k: T; constructor(k: owned<T>) { this.k = move(k); } }",
    "@reference class Own { k: K; constructor(k: owned<K>) { this.k = move(k); } fine(): boolean { return this.k.look(); } }",
    "interface Seen { look(): boolean; }",
    "class Eye implements Seen { k: K; constructor(k: owned<K>) { this.k = move(k); } look(): boolean { return this.k.look(); } }",
    `function make(log: ${shared}): K { return new K(log); }`,
    "function take(k: owned<K>): boolean { return k.look(); }",
    "function look(k: K): boolean { return k.look(); }",
    "function lookAny(k: K | null): boolean { return k !== null && k.look(); }",
    "function takeAny(k: owned<K | null>): void {}",
    "function change(k: mut<K>): void { k.change(); }",
    "function through(k: owned<K>): K { return move(k); }",
    "function both(a: owned<K>, b: owned<K>): void {}",
    "function put(all: mut<K[]>, k: owned<K>): void { all.push(move(k)); }",
    "function last<T>(t: T, k: owned<K>): void {}",
    'function fails(): void { throw new Error("on the way"); }',
    'function maybe(c: boolean): void { if (c) throw new Error("on the way"); }',
];

// The declarations that a text needs.
export const declarations = [logSource, ...local];
const names = local.map(line => /(?:class|interface|function) (\w+)/.exec(line)[1]);
export function needed(text) {
    const found = new Set(),
        pending = [text];
    while (pending.length > 0) {
        const part = pending.pop();
        for (const [position, name] of names.entries()) {
            if (found.has(position) || !new RegExp(`\\b${name}\\b`).test(part)) {
                continue;
            }
            found.add(position);
            pending.push(local[position]);
        }
    }
    return [logSource, ...local.filter((_, position) => found.has(position))];
}

const body =
    (first, last = "") =>
    s => [`function work(log: ${shared}, c: boolean): void { ${first} ${s} ${last} }`];
// Where the value is. `p` is the place, `whole` something around it, and `write` puts the statements where the place can be used.
const places = [
    { id: "local", p: "a", write: body("let a = make(log);") },
    {
        id: "input",
        p: "a",
        write: s => [
            `function inner(log: ${shared}, c: boolean, a: owned<K>): void { ${s} }`,
            `function work(log: ${shared}, c: boolean): void { inner(log, c, make(log)); }`,
        ],
    },
    { id: "field", p: "h.k", whole: "h", write: body("let h = new Has(make(log));") },
    { id: "field of a field", p: "o.h.k", whole: "o", write: body("let o = new Outer(new Has(make(log)));") },
    { id: "one of two fields", p: "h.k", whole: "h", write: body("let h = new Pair(make(log), make(log));") },
    { id: "field of a generic object", p: "h.k", write: body("let h = new Box<K>(make(log));") },
    { id: "field of an object with identity", p: "h.k", whole: "h", write: body("let h = new Own(make(log));") },
    { id: "field of a record", p: "r.a", write: body("let r: { a: K, b: int32 } = { a: make(log), b: 1 };") },
    {
        id: "field of an input",
        p: "h.k",
        whole: "h",
        write: s => [
            `function inner(log: ${shared}, c: boolean, h: owned<Has>): void { ${s} }`,
            `function work(log: ${shared}, c: boolean): void { inner(log, c, new Has(make(log))); }`,
        ],
    },
    {
        id: "union",
        p: "a",
        any: true,
        write: body("let a: K | null = c ? make(log) : new K(log); if (a === null) return;"),
    },
    { id: "local in a loop", p: "a", write: body("for (let i = 0; i < 2; i += 1) { let a = make(log);", "}") },
    {
        id: "local in a block with an end",
        p: "a",
        write: body("try { let a = make(log);", "} finally { countOf(log.value.n); }"),
    },
    { id: "local in an end", p: "a", write: body("try { maybe(c); } finally { let a = make(log);", "}") },
    { id: "local in an arrow", p: "a", write: body("const f = () => { let a = make(log);", "}; f(); f();") },
    {
        id: "local in a sequence",
        p: "a",
        write: s => [
            `function* steps(c: owned<boolean>): Sequence<int32> { ${startLog()} let a = make(log); yield 1; ${s} yield 2; }`,
            `function work(log: ${shared}, c: boolean): void { for (const n of steps(c)) { if (n > 2) return; } }`,
        ],
    },
    {
        id: "local in a sequence that is left",
        p: "a",
        write: s => [
            `function* steps(c: owned<boolean>): Sequence<int32> { ${startLog()} let a = make(log); ${s} yield 1; countOf(log.value.n); }`,
            `function work(log: ${shared}, c: boolean): void { for (const n of steps(c)) { if (c) return; } }`,
        ],
    },
    {
        id: "local in a task",
        p: "a",
        task: true,
        write: s => [
            "async function wait(): Task<void> {}",
            `async function later(c: owned<boolean>): Task<void> { ${startLog()} let a = make(log); ${s} await wait(); }`,
            `function work(log: ${shared}, c: boolean): void { later(c); }`,
        ],
    },
    {
        id: "field of a receiver that is owned",
        p: "this.k",
        write: s => [
            `class Work { k: K; b: int32; constructor(k: owned<K>) { this.k = move(k); this.b = 1; } go(this: owned<Work>, log: ${shared}, c: boolean): void { ${s} } }`,
            `function work(log: ${shared}, c: boolean): void { new Work(make(log)).go(log, c); }`,
        ],
    },
    {
        id: "local in a generic function",
        p: "a",
        write: s => [
            `function inner<T extends Copy>(log: ${shared}, c: boolean, u: T): void { let a = make(log); ${s} }`,
            `function work(log: ${shared}, c: boolean): void { inner<int32>(log, c, 1); }`,
        ],
    },
];

// The ways to give the value away, always or on some paths.
const ways = [
    ["local", p => `const b = move(${p});`],
    ["nobody", p => `through(move(${p}));`],
    ["input", p => `take(move(${p}));`],
    ["input after a loan", p => `last<boolean>(${p}.look(), move(${p}));`],
    ["receiver", p => `move(${p}).eat();`],
    ["function that keeps it", p => `let all: K[] = []; put(all, move(${p}));`],
    ["element", p => `const all: K[] = [make(log), move(${p})];`],
    ["added element", p => `let all: K[] = []; all.push(move(${p}));`],
    ["overwritten element", p => `let all: K[] = [make(log)]; all[0] = move(${p});`],
    // The key is fixed. Its store and replacement must not add a failure before the source is filled again.
    ["entry", p => `let all: K[1] = [make(log)]; all[0] = move(${p});`],
    ["record", p => `const r1: { x: K, y: int32 } = { x: move(${p}), y: 1 };`],
    ["constructor", p => `const h1 = new Has(move(${p}));`],
    ["overwritten field", p => `let h1 = new Has(make(log)); h1.k = move(${p});`],
    ["overwritten local", p => `let b = make(log); b = move(${p});`],
    ["hole that is filled", p => `let h1 = new Has(make(log)); take(move(h1.k)); h1.k = move(${p});`],
    ["pattern", p => `const { x } = { x: move(${p}), y: 1 };`],
    ["shared value", p => `const s = new Owner<K>(move(${p})); look(s.share());`],
    ["lock", p => `let held = move(${p}); { let g = new Guard<K>(held); g.value.change(); }`],
    ["interface value", p => `const s: Seen = new Eye(move(${p}));`],
    ["optional", p => `const b: K | null = move(${p});`],
    ["loop that takes it", p => `const all: K[] = [move(${p})]; for (const x of move(all)) { x.look(); }`],
    [
        "loop that is left",
        p =>
            `const all: K[] = [make(log), move(${p}), make(log)]; for (const x of move(all)) { if (c) break; x.look(); }`,
    ],
    [
        "element that is taken out",
        p =>
            `let all: K[] = [make(log), move(${p}), make(log)]; try { all.remove(1); } catch { countOf(log.value.n); }`,
    ],
    ["last element", p => `let all: K[] = [make(log), move(${p})]; all.pop();`],
    ["cleared list", p => `let all: K[] = [make(log), move(${p})]; all.clear();`],
    ["entry that is replaced", p => `let all: K[1] = [move(${p})]; const b = replace(all[0], make(log));`],
    ["entry that is taken out", p => `let all = new Items<K>(); all.push(move(${p})); if (c) all.values.pop();`],
    ["function that is owned", p => `const eat = (k: owned<K>): boolean => k.look(); eat(move(${p}));`],
    ["captured", p => `const b = move(${p}); const f = move(() => b.look()); f();`],
    ["one path", p => `if (c) take(move(${p}));`],
    ["one of two values", p => `const b = c ? move(${p}) : make(log);`],
    ["second operand", p => `const b = c && take(move(${p}));`],
    ["value in place of null", p => `const none: K | null = c ? make(log) : null; const b = move(none) ?? move(${p});`],
    [
        "case",
        p =>
            `const t: Has | Eye = c ? new Has(make(log)) : new Eye(make(log)); switch (t) { case is<Has>: take(move(${p})); default: countOf(log.value.n); }`,
    ],
    ["block that can end early", p => `try { maybe(c); take(move(${p})); } catch { countOf(log.value.n); }`],
];

// What comes later. A field that is given away in the end gets a value again, so that its object is whole. `give` is the statement that gives away, `fill` puts a new value there or nothing.
const refill = p => (p.includes(".") ? `${p} = make(log);` : "");
const uses = [
    ["loan", (p, give, fill) => `${give} ${fill} look(${p});`],
    ["method", (p, give, fill) => `${give} ${fill} ${p}.look();`],
    ["part", (p, give, fill) => `${give} ${fill} const n = ${p}.n;`],
    ["change", (p, give, fill) => `${give} ${fill} change(${p});`],
    ["second move", (p, give, fill) => `${give} ${fill} take(move(${p})); ${refill(p)}`],
    ["two moves in a call", (p, give, fill) => `${give} ${fill} both(make(log), move(${p})); ${refill(p)}`],
    ["on one path", (p, give, fill) => `${give} ${fill} if (!c) look(${p});`],
    ["in a loop", (p, give, fill) => `${give} ${fill} for (let j = 0; j < 2; j += 1) { look(${p}); }`],
    ["round again", (p, give, fill) => `for (let j = 0; j < 2; j += 1) { look(${p}); ${give} ${fill} }`],
    ["in the handler", (p, give, fill) => `try { ${give} ${fill} maybe(c); } catch { look(${p}); }`],
    ["at the end of a block", (p, give, fill) => `try { ${give} ${fill} maybe(c); } finally { look(${p}); }`],
    ["in an arrow", (p, give, fill) => `${give} ${fill} const g = () => ${p}.look(); g();`],
    [
        "filled on one path",
        (p, give, fill) =>
            `${give} if (c) { ${fill === "" ? "countOf(log.value.n);" : fill} } else { ${p} = make(log); } look(${p});`,
    ],
];
// The same for what is around the place.
const around = [
    ["whole, lent", (w, give, fill) => `${give} ${fill} ${w}.fine();`],
    ["whole, given", (w, give, fill) => `${give} ${fill} const w = move(${w});`],
    ["whole, at the end", (w, give, fill) => `${give} ${fill}`],
    ["whole, with an error", (w, give, fill) => `${give} ${fill === "" ? "fails();" : `${fill} fails();`}`],
];

export const run = [
    `export function run(c: boolean): int32 { ${startLog()} try { work(log, c); } catch { countOf(log.value.n); } return released(); }`,
];

// After a move the type of a union is the whole one again, so its uses take any member.
const ofAny = new Set([
    "loan",
    "second move",
    "on one path",
    "in a loop",
    "in the handler",
    "at the end of a block",
    "filled on one path",
]);
const any = text => text.replace(/\blook\(/g, "lookAny(").replace(/(.*)\btake\(/s, "$1takeAny(");

// A union admits fewer uses than the stride. Only some places have
// enclosing objects. Keep the first witness of each pair the stride misses.
function* sample(every) {
    const seen = new Set(),
        missing = new Map();
    for (const [a, place] of places.entries()) {
        const applicable = place.whole === undefined ? uses : [...uses, ...around];
        for (const [b, way] of ways.entries()) {
            for (const [c, use] of applicable.entries()) {
                if (place.any && !ofAny.has(use[0])) {
                    continue;
                }
                const row = { place, way, use, at: c >= uses.length ? place.whole : place.p };
                const chosen = (a + 3 * b + 5 * c) % every === 0;
                if (chosen) {
                    yield row;
                }
                if (every !== 8) {
                    continue;
                }
                for (const pair of [`p${a}w${b}`, `p${a}u${c}`, `w${b}u${c}`]) {
                    if (chosen) {
                        seen.add(pair);
                        missing.delete(pair);
                    } else if (!seen.has(pair) && !missing.has(pair)) {
                        missing.set(pair, row);
                    }
                }
            }
        }
    }
    yield* new Set(missing.values());
}

export function* programs(every = 1, wait = false) {
    for (const {
        place,
        way: [way, give],
        use: [use, write],
        at,
    } of sample(every)) {
        const lines = fill => {
            const middle = place.any ? write(at, "GIVE", fill) : write(at, give(place.p), fill);
            const body = place.write(place.any ? any(middle).replace("GIVE", give(place.p)) : middle);
            if (place.task && wait) {
                return [
                    body[0],
                    body[1],
                    `export async function run(c: boolean): Task<int32> { ${startLog()} try { await later(c); } catch { countOf(log.value.n); } return released(); }`,
                ].join("\n");
            }
            return [...body, ...run].join("\n");
        };
        const text = lines => [...needed(lines), lines].join("\n"),
            right = lines(`${place.p} = make(log);`);
        yield {
            name: [place.id, way, use].join(" / "),
            code: at === place.p && !at.includes(".") ? "LOCAL01" : "MOVE02",
            more: true,
            wrong: text(lines("")),
            right: text(right),
            lines: right,
        };
    }
}

// Each numbered entry returns how many distinct objects it made, or -1 for a missing, repeated or premature release.
export function* sources(size, every, wait = false) {
    let rows = [];
    const all = () => ({ source: [...declarations, ...rows.map(row => row.text)].join("\n"), rows });
    for (const { name, lines } of programs(every, wait)) {
        const number = rows.length;
        rows.push({
            name,
            call: `run${number}`,
            text: lines.replace(/\b(run|work|inner|steps|wait|later|Work)\b/g, `$1${number}`),
        });
        if (rows.length === size) {
            yield all();
            rows = [];
        }
    }
    if (rows.length > 0) {
        yield all();
    }
}

export const releasedOnce = count => count > 0;
