import assert from "node:assert/strict";
import test from "node:test";
import { emit } from "./source.mjs";
import * as api from "@tsonic/rust";
import { sourceProject } from "../support/adapter.mjs";
import { runClient, application, build, execute } from "../support/build.mjs";

const keywords = [
    "as async await break const continue crate dyn else enum extern false fn for if impl in let loop match",
    "mod move mut pub ref return self Self static struct super trait true type unsafe use where while",
    "abstract become box do final gen macro override priv try typeof unsized virtual yield",
]
    .join(" ")
    .split(" ");
const unusual = ["_", "$x", "ts0_36_120_"];
const words = [...keywords, ...unusual];
const restricted = new Set(
    "await break const continue else enum false for if in let return static super true while do try typeof yield".split(
        " ",
    ),
);

function external(name) {
    if (["crate", "Self", "self", "super", "_"].includes(name)) {
        return "_" + name;
    }
    if (unusual.includes(name)) {
        return name === "$x" ? "_x" : "source_" + name;
    }
    return "r#" + name;
}

test("Rust reserved words remain distinct as exports and as fields of one type", () => {
    const fields = words.map(k => k + ": int32").join("; ");
    // The constructor follows RecordLayout (part 2 §3). Exercise a different source order.
    const values = words.toSorted().map(k => words.indexOf(k) + 1);
    const aliases = words.map((k, i) => `function f${i}(x: Keys): int32 { return x.${k}; } export { f${i} as ${k} };`);
    const source = "export type Keys = {" + fields + "};\n" + aliases.join("\n");
    const collision = emit(source).diagnostic;
    assert.equal(collision.code, "RUST_LINK");
    assert.match(collision.message, /self and Self/);
    const { project, diagnostic } = emit(source, false, false, [], false);
    assert.equal(diagnostic, null);
    const calls = words.map(
        (k, i) => `
        assert_eq!(library::${external(k)}(&keys), ${i + 1});
        assert_eq!(*keys.get_${external(k).replace(/^r#/, "")}(), ${i + 1});`,
    );
    runClient(
        project,
        `fn main() {
        let keys = library::types::Keys::new(${values.join(", ")});
        ${calls.join("\n")}
    }`,
    );
});

test("every legal binding survives in a parameter and local, illegal ones stop before emission", () => {
    const functions = [],
        calls = [];
    for (const [i, name] of words.entries()) {
        const parameter = `export function arg${i}(${name}: int32): int32 { return ${name}; }`;
        const local = `export function val${i}(x: int32): int32 { const ${name} = x; return ${name}; }`;
        if (restricted.has(name)) {
            assert.throws(() => emit(parameter), /SYN05/);
            assert.throws(() => emit(local), /SYN05/);
        } else {
            functions.push(parameter, local);
            calls.push(`assert_eq!(library::arg${i}(library::val${i}(${i})), ${i});`);
        }
    }
    const { project, diagnostic } = emit(functions.join("\n"));
    assert.equal(diagnostic, null);
    runClient(project, `fn main() { ${calls.join("\n")} }`);
});

test("classes named like Rust prelude types coexist with generated uses of those types", () => {
    const types = ["Vec", "Option", "String", "Result"];
    const functions = types.map(
        t => `
export class ${t} { n: int32; constructor(n: int32) { this.n = n; } }
export function make${t}(x: int32[]): ${t} { return new ${t}(x[0]); }
export function read${t}(x: ${t}): int32 | null { return x.n; }`,
    );
    const { project, diagnostic } = emit(functions.join("\n"));
    assert.equal(diagnostic, null);
    const calls = types.map(
        t => `
        let item: library::types::${t} = library::make_${t.toLowerCase()}(&vec![7]).unwrap();
        assert_eq!(library::read_${t.toLowerCase()}(&item), Some(7));`,
    );
    runClient(project, `fn main() { ${calls.join("\n")} }`);
});

const arithmetic = {
    "+": (a, b) => a + b,
    "-": (a, b) => a - b,
    "*": (a, b) => a * b,
    "/": (a, b) => a / b,
    "%": (a, b) => a % b,
    "**": (a, b) => a ** b,
};
const whole = {
    ...arithmetic,
    "&": (a, b) => a & b,
    "|": (a, b) => a | b,
    "^": (a, b) => a ^ b,
    "<<": (a, b) => a << b,
    ">>": (a, b) => a >> b,
    ">>>": (a, b) => a >> b,
};
const compare = {
    "<": (a, b) => a < b,
    "<=": (a, b) => a <= b,
    ">": (a, b) => a > b,
    ">=": (a, b) => a >= b,
    "===": (a, b) => a === b,
    "!==": (a, b) => a !== b,
};

function pairs(type, operations) {
    const integral = type === "uint32";
    const rows = [];
    const domain = n => (integral && typeof n === "bigint" ? BigInt.asUintN(32, n) : n);
    for (const [inside, inner] of Object.entries(operations)) {
        for (const [outside, outer] of Object.entries({ ...operations, ...compare })) {
            // The nested shift counts stay below 32. Neither divisor is zero.
            const args = integral ? [9n, inside === "&" ? 7n : 5n, 2n] : [4, 3, 2];
            const [a, b, c] = args;
            // An operation whose exact result does not fit is outside this table.
            const fits = (operator, n) => !integral || !(operator in arithmetic) || (n >= 0n && n <= 0xffffffffn);
            const add = (body, first, x, second, y) => {
                if (fits(first, x) && fits(second, y)) {
                    rows.push({ args, body, value: domain(y) });
                }
            };
            const left = inner(a, b);
            const right = inner(b, c);
            add(`(a ${inside} b) ${outside} c`, inside, left, outside, outer(domain(left), c));
            add(`a ${outside} (b ${inside} c)`, inside, right, outside, outer(a, domain(right)));
        }
    }
    return rows;
}

