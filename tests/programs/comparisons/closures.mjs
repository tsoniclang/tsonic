import answers from "./closure-results.json" with { type: "json" };
import { limits } from "../../../compilers/shared/test/cases/read.mjs";

// Programs with closures that a number selects. The same number always gives the same program.
// The table gives run(1, true), run(1, false), run(6, true), run(6, false), or null for a refusal.
const declarations = [
    "class R { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<R>): void { this.n = 0; } }",
    "class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n + 1; } }",
    "function eat(r: owned<R>): int32 { return r.n; }",
    "function bump(n: mut<int32>): void { n += 1; }",
    "function look(p: P): int32 { return p.n - p.m; }",
    "function read(k: () => int32): int32 { return k(); }",
    "function twice(k: mut<() => void>): void { k(); k(); }",
    "function with1(k: () => int32, n: mut<int32>): int32 { n += 1; return k(); }",
    "function with2(n: mut<int32>, k: mut<() => void>): void { k(); n += 1; }",
];

function random(seed) {
    let state = seed >>> 0;
    return below => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), state | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) % below;
    };
}

class Writer {
    constructor(seed) {
        this.below = random(seed);
        this.count = 0;
        this.inside = 0;
    }

    chance(percent) {
        return this.below(100) < percent;
    }
    pick(list) {
        return list[this.below(list.length)];
    }
    name(kind) {
        this.count += 1;
        return kind + this.count;
    }
    // The names of a kind that can be seen here. A kind is the first letter of a name.
    seen(names, kind) {
        return names.filter(name => name[0] === kind);
    }

    // A place with a number in it.
    place(names) {
        const kinds = ["n", "p", "r"].filter(kind => this.seen(names, kind).length !== 0),
            kind = this.pick(kinds),
            name = this.pick(this.seen(names, kind));
        return kind === "n" ? name : kind === "r" ? name + ".n" : name + this.pick([".n", ".m"]);
    }

    number(names, depth) {
        const closures = this.seen(names, "k"),
            kind = this.below(10);
        if (depth === 0 || kind < 2) {
            return String(1 + this.below(9));
        }
        if (kind < 6) {
            return this.place(names);
        }
        if (kind === 6 && closures.length !== 0) {
            return this.pick([name => name + "()", name => `read(${name})`])(this.pick(closures));
        }
        if (kind === 7) {
            return `read(() => ${this.number(names, depth - 1)})`;
        }
        if (kind === 8 && this.seen(names, "p").length !== 0) {
            return `look(${this.pick(this.seen(names, "p"))})`;
        }
        return `(${this.number(names, depth - 1)} ${this.pick(["+", "-"])} ${this.number(names, depth - 1)})`;
    }

    statements(names, count, depth) {
        const known = [...names],
            lines = [];
        for (let i = 0; i < count; i += 1) {
            lines.push(this.statement(known, depth));
        }
        return lines.join(" ");
    }

    // A declaration adds its name to `names`.
    declare(names, depth) {
        const value = this.number(names, 2),
            kind = this.pick(["n", "p", "r", "k", "k", "k", "c", "c", "c"]),
            name = this.name(kind);
        const text = {
            n: () => `let ${name} = ${value};`,
            p: () => `let ${name} = new P(${value});`,
            r: () => `let ${name} = new R(${value});`,
            k: () =>
                `const ${name} = ${this.closure(() => `(): int32 => ${this.chance(60) || depth === 0 ? value : `{ const n = ${value}; return n * 2; }`}`)};`,
            c: () =>
                `let ${name} = ${this.closure(() => `(): void => { ${this.statements(names, 1 + this.below(2), Math.max(0, depth - 1))} }`)};`,
        }[kind]();
        names.push(name);
        return text;
    }

    closure(write) {
        this.inside += 1;
        const text = write();
        this.inside -= 1;
        return this.arrow(text);
    }

    // A closure that takes what it uses cannot take an input that is lent. Without this most programs would be refused for the same reason.
    arrow(text) {
        return this.chance(/\b[np]0\b/.test(text) ? 2 : 35) ? `move(${text})` : text;
    }

