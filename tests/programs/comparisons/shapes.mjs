import { limits } from "../../../compilers/shared/test/cases/read.mjs";

// Programs of any size. Each one grows in one dimension. The first number is the size that takes some milliseconds.
const rows = (n, text) => Array.from({ length: n }, (_, i) => text(i)).join("\n");
const point = "class Point { x: int32; y: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; } }\n";
const hooks = 'import { drop } from "lang:classes";\n';
const constants = 'import { comptime } from "lang:comptime";\n';
const owner =
    "class Log { n: int32; constructor() { this.n = 0; } }\n" +
    "class Mark { log: mut<Log, log>; constructor(log: mut<Log>) { this.log = log; } @drop end(this: mut<Mark>): void { this.log.n += 1; } }\n";
const body = (inputs, text) => "export function f(" + inputs + "): int32 {\n" + text + "\nreturn 0;\n}\n";

export const shapes = new Map(
    Object.entries({
        functions: [
            500,
            n =>
                rows(
                    n,
                    i =>
                        `export function f${i}(a: int32, b: int32): int32 { const c = a * ${i} + b; return c > a ? c : b; }`,
                ),
        ],
        chain: [
            500,
            n =>
                "function f0(a: int32): int32 { return a; }\n" +
                rows(n, i => `function f${i + 1}(a: int32): int32 { return f${i}(a + 1); }`) +
                `\nexport function f(a: int32): int32 { return f${n}(a); }`,
        ],
        statements: [1000, n => body("a: int32", "let s = a;\n" + rows(n, i => `s = s * 3 + ${i};`))],
        locals: [4000, n => body("a: int32", "const v0 = a;\n" + rows(n, i => `const v${i + 1} = v${i} + 1;`))],
        operators: [8000, n => body("a: int32", "const s = a" + rows(n, i => ` + ${i}`) + ";")],
        branches: [
            500,
            n => body("a: int32", "let s = a;\n" + rows(n, i => `if (s > ${i}) { s += 1; } else { s -= 1; }`)),
        ],
        loops: [
            500,
            n =>
                body(
                    "a: int32",
                    "let s = a;\n" + rows(n, () => "for (let i = 0; i < 9; i += 1) { if (i === s) continue; s += i; }"),
                ),
        ],
        narrowing: [
            800,
            n =>
                "function read(a: int32): int32 | null { return a > 0 ? a : null; }\n" +
                body(
                    "a: int32",
                    "let s = a;\n" + rows(n, i => `const v${i} = read(s); if (v${i} !== null) s += v${i};`),
                ),
        ],
        fields: [
            2000,
            n =>
                "class Big {\n" +
                rows(n, i => `f${i}: int32;`) +
                "\nconstructor(a: int32) {\n" +
                rows(n, i => `this.f${i} = a;`) +
                "\n}\n}\nexport function f(a: int32): int32 { const b = new Big(a); return b.f0; }",
        ],
        parts: [
            100,
            n =>
                point +
                "class Big {\n" +
                rows(n, i => `f${i}: Point;`) +
                "\nconstructor(a: int32) {\n" +
                rows(n, i => `this.f${i} = new Point(a, ${i});`) +
                "\n}\n}\nexport function f(a: int32): int32 { const b = new Big(a); return b.f0.x; }",
        ],
        classes: [
            300,
            n =>
                rows(
                    n,
                    i =>
                        `class C${i} { a: int32; constructor(a: int32) { this.a = a; } twice(): int32 { return this.a * 2; } }\nexport function f${i}(a: int32): int32 { return new C${i}(a).twice(); }`,
                ),
        ],
        instances: [
            500,
            n =>
                "function pick<T>(a: T, b: T): borrow<T, b> { return b; }\n" +
                rows(
                    n,
                    i =>
                        `class C${i} { a: int32; constructor(a: int32) { this.a = a; } }\nexport function f${i}(a: int32): int32 { const one = new C${i}(a); const two = new C${i}(2); return pick(one, two).a; }`,
                ),
        ],
        claims: [
            200,
            n =>
                "interface Named { name(): string; }\nfunction show<T extends Named>(value: T): string { return value.name(); }\n" +
                rows(
                    n,
                    i =>
                        `class C${i} implements Named { a: int32; constructor(a: int32) { this.a = a; } name(): string { return "C${i}"; } }\nexport function f${i}(a: int32): string { const c = new C${i}(a); return show(c); }`,
                ),
        ],
        arms: [
            50,
            n =>
                rows(n, i => `class C${i} { a${i}: int32; constructor(a: int32) { this.a${i} = a; } }`) +
                "\ntype Any = " +
                Array.from({ length: n }, (_, i) => "C" + i).join(" | ") +
                ";\nfunction read(v: Any): int32 {\n" +
                rows(n - 1, i => `if (is<C${i}>(v)) return v.a${i};`) +
                `\nreturn v.a${n - 1};\n}\nexport function f(a: int32): int32 { return read(new C0(a)); }`,
        ],
        loans: [
            2000,
            n =>
                point +
                "function bump(x: mut<int32>, y: int32): void { x += y; }\n" +
                body("a: int32", "let p = new Point(a, 1);\n" + rows(n, () => "bump(p.x, p.y);")),
        ],
        held: [
            500,
            n =>
                point +
                body(
                    "a: int32",
                    rows(n, i => `let p${i} = new Point(a, ${i});\nlet m${i}: mut<int32> = p${i}.x;`) +
                        "\n" +
                        rows(n, i => `m${i} = ${i};`),
                ),
        ],
        owners: [
            800,
            n =>
                point +
                "function take(p: owned<Point>): int32 { return p.x; }\n" +
                body(
                    "a: int32",
                    "let s = a;\n" + rows(n, i => `const p${i} = new Point(a, ${i}); s += take(move(p${i}));`),
                ),
        ],
        releases: [
            400,
            n =>
                hooks +
                owner +
                "function work(log: mut<Log>, a: int32): int32 {\n" +
                rows(n, i => `{ const m = new Mark(log); if (a === ${i}) return ${i}; }`) +
                "\nreturn 0;\n}\nexport function f(a: int32): int32 { let log = new Log(); return work(log, a) + log.n; }",
        ],
        open: [
            60,
            n =>
                hooks +
                "class Hold { a: int32; constructor(a: int32) { this.a = a; } @drop end(this: mut<Hold>): void { this.a = 0; } }\n" +
                body(
                    "a: int32",
                    rows(n, i => `const h${i} = new Hold(a);\nif (a === ${i}) return h${i}.a;`),
                ),
        ],
        live: [
            300,
            n =>
                body(
                    "a: int32",
                    rows(n, i => `let v${i} = a + ${i};`) +
                        "\nlet s = a;\n" +
                        rows(n, i => `if (s > ${i}) s += 1;`) +
                        "\n" +
                        rows(n, i => `s += v${i};`),
                ),
        ],
        facts: [
            200,
            n =>
                "function read(a: int32): int32 | null { return a > 0 ? a : null; }\n" +
                body(
                    "a: int32",
                    "let s = a;\n" +
                        rows(n, i => `let v${i} = read(a);\nif (v${i} === null) return ${i};`) +
                        "\n" +
                        rows(n, i => `if (s > ${i}) s += v${i};`),
                ),
        ],
        borrowed: [
            200,
            n =>
                point +
                body(
                    "a: int32",
                    "let s = a;\n" +
                        rows(n, i => `let p${i} = new Point(a, ${i});\nlet m${i}: mut<int32> = p${i}.x;`) +
                        "\n" +
                        rows(n, i => `if (s > ${i}) m${i} = s;`),
                ),
        ],
        flags: [
            200,
            n =>
                point +
                "function take(p: owned<Point>): int32 { return p.x; }\n" +
                body(
                    "a: int32",
                    "let s = a;\n" +
                        rows(n, i => `const p${i} = new Point(a, ${i});`) +
                        "\n" +
                        rows(n, i => `if (s > ${i}) s += take(move(p${i}));`),
                ),
        ],
        returns: [500, n => body("a: int32", "let s = a;\n" + rows(n, i => `if (s === ${i}) return ${i};\ns += 1;`))],
        methods: [
            500,
            n =>
                "class Big {\nn: int32;\nconstructor() { this.n = 0; }\n" +
                rows(
                    n,
                    i =>
                        `m${i}(this: mut<Big>, a: int32): int32 { this.n += a; return ${i === 0 ? "a" : `this.m${i - 1}(a)`}; }`,
                ) +
                `\n}\nexport function f(a: int32): int32 { let b = new Big(); return b.m${n - 1}(a); }`,
        ],
        handlers: [
            500,
            n =>
                body(
                    "a: int32",
                    "let s = a;\n" + rows(n, i => `try { s = ${i} / s; } catch { s = ${i}; } finally { s += 1; }`),
                ),
        ],
        constants: [
            500,
            n =>
                constants +
                "function twice(n: int32): int32 { return n * 2; }\n" +
                rows(n, i => `const c${i}: int32 = comptime(twice(${i}));`) +
                "\nexport function f(): int32 { return c0" +
                rows(n - 1, i => ` + c${i + 1}`) +
                "; }",
        ],
        evaluation: [
            2000,
            n =>
                constants +
                `function count(n: int32): int32 { let s = 0; for (let i = 0; i < n; i += 1) s += i % 7; return s; }\nconst c: int32 = comptime(count(${n}));\nexport function f(): int32 { return c; }`,
        ],
        elements: [
            4000,
            n =>
                `export function f(i: uint32): int32 { const a: int32[${n}] = [` +
                Array.from({ length: n }, (_, i) => i).join(", ") +
                "]; return a[i]; }",
        ],
        text: [500000, n => 'export function f(): string { return "' + "text \\n".repeat(n / 5) + '"; }'],
        findings: [1000, n => rows(n, i => `export function f${i}(a: int32): int32 { return a > ${i}; }`)],
    }),
);

function modules(n) {
    const files = Array.from({ length: n }, (_, i) => [
        "m" + i + ".ts",
        (i === 0 ? "" : `import { f${i - 1} } from "./m${i - 1}.js";\n`) +
            `export function f${i}(a: int32): int32 { return ${i === 0 ? "a" : `f${i - 1}(a) + ${i}`}; }\n`,
    ]);
    return files.reverse();
}

function project(files) {
    const moduleOf = ([module, text]) => ({
        instance: "app",
        module,
        logical: module,
        path: module,
        bytes: Buffer.from(text),
    });
    return {
        modules: files.map(moduleOf),
        roots: [["app", files[0][0]]],
        library: true,
        maps: [],
        limits,
        exports: { roots: [["app", files[0][0]]] },
        worker: false,
        providers: [],
        files: {},
        runs: [],
    };
}

export const shapeNames = ["modules", ...shapes.keys()];
export function shapeSize(name) {
    return name === "modules" ? 400 : shapes.get(name)[0];
}

export function shape(name, n) {
    return project(name === "modules" ? modules(n) : [["main.ts", shapes.get(name)[1](n)]]);
}