function operators(type, rows) {
    const declarations = rows.map(({ body, value }, i) => {
        const result = typeof value === "boolean" ? "boolean" : type;
        return `export function f${i}(a:${type}, b:${type}, c:${type}): ${result} { return ${body}; }`;
    });
    const { project, diagnostic } = emit(declarations.join("\n"));
    assert.equal(diagnostic, null);
    const calls = rows.map(({ body, value, args }, i) => {
        const suffix = type === "float64" ? "f64" : "u32";
        const inputs = args.map(n => n + suffix).join(", ");
        const actual = `library::f${i}(${inputs})` + (project.manifest.exports[i].fails ? ".unwrap()" : "");
        if (type === "float64" && typeof value === "number") {
            return `assert!((${actual} - (${value}f64)).abs() <= 1e-10, "${body}");`;
        }
        return `assert_eq!(${actual}, ${value}, "${body}");`;
    });
    runClient(project, `fn main() { ${calls.join("\n")} }`);
}

test("both nestings of integer arithmetic, bitwise operations, shifts and comparisons", () => {
    operators("uint32", pairs("uint32", whole));
});
test("both nestings of floating operations and comparisons", () => {
    operators("float64", pairs("float64", arithmetic));
});

test("literal bits survive negative zero, a decimal tie and a large integer", () => {
    const { project, diagnostic } = emit(`
export function fraction(): float64 { return 1.5; }
export function roundSingle(): float32 { return 0.1; }
export function subnormal(): float64 { return 4.94e-324; }
export function smallestSingle(): float32 { return 1.40129846e-45; }
export function largest(): float64 { return 1.7976931348623157e308; }
export function negative(): float64 { return -0.0; }
export function tie(): float64 { return 1000000000000000.25; }
export function large(): uint64 { return 18446744073709551615; }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /\b1\.5\b/);
    assert.doesNotMatch(code, /f(?:32|64)::from_bits\(/);
    runClient(
        project,
        `fn main() {
        assert_eq!(library::fraction().to_bits(), 1.5f64.to_bits());
        assert_eq!(library::round_single().to_bits(), 0.1f32.to_bits());
        assert_eq!(library::subnormal().to_bits(), 1);
        assert_eq!(library::smallest_single().to_bits(), 1);
        assert_eq!(library::largest().to_bits(), f64::MAX.to_bits());
        assert_eq!(library::negative().to_bits(), 1u64 << 63);
        assert_eq!(library::tie().to_bits(), 1000000000000000.25_f64.to_bits());
        assert_eq!(library::large(), u64::MAX);
    }`,
    );
});

test("comparisons compose on either side of a boolean operator", () => {
    const functions = [],
        calls = [];
    const combine = { "===": compare["==="], "!==": compare["!=="], "&&": (a, b) => a && b, "||": (a, b) => a || b };
    for (const [relation, evaluate] of Object.entries(compare)) {
        for (const [op, apply] of Object.entries(combine)) {
            for (const left of [true, false]) {
                const name = "compare" + functions.length;
                const body = left ? `(a ${relation} b) ${op} c` : `c ${op} (a ${relation} b)`;
                functions.push(`export function ${name}(a:int32, b:int32, c:boolean):boolean {return ${body};}`);
                for (const [a, b] of [
                    [1, 2],
                    [1, 1],
                    [2, 1],
                ]) {
                    for (const c of [true, false]) {
                        const result = left ? apply(evaluate(a, b), c) : apply(c, evaluate(a, b));
                        calls.push(`assert_eq!(library::${name}(${a}, ${b}, ${c}), ${result});`);
                    }
                }
            }
        }
    }
    const { project, diagnostic } = emit(functions.join("\n"));
    assert.equal(diagnostic, null);
    runClient(project, `fn main() { ${calls.join("\n")} }`);
});

test("a warning in a generated public library fails the client check", () => {
    const { project, diagnostic } = emit("export function read(): int32 { return 1; }");
    assert.equal(diagnostic, null);
    const files = project.files.map(file =>
        file.path === "lib.rs" ? { ...file, text: file.text + "\nuse core::fmt::Write;\n" } : file,
    );
    assert.throws(() => runClient({ ...project, files }, "fn main() {}"), /unused import/);
});

test("the crate covers an uncommon public record getter even with ASCII type and function names", () => {
    const { project, diagnostic } = emit(`
export type Row = { 𐐀: int32 };
export function read(row: Row): int32 { return row.𐐀; }`);
    assert.equal(diagnostic, null);
    const root = project.files.find(row => row.path === "lib.rs").text;
    assert.match(root, /#!\[allow\(uncommon_codepoints\)\]/);
    const types = project.files.find(row => row.path === "app/main.rs").text;
    assert.match(types, /pub fn get_𐐀\(/);
    runClient(project, "fn main() { assert_eq!(library::read(&library::types::Row::new(42)), 42); }");
    const hidden = emit(`
export function read(n: int32): int32 { const row = { 𐐀: n }; return row.𐐀; }`).project;
    assert.match(hidden.files.find(row => row.path === "lib.rs").text, /#!\[allow\(uncommon_codepoints\)\]/);
    const ascii = emit("export function read(n: int32): int32 { const row = { x: n }; return row.x; }").project;
    assert.doesNotMatch(ascii.files.find(row => row.path === "lib.rs").text, /uncommon_codepoints/);
});

test("a long chain of additions compiles", () => {
    const lengths = [2, 112];
    const { project, diagnostic } = emit(
        lengths.map(n => `export function deep${n}(x: int32): int32 { return x${" + 1".repeat(n)}; }`).join("\n"),
    );
    assert.equal(diagnostic, null);
    assert.match(project.files.map(file => file.text).join("\n"), /\n    x \+ 1i32 \+ 1i32\n\}/);
    runClient(
        project,
        `fn main() {
        ${lengths.map(n => `assert_eq!(library::deep${n}(3), ${n + 3});`).join("\n")}
    }`,
    );
});

test("a constructor changes a field after the object exists and the method keeps its spelling", () => {
    const { project, diagnostic } = emit(
        `
class Pair {
    first: int32;
    second: int32;
    constructor(n: int32) { this.first = n; this.second = 3; this.first += this.second; }
    readValue(): int32 { return this.first; }
}
export function main(): void {
    const p = new Pair(1);
    if (p.readValue() !== 4) throw new Error("value");
}`,
        true,
    );
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    const root = project.files.find(file => file.path === "main.rs").text;
    assert.equal(root.match(/#!\[allow\(non_snake_case, non_camel_case_types, non_upper_case_globals\)\]/g)?.length, 1);
    assert.doesNotMatch(body, /allow\((non_snake_case|non_camel_case_types|non_upper_case_globals)\)/);
    assert.match(body, /let first: i32;\s*let second: i32;/);
    assert.match(body, /let mut ([a-zA-Z_]\w*): Pair;[^]*\1\.first = \1\.first \+ \1\.second;\s*\1\s*\}/);
    assert.match(body, /fn read_value\(/);
    assert.equal(body.match(/\bimpl Pair \{/g)?.length, 1);
    assert.doesNotMatch(body, /= \(_v\d+ != 4i32\);/);
});

test("scalar calls and direct results use their granted expressions", () => {
    const { diagnostic, project } = emit(`
        function triple(n: int32): int32 { return n * 3; }
        export function calc(n: int32): int32 { return triple(n) + triple(n + 1); }`);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(body, /\n    \(?\w+ \* 3i32\)?\n\}/);
    assert.match(body, /triple\(n\) \+ triple\(n \+ 1i32\)\s*\}/);
    assert.doesNotMatch(body, /crate::main::triple\b/);
    assert.equal(body.match(/\btriple\(/g)?.length, 3);
});

test("source inputs and locals keep spelling across a Rust keyword and a write", () => {
    const { project, diagnostic } = emit(`
        function bump(n: mut<int32>): void { n += 1; }
        export function add(firstValue: int32): int32 {
            let match = firstValue;
            bump(match);
            return match;
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /first_value: i32/);
    assert.match(code, /let mut r#match = first_value;/);
    assert.match(code, /\bbump\(&mut r#match\)/);
});

test("the loop index leaves an input named at visible", () => {
    const { project, diagnostic } = emit(`
        export function total(at: int32, xs: int32[]): int32 {
            let sum: int32 = 0;
            for (const n of xs) sum += n + at;
            return sum;
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /fn total\(at: i32,/);
    assert.match(code, /for &n in xs \{/);
    assert.match(code, / \+ at\b/);
});

test("scalar fields supply reference identity without a separate stride marker", () => {
    const { project, diagnostic } = emit(`import { reference } from "lang:classes";

        @reference class Row {
            stride: int32;
            match: int32;
            constructor(n: int32) { this.stride = n; this.match = n + 1; }
        }
        export function run(n: int32): int32 {
            const row = new Row(n);
            return row.stride + row.match;
        }`);
    assert.equal(diagnostic, null);
    const types = project.files.find(file => file.path === "app/main.rs").text;
    assert.doesNotMatch(types, /ts0_stride|MaybeUninit/);
    assert.match(types, /pub\(crate\) stride: i32/);
    assert.match(types, /pub\(crate\) r#match: i32/);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(body, /stride: n,\s*r#match: n \+ 1/);
    assert.match(body, /\.r#match/);
});

test("a shared class keeps both type arguments alongside keywords and reserved suffixes", () => {
    const { project, diagnostic } = emit(
        `
        class Cell<T> {
            x: T;
            constructor(x: owned<T>) { this.x = move(x); }
        }
        class Cell_2 { constructor() {} value(): int32 { return 3; } }
        class match { constructor() {} value(): int32 { return 9; } }
        export function main(): void {
            const n = new Cell<int32>(4);
            const truth = new Cell<boolean>(true);
            if (n.x !== 4 || !truth.x || new Cell_2().value() !== 3 ||
                new match().value() !== 9) throw new Error("cell");
        }`,
        true,
    );
    assert.equal(diagnostic, null);
    const types = project.files.find(file => file.path === "app/main.rs").text;
    assert.equal(types.match(/pub struct Cell<T> \{/g)?.length, 1);
    assert.match(types, /impl<T> Cell<T> \{/);
    assert.match(types, /fn new\(x: T\) -> Cell<T>/);
    assert.match(types, /Cell::new\(4i32\)/);
    assert.match(types, /Cell::new\(true\)/);
    assert.doesNotMatch(types, /Cell(?:Int32|Boolean)/);
    assert.match(types, /pub struct Cell2;/);
    assert.match(types, /pub struct Match;/);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(body, /\bCell2::new\(\)/);
    assert.match(body, /\bMatch::new\(\)/);
    const folder = application(project);
    const child = execute(folder, build(folder, false), []);
    assert.equal(child.status, 0, child.stderr);
});

test("module basenames reserve authored suffixes, escape keywords and keep numeric filenames", () => {
    const input = sourceProject(true);
    const modules = {
        "main.ts": `
            import { a } from "./left/piece";
            import { b } from "./right/piece";
            import { c } from "./piece_2";
            import { d } from "./match";
            import { e } from "./std";
            export function main(): void {
                if (a() + b() + c() + d() + e() !== 15) throw new Error("order");
            }`,
        "left/piece.ts": "export function a(): int32 { return 1; }",
        "right/piece.ts": "export function b(): int32 { return 2; }",
        "piece_2.ts": "export function c(): int32 { return 3; }",
        "match.ts": "export function d(): int32 { return 4; }",
        "std.ts": "export function e(): int32 { return 5; }",
    };
    for (const [path, text] of Object.entries(modules)) {
        api.addModule(input, "project", path, Buffer.from(text));
    }
    api.addRoot(input, "project", "main.ts");
    const checked = api.checkSource(input);
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const { project, diagnostic } = api.emitRust(checked.assembly, api.createOptions());
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "main.rs").text;
    const files = [...root.matchAll(/path = "(project\/[^"]+\.rs)"\] mod ([^;]+);/g)];
    assert.deepEqual(files.map(row => row[1]).sort(), [
        "project/main.rs",
        "project/match.rs",
        "project/piece_2.rs",
        "project/std_module.rs",
    ]);
    assert.deepEqual(files.map(row => row[2]).sort(), ["main", "piece_2", "r#match", "std_module"]);
    for (const folder of ["left", "right"]) {
        assert.ok(root.includes(`#[path = "project/${folder}"] mod ${folder} {`), root);
    }
    assert.equal(root.match(/#\[path = "piece.rs"\] pub\(crate\) mod piece;/g)?.length, 2);
    for (const path of Object.keys(modules)) {
        assert.ok(
            project.files.some(
                file => file.path === "project/" + path.replace(/^std\.ts$/, "std_module.ts").replace(/\.ts$/, ".rs"),
            ),
            path,
        );
    }
    const folder = application(project);
    const result = execute(folder, build(folder, false), []);
    assert.equal(result.status, 0, result.stderr);
});

test("an embedded module prefix precedes keyword escaping and must be a reserved identifier", () => {
    const input = sourceProject(false);
    api.addModule(input, "project", "match.ts", Buffer.from("export function read(): int32 { return 1; }"));
    api.addRoot(input, "project", "match.ts");
    const { assembly, diagnostics } = api.checkSource(input);
    assert.ok(assembly, JSON.stringify(diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    options.modulePrefix = "ts0_reader_";
    const { project, diagnostic } = api.emitRust(assembly, options);
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /mod ts0_reader_match;/);
    assert.match(root, /crate::ts0_reader_match::read/);
    for (const prefix of ["user_", "ts0_a::b", "ts0_bad-"]) {
        options.modulePrefix = prefix;
        assert.equal(api.emitRust(assembly, options).diagnostic.code, "RUST_LINK");
    }
});

test("temporary roles leave authored words and their suffixes visible in a traversal", () => {
    const { project, diagnostic } = emit(
        `import { Sequence } from "lang:sequences";

function read(n: int32): int32 { return n; }
function* numbers(): Sequence<int32> { yield 1; yield 2; }
function count(value: int32, value_2: int32, sequence: int32): int32 {
    let result = value;
    for (const item of numbers()) result += item + value_2;
    return read(result) + read(value) + sequence;
}
export function main(): void {
    if (count(2, 4, 1) !== 16) throw new Error("roles");
}`,
        true,
    );
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(body, /fn count\(value: i32, value_2: i32, sequence: i32\)/);
    assert.match(body, /let mut result = value;/);
    assert.match(body, /let item = match /);
    assert.match(body, /fn read\(n: i32\) -> i32 \{\s*n\s*\}/);
    const folder = application(project);
    const result = execute(folder, build(folder, false), []);
    assert.equal(result.status, 0, result.stderr);
});

test("file imports group the two local aliases by module and preserve literal text", () => {
    const input = sourceProject(true);
    const modules = {
        "first.ts":
            "export function count(): int32 { return 1; } export function twice(x: int32): int32 { return x + x; }",
        "second.ts": "export function count(): int32 { return 7; }",
        "main.ts": [
            'import { count as left, twice } from "./first";',
            'import { count as right } from "./second";',
            "export function main(): void {",
            '    if (twice(left()) + twice(right()) !== 16) throw new Error("crate::first::twice");',
            "}",
        ].join("\n"),
    };
    for (const [path, text] of Object.entries(modules)) {
        api.addModule(input, "project", path, Buffer.from(text));
    }
    api.addRoot(input, "project", "main.ts");
    const checked = api.checkSource(input);
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const { project, diagnostic } = api.emitRust(checked.assembly, api.createOptions());
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "project/main.rs").text;
    assert.equal(body.match(/^use crate::first::\{(?:count as left, twice|twice, count as left)\};$/gm)?.length, 1);
    assert.equal(body.match(/^use crate::second::count as right;$/gm)?.length, 1);
    assert.equal(body.match(/\btwice\(/g)?.length, 2);
    assert.match(body, /\bleft\(\)/);
    assert.match(body, /\bright\(\)/);
    assert.doesNotMatch(body, /crate::(first|second)::count\(\)/);
    assert.match(body, /"crate::first::twice"/);
    const folder = application(project);
    const result = execute(folder, build(folder, false), []);
    assert.equal(result.status, 0, result.stderr);
});

test("a parameter hides a runtime generic function and the alias keeps its type arguments", () => {
    const { project, diagnostic } = emit(
        `
function ratio(divide: int32): int32 { return 42 / divide; }
export function main(): void { if (ratio(7) !== 6) throw new Error("ratio"); }`,
        true,
    );
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(body, /fn ratio\(divide: i32\)/);
    assert.doesNotMatch(body, /^use .*::divide;/m);
    assert.match(body, /^use tsonic_runtime::number::i32::divide as i32_divide;$/m);
    assert.match(body, /i32_divide::<false>\(42i32, divide\)/);
    const folder = application(project);
    const result = execute(folder, build(folder, false), []);
    assert.equal(result.status, 0, result.stderr);
});

test("one Rust 2024 client uses all keyword modules, types, functions, fields and locals", () => {
    const input = sourceProject(true);
    const imports = [],
        checks = [];
    for (const [i, word] of keywords.entries()) {
        api.addModule(
            input,
            "project",
            word + ".ts",
            Buffer.from("export function input" + i + "(): int32 { return " + (i + 1) + "; }"),
        );
        imports.push("import { input" + i + ' } from "./' + word + '";');
        checks.push("if (input" + i + "() !== " + (i + 1) + ') throw new Error("keyword");');
    }
    const source = imports.join("\n") + "\nexport function main(): void {\n" + checks.join("\n") + "\n}";
    api.addModule(input, "project", "main.ts", Buffer.from(source));
    api.addRoot(input, "project", "main.ts");
    const checked = api.checkSource(input);
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    options.styleNames = false;
    const { project, diagnostic } = api.emitRust(checked.assembly, options);
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "main.rs").text;
    const modules = new Map(
        [...root.matchAll(/path = "project\/([^"]+)\.rs"\] mod ([^;]+);/g)].map(row => [row[1], row[2]]),
    );
    for (const word of keywords) {
        const stem = external(word).replace(/^r#/, "");
        const name = modules.get(stem);
        assert.equal(name, external(word));
        const file = project.files.find(file => file.path === "project/" + stem + ".rs");
        // Some Rust keywords are illegal declarations in the source language.
        // Exercise their emitted token in every Rust namespace in the same crate.
        file.text +=
            "\n#[allow(non_camel_case_types, non_snake_case)]\nmod uses {\n" +
            "    pub type " +
            name +
            " = i32;\n" +
            "    struct Record { " +
            name +
            ": " +
            name +
            " }\n" +
            "    pub const fn " +
            name +
            "(" +
            name +
            ": " +
            name +
            ") -> " +
            name +
            " {\n" +
            "        let record = Record { " +
            name +
            " };\n" +
            "        let " +
            name +
            " = record." +
            name +
            ";\n" +
            "        " +
            name +
            "\n    }\n    const _: i32 = " +
            name +
            "(9);\n}\n";
    }
    const folder = application(project);
    const result = execute(folder, build(folder, false), []);
    assert.equal(result.status, 0, result.stderr);
});

test("authored underscore words reserve the exact name before a path keyword", () => {
    const { project, diagnostic } = emit(
        "export type Names = { self: int32; _self: int32; _self_2: int32 };\n" +
            "function read(input: Names): int32 { return input.self + input._self + input._self_2; }\n" +
            "function add(self: int32, _self: int32, _self_2: int32): int32 { return self + _self + _self_2; }\n" +
            "function keep(): int32 { return 9; }\n" +
            "export { read as self, keep as _self, add as _self_2 };",
    );
    assert.equal(diagnostic, null);
    const body = project.files.map(file => file.text).join("\n");
    assert.match(body, /_self_field: i32/);
    assert.match(body, /fn add\(_self_value: i32, _self: i32, _self_2: i32\)/);
    assert.match(body, /read as _self_3;/);
    runClient(
        project,
        "fn main() { let n = library::types::Names::new(1, 2, 4); assert_eq!(library::_self_3(&n), 7); assert_eq!(library::_self(), 9); assert_eq!(library::_self_2(1, 2, 4), 7); }",
    );
});

test("authored labels survive nested transfer and preserve the counter step", () => {
    const { project, diagnostic } = emit(`
        export function skip(n: int32): int32 {
            let total: int32 = 0;
            again: for (let i: int32 = 0; i < n; i += 1) {
                inner: while (true) {
                    if (i === 1) continue again;
                    if (i === 3) break again;
                    total += 1;
                    break inner;
                }
            }
            return total;
        }`);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(body, /'again: (?:loop|while|for)/);
    assert.doesNotMatch(body, /'inner:|unused_labels/);
    assert.match(body, /break 'again;/);
    assert.match(body, /break;/);
    runClient(project, "fn main() { assert_eq!(library::skip(6), 2); }");
});

test("a step block keeps both the local break and the continuation on their own loop", () => {
    const { project, diagnostic } = emit(`
        export function rounds(n: int32): int32 {
            let done: int32 = 0;
            for (let i: int32 = 0; i < n; i += 2) {
                if (i === 2) continue;
                if (i === 6) break;
                done += i;
            }
            return done;
        }`);
    assert.equal(diagnostic, null);
    runClient(project, "fn main() { assert_eq!(library::rounds(10), 4); }");
});

test("a payload moved out of a local option keeps the owning binding", () => {
    const { project, diagnostic } = emit(`
        function list(present: boolean): int32[] | null {
            if (present) return [7];
            return null;
        }
        function take(present: boolean): int32[] | null {
            const saved = list(present);
            if (saved !== null) return move(saved);
            return null;
        }
        export function run(present: boolean): int32 {
            const result = take(present);
            if (result === null) return 0;
            return result[0];
        }`);
    assert.equal(diagnostic, null);
    runClient(
        project,
        "fn main() { assert_eq!(library::run(true).unwrap(), 7); assert_eq!(library::run(false).unwrap(), 0); }",
    );
});

test("conditional work stays on the right of native boolean operators", () => {
    const { project, diagnostic } = emit(`
        type Count = { n: int32 };
        function hit(state: mut<Count>, answer: boolean): boolean {
            state.n += 1;
            return answer;
        }
        export function score(a: boolean, b: boolean, c: boolean): int32 {
            let state: Count = { n: 0 };
            if ((a || hit(state, b)) && hit(state, c)) state.n += 10;
            return state.n;
        }
        export function present(a: int32 | null, b: int32 | null): boolean {
            return a !== null && b === null;
        }`);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(body, /\|\|/);
    assert.match(body, /&&/);
    assert.doesNotMatch(body, /if if |else \{ false \}/);
    assert.match(body, /\.is_some\(\) && .*\.is_none\(\)/);
    runClient(
        project,
        `fn main() {
        assert_eq!(library::score(false, false, true), 1);
        assert_eq!(library::score(true, false, true), 11);
        assert_eq!(library::score(false, true, false), 2);
        assert_eq!(library::score(false, true, true), 12);
        assert!(library::present(Some(1), None));
        assert!(!library::present(None, None));
    }`,
    );
});

test("character ranges keep their precedence with a typed peer on either side", () => {
    const { project, diagnostic } = emit(`
        export function named(part: string): boolean {
            for (const ch of part) {
                const code = ch.code;
                const letter = (code >= 65 && code <= 90) || (97 <= code && code <= 122);
                if (!letter && !(code >= 48 && code <= 57) && code !== 43) return false;
            }
            return true;
        }`);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(body, /fn named\(part: &Text\)/);
    assert.match(body, /let code = ch as u32;/);
    assert.match(body, /let letter = \(code >= 65 && code <= 90\) \|\| \(97 <= code && code <= 122\);/);
    assert.match(body, /if !letter && !\(code >= 48 && code <= 57\) && code != 43 \{/);
});

test("Rust styles the consumer alias, paths, entry and named static together unless switched off", () => {
    const source = sourceProject(false);
    api.addModule(
        source,
        "project",
        "http-tools/getCount.ts",
        Buffer.from(`
        export const settingsName: int32[] = [20, 22];
        export function readData(indexValue: uint32): int32 { return settingsName[indexValue]; }`),
    );
    api.addModule(
        source,
        "project",
        "readTotal.ts",
        Buffer.from(`
        import { readData as readValue } from "./http-tools/getCount";
        export function readTotal(): int32 {
            const initialValue = readValue(0);
            return initialValue + readValue(1);
        }`),
    );
    api.addRoot(source, "project", "readTotal.ts");
    const { assembly, diagnostics } = api.checkSource(source);
    assert.ok(assembly, JSON.stringify(diagnostics));
    for (const styled of [true, false]) {
        const options = api.createOptions();
        if (!styled) {
            options.styleNames = false;
        }
        api.selectEntry(options, 0);
        const { project, diagnostic } = api.emitRust(assembly, options);
        assert.equal(diagnostic, null);
        const name = styled ? "read_total" : "readTotal";
        assert.equal(project.manifest.exports[0].symbol, name);
        const main = project.files.find(row => row.path === `project/${name}.rs`);
        const file = project.files.find(
            row => row.path === (styled ? "project/http_tools/get_count.rs" : "project/http_tools/getCount.rs"),
        );
        assert.ok(main && file, JSON.stringify(project.manifest.files));
        assert.ok(main.text.includes(styled ? "read_data as read_value" : "readData as readValue"), main.text);
        assert.ok(file.text.includes(styled ? "static SETTINGS_NAME:" : "static settingsName:"), file.text);
        runClient(project, `fn main() { assert_eq!(library::${name}().unwrap(), 42); }`);
    }
});

test("a public style collision identifies both source declarations", () => {
    const { project, diagnostic } = emit(
        "export function readKey(): int32 { return 1; } export function read_key(): int32 { return 2; }",
    );
    assert.equal(project, null);
    assert.equal(diagnostic.code, "RUST_LINK");
    assert.match(diagnostic.message, /readKey/);
    assert.match(diagnostic.message, /read_key/);
});

test("the first output of a statement carries its leading comment and authored break", () => {
    const { project, diagnostic } = emit(`export function measure(n: int32): int32 {
    const first = n + 2;

    // Count the remaining pairs.
    const total = first + 3; // one extra row

    return total;
}`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(
        code,
        /let first[^\n]*;\n\n    \/\/ Count the remaining pairs\.\n    let total[^\n]*; \/\/ one extra row\n[ \t]*\n    total/,
    );
    runClient(project, "fn main() { assert_eq!(library::measure(37), 42); }");
});

test("a conditional read of optional record fields lends the selected owner through nested tests", () => {
    const { project, diagnostic } = emit(`export type Key = { position: uint32 };
export type Row = { yes: Key | null; no: Key | null };
export function pick(row: Row, first: boolean, last: boolean): uint32 {
    const owner = first ? row.no : row.yes;
    const other = last ? row.no : first ? row.yes : row.no;
    if (owner === null) return 0;
    if (other !== null && other.position === owner.position) return 9;
    return owner.position;
}`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /let owner(?:: Option<&Key>)? = if /);
    assert.match(code, /row\.no\.as_ref\(\)/);
    assert.doesNotMatch(code, /(?:Clone::clone|\.clone\(\))/);
    runClient(
        project,
        `use library::types::{Key, Row};
fn main() {
    let row = Row::new(Some(Key::new(7)), None);
    assert_eq!(library::pick(&row, true, false), 7);
    assert_eq!(library::pick(&row, true, true), 9);
    assert_eq!(library::pick(&row, false, false), 0);
}`,
    );
});

test("a successful optional edge shares its payload after an early return", () => {
    const { project, diagnostic } = emit(`
        type Pair = { left: uint32, right: uint32 };
        function total(pair: Pair | null): uint32 {
            if (pair === null) { return 0; }
            return pair.left + pair.right;
        }
        function direct(pair: Pair | null): uint32 {
            if (pair === null) return 0;
            return pair.left + pair.right;
        }
        export function run(): uint32 {
            const pair: Pair = {left: 19, right: 23};
            return total(pair) + total(null) + direct(pair) + direct(null);
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /let Some\((\w+)\) = pair else \{[\s\S]*?\1\.left \+ \1\.right/);
    assert.doesNotMatch(code, /\.unwrap\(\)|unreachable!\(\)/);
    assert.equal(code.match(/let Some\(\w+\) = pair else \{/g)?.length, 2);
    runClient(project, "fn main() { assert_eq!(library::run(),84); }");
});

test("a tested enum lends a single pattern binding in the selected arm", () => {
    const { project, diagnostic } = emit(`
        type Pair = { left: uint32, right: uint32 };
        function total(pair: Pair | string): uint32 {
            if (is<Pair>(pair)) { return pair.left + pair.right; }
            return 0;
        }
        export function run(): uint32 {
            const pair: Pair = {left: 19, right: 23};
            return total(pair) + total("other");
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /if let \w+::Pair\((\w+)\) = pair \{[\s\S]*?\1\.left \+ \1\.right/);
    assert.doesNotMatch(code, /unreachable!\(\)/);
    runClient(project, "fn main() { assert_eq!(library::run(),42); }");
});

test("long parameter and argument groups break at resolved names", () => {
    const names = [
        "firstSample",
        "secondSample",
        "thirdSample",
        "fourthSample",
        "fifthSample",
        "sixthSample",
        "seventhSample",
        "eighthSample",
        "ninthSample",
    ];
    const inputs = names.map(n => n + " : int32").join(", ");
    const { project, diagnostic } = emit(
        "function choose(" +
            inputs +
            "): int32 { return firstSample + ninthSample; }\n" +
            "export function run(" +
            inputs +
            "): int32 { const result = choose(" +
            names.join(", ") +
            "); const answer = result + 1; return answer; }",
    );
    assert.equal(diagnostic, null);
    const file = project.files.find(f => f.path === "app/main.rs");
    const text = file.text;
    const answer = file.authored.find(site => site.word === "answer" && site.declaration);
    assert.match(text.split("\n")[answer.line - 1], /let answer = /);
    assert.match(text, /fn run\(\n    first_sample: i32,\n/);
    assert.match(text, /\n    let result = choose\(\n        first_sample,\n/);
    assert.deepEqual(
        text.split("\n").filter(s => s.length > 120),
        [],
    );
    runClient(project, "fn main() { assert_eq!(library::run(19,2,3,4,5,6,7,8,23),43); }");
});

test("type import aliases cannot hide Result or None", () => {
    const source = sourceProject(false);
    api.addModule(
        source,
        "project",
        "values.ts",
        Buffer.from(`
        export class Score { value:int32; constructor(n:int32){ this.value=n; } }
        export class Extra { value:int32; constructor(n:int32){ this.value=n; } }
    `),
    );
    api.addModule(
        source,
        "project",
        "read.ts",
        Buffer.from(`
        import { Score as Result, Extra as None } from "./values";
        export function run(ok:boolean): int32 {
            const first = new Result(40);
            const second:None|null = ok ? new None(2) : null;
            if(second===null) throw new Error("no value");
            return first.value + second.value;
        }
    `),
    );
    api.addRoot(source, "project", "read.ts");
    const { assembly, diagnostics } = api.checkSource(source);
    assert.ok(assembly, JSON.stringify(diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    const { project, diagnostic } = api.emitRust(assembly, options);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "project/read.rs").text;
    assert.doesNotMatch(code, /\bas (Result|None)\b/);
    runClient(project, "fn main(){assert_eq!(library::run(true).unwrap(),42);assert!(library::run(false).is_err());}");
});

test("compound exclusions share one proven payload and retain other effects", () => {
    const { project, diagnostic } = emit(`
        type Pair = {left:uint32,right:uint32};
        function sum(pair:Pair|string|null):uint32 {
            if (pair === null || is<string>(pair)) { return 0; }
            return pair.left + pair.right;
        }
        function observed(calls:mut<uint32>):boolean { calls+=1; return false; }
        function side(pair:Pair|string|null,calls:mut<uint32>):uint32{
            if (pair===null || observed(calls) || is<string>(pair)) {return 0;}
            return pair.left;
        }
        export function run():uint32{
            const pair:Pair={left:19,right:23};
            let calls:uint32=0;
            const a=sum(pair)+sum(null)+sum("s");
            const b=side(pair,calls)+side(null,calls);
            return a+b+calls;
        }
    `);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const code = project.files.find(file => file.path === "app/main.rs").text;
    const sum = code.split("fn sum(")[1].split("\n}")[0];
    assert.match(sum, /let Some\(\w+::Pair\((\w+)\)\) = &?pair else \{[\s\S]*?\1\.left \+ \1\.right/);
    assert.doesNotMatch(sum, /unreachable!|matches!/);
    assert.match(code, /\|\| observed\(/);
    runClient(project, "fn main(){assert_eq!(library::run(),62);}");
});

test("an immediate owned return takes the tested payload in the guard", () => {
    const { project, diagnostic } = emit(`
        type Pair = {left:uint32,right:uint32};
        function choose(ok:boolean):Pair|string {
            if (ok) {const pair:Pair={left:19,right:23};return pair;}
            return "missing";
        }
        function take(ok:boolean):Pair {
            const row=choose(ok);
            if (!is<Pair>(row)) {throw new Error("missing");}
            return row;
        }
        export function run(ok:boolean):uint32 {
            const pair=take(ok);
            return pair.left+pair.right;
        }
    `);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const code = project.files.find(file => file.path === "app/main.rs").text;
    const take = code.split("fn take(")[1].split("\n}")[0];
    assert.match(take, /let \w+::Pair\((\w+)\) = row else \{[\s\S]*?Ok\(\1\)/);
    assert.doesNotMatch(take, /unreachable!|matches!|Clone::clone/);
    runClient(project, "fn main(){assert_eq!(library::run(true).unwrap(),42);assert!(library::run(false).is_err());}");
});

test("a shadowed preferred import can use the free declaration name", () => {
    const source = sourceProject(false);
    api.addModule(source, "project", "data.ts", Buffer.from("export function measure():int32 {return 12;}"));
    api.addModule(
        source,
        "project",
        "view.ts",
        Buffer.from(`
        import {measure as readValue} from "./data";
        export function run(read_value:int32):int32 {return readValue()+read_value;}
    `),
    );
    api.addRoot(source, "project", "view.ts");
    const checked = api.checkSource(source);
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    const { project, diagnostic } = api.emitRust(checked.assembly, options);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "project/view.rs").text;
    assert.match(body, /use crate::data::measure;/);
    assert.match(body, /measure\(\) \+ read_value/);
    assert.doesNotMatch(body, /data_read_value/);
    runClient(project, "fn main(){assert_eq!(library::run(30),42);}");
});

test("aliases in a consumer leave an open generic in its declaring module", () => {
    const input = sourceProject(true);
    const modules = {
        "base/identity.ts":
            "export class Id<T> { readonly position: int32; constructor(n: int32) { this.position = n; } }",
        "above.ts": [
            'import { Id } from "./base/identity";',
            "export type TextId = Id<string>;",
            "export type CountId = Id<int32>;",
            "export function add(a: TextId, b: CountId): int32 { return a.position + b.position; }",
        ].join("\n"),
        "main.ts": [
            'import { Id } from "./base/identity";',
            'import { add } from "./above";',
            "export function main(): void { const total = add(new Id<string>(3), new Id<int32>(4)); }",
        ].join("\n"),
    };
    for (const [path, text] of Object.entries(modules)) {
        api.addModule(input, "project", path, Buffer.from(text));
    }
    api.addRoot(input, "project", "main.ts");
    const checked = api.checkSource(input);
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const { project, diagnostic } = api.emitRust(checked.assembly, api.createOptions());
    assert.equal(diagnostic, null);
    const definitions = project.files.filter(file => /\bstruct (?:TextId|CountId|Id)</.test(file.text));
    assert.deepEqual(
        definitions.map(file => file.path),
        ["project/base/identity.rs"],
    );
    assert.match(definitions[0].text, /\bstruct Id</);
    const folder = application(project);
    const result = execute(folder, build(folder, false), []);
    assert.equal(result.status, 0, result.stderr);
});
