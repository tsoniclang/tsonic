import { addSchema, graphImports } from "../project/graph-schema.mjs";
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "./build.mjs";

let api;
before(async () => {
    api = await compileClient("test/program/ownership/loans.tsonic.ts", { roots: ["src/index.ts"] });
});

// The modules and the roots in the order in which they stand here.
function check(modules, roots, depth = 128, work = 100000000) {
    const project = api.createProject(false);
    addSchema(api, project);
    api.limitSource(project, 20, 1000000, 100000, 100);
    api.limitAnalysis(project, depth, work, 1000);
    api.limitEvaluation(project, 1000000, 128, 1000000);
    for (const [name, source] of modules) {
        api.addModule(project, "app", name + ".ts", Buffer.from(source + graphImports));
    }
    for (const root of roots) {
        api.addRoot(project, "app", root + ".ts");
    }
    return api.checkSource(project);
}

const printer = `export type Text = { text: string, types: TypeReference[] };
function printer(type: TypeAst): Text {
    if (is<BasicType>(type)) return { text: "x => \`\${x}\`", types: [] };
    if (is<ListType>(type)) return { text: \`<E>(x) => { let all = "["; for (const e of x) all += print<E>(e) + ","; return all + "]"; }\`, types: [type.element] };
    let all = "";
    if (is<RecordType>(type)) for (const field of type.fields) all += \` + "\${field.name}=" + print(x.\${field.name})\`;
    if (all === "") throw new Error("this type cannot be printed");
    return { text: 'x => ""' + all, types: [] };
}
export function print<T>(value: T): string { return code<(x: T) => string>(printer(ast<T>()))(value); }`;
const use = 'import { print } from "./print.js"; ';
const modules = [
    ["print", printer],
    [
        "first",
        use +
            "type A = { n: int32, list: string[] }; export function first(): string { return print<A>({ n: 1, list: ['a'] }) + print<int32[]>([1]); }",
    ],
    [
        "second",
        use +
            "type B = { b: { m: int64[] }, s: string }; export function second(): string { return print<B>({ b: { m: [2] }, s: 'b' }) + print<string[][]>([['c']]); }",
    ],
];
const roots = ["first", "second"];

// Every order of a few rows.
function* orders(rows) {
    if (rows.length < 2) {
        yield rows;
        return;
    }
    for (const [i, row] of rows.entries()) {
        for (const rest of orders(rows.filter((_, k) => k !== i))) {
            yield [row, ...rest];
        }
    }
}

function bodies(program) {
    return Array.from({ length: api.bodyCount(program) }, (_, i) => [
        api.bodyText(program, i),
        ...Array.from({ length: api.slotCount(program, i) }, (_, k) => api.slotText(program, i, k)),
    ]);
}

test("the order of the modules and the roots changes neither the texts nor the program", () => {
    const wanted = bodies(check(modules, roots).assembly?.program);
    assert.equal(wanted.filter(([name]) => name === "code").length, 10);
    for (const list of orders(modules)) {
        for (const entry of orders(roots)) {
            assert.deepEqual(bodies(check(list, entry).assembly?.program), wanted);
        }
    }
});

test("the first finding is the same in every order", () => {
    // A set has no text, in both modules and at two types of one place.
    const wrong = modules.map(([name, source]) => [
        name,
        source
            .replace("list: string[] }", "list: string[], m: () => int32 }")
            .replace("list: ['a'] }", "list: ['a'], m: () => 1 }")
            .replace("s: string }", "s: string, m: () => int64 }")
            .replace("s: 'b' }", "s: 'b', m: () => 2 }"),
    ]);
    const found = (list, entry) => {
        const { assembly, diagnostics } = check(list, entry);
        const program = assembly?.program ?? null;
        assert.equal(program, null);
        return [...diagnostics].map(row => [
            row.code,
            row.site.module,
            row.site.start,
            row.site.end,
            [...row.related].map(place => [place.module, place.start]),
        ]);
    };
    const wanted = found(wrong, roots);
    assert.ok(wanted.length > 1);
    for (const list of orders(wrong)) {
        for (const entry of orders(roots)) {
            assert.deepEqual(found(list, entry), wanted);
        }
    }
});

// Each step needs the text of the next one.
const down =
    "function down<N extends comptime<int32>>(): int32 { return code<() => int32>({ text: N === 0 ? '() => 0' : `() => down<${N - 1}>()`, types: [] })(); }\n";
const steps = (count, depth) =>
    check([["down", down + `export function run(): int32 { return down<${count}>(); }`]], ["down"], depth);

test("each round counts one for the depth", () => {
    // The search that finds nothing more does not count.
    assert.ok(steps(23, 24).assembly?.program);
    for (const [count, depth] of [
        [24, 24],
        [23, 23],
    ]) {
        const { limit, assembly } = steps(count, depth);
        const program = assembly?.program ?? null;
        assert.deepEqual([program, limit.dimension, limit.ceiling], [null, "depth", depth]);
    }
});

// The work that the compiler charges for a program.
function workOf(source) {
    let [low, high] = [0, 100000000];
    while (high - low > 1) {
        const middle = (low + high) >> 1;
        if (check([["entry", source]], ["entry"], 128, middle).assembly?.program) {
            high = middle;
        } else {
            low = middle;
        }
    }
    return high;
}

const long = Array.from({ length: 40 }, (_, i) => `n = n * 3 + ${i};`).join(" ");

test("a body that no text needs costs the same whatever the number of the rounds is", () => {
    const other = `function other(): int32 { let n = 1; ${long} return n; } `;
    const cost = count =>
        workOf(other + down + `export function run(): int32 { return down<${count}>() + other(); }`) -
        workOf(
            "function other(): int32 { return 1; } " +
                down +
                `export function run(): int32 { return down<${count}>() + other(); }`,
        );
    assert.ok(cost(2) > 0);
    assert.equal(cost(9), cost(2));
});

test("a function that computes texts costs the same whatever the number of the types in the round is", () => {
    const source = (lines, types) => `type Text = { text: string, types: TypeReference[] };
        function writer(): Text { if (false) { let n = 1; ${lines} } return { text: "x => 1", types: [] }; }
        function f<T>(x: T): int32 { return code<(x: T) => int32>(writer())(x); }
        export function run(): int32 { return ${types.map(type => `f<${type}>(1)`).join(" + ")}; }`;
    const cost = types => workOf(source(long, types)) - workOf(source("", types));
    assert.ok(cost(["int32"]) > 0);
    assert.equal(cost(["int32", "int64", "uint8", "uint16"]), cost(["int32"]));
});
