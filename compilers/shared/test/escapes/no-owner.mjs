// Programs that take a value from a place that does not own it, or whose owner needs it later. The right one looks at the value.
import { declarations, needed, run, shared } from "./given-away.mjs";

const lent = [
    "class View { k: borrow<K>; constructor(k: K) { this.k = k; } }",
    "class Hooked { k: K; constructor(k: owned<K>) { this.k = move(k); } @drop close(this: mut<Hooked>): void { this.k.look(); } }",
    "class Lends { k: K; constructor(k: owned<K>) { this.k = move(k); } own(): borrow<K> { return this.k; } edit(this: mut<Lends>): mut<K> { return this.k; } }",
    "function at(n: int32): uint32 { return n > 0 ? 1 : 0; }",
];
const body = first => s => [`function work(log: ${shared}, c: boolean): void { ${first} ${s} }`];
const behind =
    (type, value, own = "") =>
    s => [
        `function inner(m: ${type}, log: ${shared}, c: boolean): void { ${s} }`,
        `function work(log: ${shared}, c: boolean): void { let v${own} = ${value}; inner(v, log, c); }`,
    ];
const places = [
    ["element", "l[0]", body("let l: K[] = [make(log), make(log)];")],
    ["element with an index that is computed", "l[at(1)]", body("let l: K[] = [make(log), make(log)];")],
    ["element of a fixed array", "l[1]", body("let l: K[2] = [make(log), make(log)];")],
    ["field of an element", "l[0].k", body("let l: Has[] = [new Has(make(log))];")],
    ["element of an element", "l[0][0]", body("let l: K[][] = [[make(log)]];")],
    ["input that is lent", "m", behind("K", "make(log)")],
    ["input that is lent for change", "m", behind("mut<K>", "make(log)")],
    ["field behind a loan", "m.k", behind("Has", "new Has(make(log))")],
    ["field behind a loan for change", "m.k", behind("mut<Has>", "new Has(make(log))")],
    ["element behind a loan for change", "m[0]", behind("mut<K[]>", "[make(log)]", ": K[]")],
    [
        "element of a slice",
        "m[0]",
        s => [
            `function inner(m: mut<Slice<K>>, log: ${shared}, c: boolean): void { ${s} }`,
            `function work(log: ${shared}, c: boolean): void { let v: K[] = [make(log)]; inner(v.slice(0), log, c); }`,
        ],
    ],
    ["field of a view", "v.k", body("const a = make(log); const v = new View(a);")],
    ["field of an object with a hook", "h.k", body("let h = new Hooked(make(log));"), "MOVE02"],
    ["shared value", "v", body("const s = new Owner<K>(make(log)); const v: borrow<K> = s.share();")],
    [
        "field of a shared value",
        "v.k",
        body("const s = new Owner<Has>(new Has(make(log))); const v: borrow<Has> = s.share();"),
    ],
    ["result that is a loan", "h.own()", body("const h = new Lends(make(log));")],
    ["result that is a loan for change", "h.edit()", body("let h = new Lends(make(log));")],
    [
        "item of a loop",
        "x",
        s => [
            `function work(log: ${shared}, c: boolean): void { const l: K[] = [make(log), make(log)]; for (const x of l) { ${s} } }`,
        ],
    ],
    ["name of a pattern", "k", body("const h = new Has(make(log)); const { k } = h;")],
    [
        "part of a union that is tested",
        "u.k",
        body("let u: Has | null = c ? new Has(make(log)) : new Has(make(log)); if (u === null) return;"),
    ],
    ["arm of a union behind a loan", "m", s => behind("K | null", "c ? make(log) : null")(`if (m !== null) { ${s} }`)],
    [
        "captured by a function that can run again",
        "a",
        s => [
            `function work(log: ${shared}, c: boolean): void { const a = make(log); const f = () => { ${s} }; f(); f(); }`,
        ],
        "ARROW02",
    ],
    [
        "captured and kept",
        "a",
        s => [
            `function work(log: ${shared}, c: boolean): void { const a = make(log); const l = log.clone(); const f = move(() => { const log = l.clone(); const c = true; ${s} }); f(); f(); }`,
        ],
        "ARROW02",
    ],
    [
        "field in a method that changes",
        "this.k",
        s => [
            `class Work { k: K; constructor(k: owned<K>) { this.k = move(k); } go(this: mut<Work>, log: ${shared}, c: boolean): void { ${s} } }`,
            `function work(log: ${shared}, c: boolean): void { let w = new Work(make(log)); w.go(log, c); }`,
        ],
    ],
    [
        "field in a constructor",
        "this.k",
        s => [
            `class Work { k: K; b: int32; constructor(log: ${shared}, c: boolean) { this.k = make(log); this.b = 1; ${s} } }`,
            `function work(log: ${shared}, c: boolean): void { const w = new Work(log, c); }`,
        ],
    ],
    [
        "field at the release",
        "this.k",
        s => [
            `class Work { k: origins<K, k>; log: origins<${shared}, log>; constructor(k: owned<K>, log: ${shared}) { this.k = move(k); this.log = log.clone(); } @drop close(this: mut<Work>): void { const log = this.log.clone(); const c = true; ${s} } }`,
            `function work(log: ${shared}, c: boolean): void { const w = new Work(make(log), log); }`,
        ],
    ],
];
const ways = [
    ["local", p => `const b = move(${p});`],
    ["input", p => `take(move(${p}));`],
    ["receiver", p => `move(${p}).eat();`],
    ["element", p => `let all: K[] = []; all.push(move(${p}));`],
    ["constructor", p => `const h1 = new Has(move(${p}));`],
    ["one path", p => `if (c) take(move(${p}));`],
    ["one of two values", p => `const b = c ? move(${p}) : make(log);`],
    ["without move", p => `take(${p});`],
];

export function* programs() {
    for (const [place, p, write, code = "MOVE01"] of places) {
        for (const [way, give] of ways) {
            const text = s => {
                const parts = [...write(s), ...run].join("\n"),
                    own = lent.filter(line =>
                        new RegExp(`\\b${/(?:class|function) (\w+)/.exec(line)[1]}\\b`).test(parts),
                    );
                return [...needed([...own, parts].join("\n")), ...own, parts].join("\n");
            };
            const loan = p.endsWith("()"),
                without = loan ? "LOAN01" : "BODY04";
            yield {
                name: `${place} / ${way}`,
                code: way === "without move" ? without : code,
                more: true,
                wrong: text(give(p)),
                right: text(`look(${p});`),
            };
        }
    }
}