    use(names) {
        const closures = this.seen(names, "c"),
            readers = this.seen(names, "k"),
            owners = this.seen(names, "r"),
            place = this.place(names),
            value = this.number(names, 2);
        const forms = [
            `${place} = ${value};`,
            `${place} = ${value};`,
            `bump(${place});`,
            `s += ${value};`,
            `s += ${value};`,
        ];
        if (closures.length !== 0) {
            forms.push(
                ...["", "", ""].map(() =>
                    this.pick([name => `${name}();`, name => `twice(${name});`, name => `with2(${place}, ${name});`])(
                        this.pick(closures),
                    ),
                ),
            );
        }
        if (readers.length !== 0) {
            forms.push(`s += with1(${this.pick(readers)}, ${place});`, `s += ${this.pick(readers)}();`);
        }
        // The same for a move out of a variable of the function around a closure.
        if (owners.length !== 0 && (this.inside === 0 || this.chance(8))) {
            const owner = this.pick(owners);
            if (this.chance(15)) {
                forms.push(`s += eat(move(${owner}));`);
            }
            forms.push(`${owner} = new R(${value});`, `s += eat(move(${owner})); ${owner} = new R(${value});`);
        }
        return this.pick(forms);
    }

    statement(names, depth) {
        const kind = this.below(12);
        if (kind < 4) {
            return this.declare(names, depth);
        }
        if (kind < 10 || depth === 0) {
            return this.use(names);
        }
        const inside = () => this.statements(names, 1 + this.below(3), depth - 1);
        return this.pick([
            () => `if (b) { ${inside()} }`,
            () => `if (${this.number(names, 1)} > 4) { ${inside()} } else { ${inside()} }`,
            () => `{ ${inside()} }`,
            () => {
                const i = this.name("i");
                return `for (let ${i} = 0; ${i} < 2; ${i} += 1) { ${inside()} }`;
            },
        ])();
    }
}

export function closureText(seed) {
    const writer = new Writer(seed),
        names = ["n0", "p0", "r0"];
    const body = writer.statements(names, 4 + writer.below(5), 2);
    return [
        ...declarations,
        `function f(b: boolean, p0: mut<P>, n0: mut<int32>): int32 { let r0 = new R(5); let s = 0; ${body} return s + n0; }`,
        "export function run(a: int32, b: boolean): int32 { let p = new P(a); let n = a; const s = f(b, p, n); return s * 31 + p.n * 7 + p.m; }",
    ].join("\n");
}

function closure(seed) {
    const expected = answers[seed - 1];
    const place = ["app", "entry"],
        row = {
            instance: "app",
            module: "entry",
            logical: "entry",
            path: "entry.ts",
            bytes: Buffer.from(closureText(seed)),
        };
    return {
        modules: [row],
        roots: [place],
        library: true,
        maps: [],
        limits,
        exports: ["run"],
        worker: false,
        providers: [],
        checkOutcome(outcome) {
            if (expected === null) {
                return outcome.refused?.length ? null : "expected a refusal";
            }
            return outcome.accepted ? null : "expected acceptance";
        },
        checkRuns:
            expected === null
                ? undefined
                : runs =>
                      runs[0].output === expected.join("\n") + "\n"
                          ? null
                          : "expected " + expected + ", found " + runs[0].output,
        files: {
            "client.mjs":
                'import { run } from "./out/@entry";\nfor (const a of [1, 6]) for (const b of [true, false]) console.log(run(a, b));\n',
        },
        runs: [{ arguments: ["client.mjs"] }],
    };
}

export function closures() {
    const count = 1000;
    if (answers.length !== count) {
        throw new Error("Expected " + count + " closure results");
    }
    for (const [i, row] of answers.entries()) {
        if (row !== null && (!Array.isArray(row) || row.length !== 4 || !row.every(Number.isInteger))) {
            throw new Error("Invalid closure result " + (i + 1));
        }
    }
    return new Map(Array.from({ length: count }, (_, i) => ["closures/" + (i + 1), () => closure(i + 1)]));
}
