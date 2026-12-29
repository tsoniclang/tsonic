// The compiler evaluates the calls of the cases, and gets what a program gets.
import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluated, evaluationProblems } from "./evaluation.mjs";
import { inBytes } from "./bytes.mjs";
import { compiler, current } from "./current.mjs";
import { projectOf, readCases } from "./read.mjs";
import { bitsOf, halves, numberOf, shortestText } from "./shortest.mjs";

test("a call is read from the declaration, and an error without a text is still an error", () => {
    const source =
        '// function run(\nexport function run(): int32 { return 1; }\nexport function stop(): void { throw new Error(""); }';
    const of = (...calls) => evaluated({ source, library: true, calls }).map(({ code, at }) => code + " " + at);
    assert.deepEqual(of({ call: "run", gives: 1 }, { call: "stop", throws: "" }), []);
    assert.deepEqual(of({ call: "run", throws: "" }, { call: "run", gives: 2 }), [
        "CONST04 checked0",
        "CONST04 checked1",
    ]);
    assert.throws(() => of({ call: "missing", gives: 1 }), /no function missing/);
});

test("the interpreter checks the public alias even through another file", () => {
    const body = "function add(ns: mut<int32[]>): uint32 { ns.push(7); return ns.len(); }";
    const direct = { source: body + " export { add as run };" };
    const forwarded = {
        modules: [
            { instance: "app", module: "entry", logical: "entry.ts", text: 'export { bump as run } from "./lib";' },
            { instance: "app", module: "other", logical: "other.ts", text: "export function run(): void {}" },
            { instance: "app", module: "lib", logical: "lib.ts", text: body + " export { add as bump };" },
        ],
    };
    const imported = {
        modules: [
            {
                instance: "app",
                module: "entry",
                logical: "entry.ts",
                text: 'import { bump as f } from "p"; export { f as run };',
            },
            { instance: "pkg", module: "lib", logical: "lib.ts", text: body + " export { add as bump };" },
        ],
        maps: [["app", "p", ["pkg", "lib"]]],
    };
    for (const content of [direct, forwarded, imported]) {
        const check = gives => evaluated({ ...content, library: true, calls: [{ call: "run", with: [[]], gives }] });
        assert.deepEqual(check(1), []);
        assert.deepEqual(check(0), [{ code: "CONST04", at: "checked0" }]);
    }
});

test("a mutable input gets a new place for each call", () => {
    const source = "export function add(ns: mut<int32[]>): uint32 { ns.push(7); return ns.len(); }";
    const compare = gives => evaluated({ library: true, source, calls: [{ call: "add", with: [[]], gives }] });
    assert.deepEqual(compare(1), []);
    assert.deepEqual(compare(2), [{ code: "CONST04", at: "checked0" }]);
});

test("the interpreter checks fixed array lengths, also behind another dimension", () => {
    const source = "export function run(): (int32[2])[1] { return [[3, 5]]; }";
    const compare = gives => evaluated({ library: true, source, calls: [{ call: "run", gives }] });
    assert.deepEqual(compare([[3, 5]]), []);
    for (const wrong of [[], [[3]], [[3, 4]]]) {
        assert.deepEqual(compare(wrong), [{ code: "CONST04", at: "checked0" }]);
    }
});

test("a task is refused at its own constant, even when its result would be a list", () => {
    const source =
        "export async function later(): Task<int32[]> { return [2]; } export function now(): int32 { return 3; }";
    const late = { call: "later", gives: [2], evaluation: "CONST03" },
        now = { call: "now", gives: 3 };
    const check = (...calls) => evaluationProblems({ source, library: true, calls });
    assert.deepEqual(check(late, now), []);
    assert.deepEqual(check(now, late), []);
    assert.equal(check({ call: "later", gives: [2] }).length, 1);
    assert.equal(check({ ...late, evaluation: "CODE03" }).length, 1);
    assert.equal(check({ ...now, evaluation: "CONST03" }).length, 1);
    assert.equal(check({ call: "later", gives: [2] }, { ...now, evaluation: "CONST03" }).length, 1);
    assert.equal(check(late, { ...now, gives: 4 }).length, 1);
});

test("a call with a text beyond ASCII has the same result in a compiler with texts in UTF-8", async () => {
    const other = compiler((await inBytes()).api, null),
        wrong = [];
    let count = 0;
    for (const { name, content } of await readCases()) {
        if (
            content.calls === undefined ||
            !/[^\0-\x7f]/.test(JSON.stringify([content.source ?? content.modules, content.calls]))
        ) {
            continue;
        }
        count += content.calls.length;
        const [expected, found] = [current, other].map(by => JSON.stringify(evaluated(content, by)));
        if (found !== expected) {
            wrong.push(`${name} ${found} and not ${expected}`);
        }
    }
    // Exercise both sides of every UTF-8 width boundary and mixed UTF-16 widths.
    const scalars = [0x7f, 0x80, 0x7ff, 0x800, 0xd7ff, 0xe000, 0xffff, 0x10000, 0x10ffff];
    const calls = scalars.flatMap(a =>
        scalars.map(b => {
            const value = String.fromCodePoint(a, 0x301, b);
            return { call: "mark", with: [value], gives: "木" + value + "𐀀" };
        }),
    );
    const mixed = {
        source: 'export function mark(value: string): string { return "木" + value + "𐀀"; }',
        library: true,
        calls,
    };
    for (const by of [current, other]) {
        assert.deepEqual(evaluated(mixed, by), []);
    }
    count += calls.length;
    assert.deepEqual(wrong, []);
    assert.ok(count > 100, count + " calls");
});

// Numbers that repeat from run to run.
function* bits(seed) {
    let state = seed;
    while (true) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        const high = state;
        state = (Math.imul(state ^ (state >>> 15), 1664525) + 1013904223) >>> 0;
        yield [high, state];
    }
}

const view = new DataView(new ArrayBuffer(8));
function double([high, low]) {
    view.setUint32(0, high);
    view.setUint32(4, low);
    return view.getFloat64(0);
}
function single([high]) {
    view.setUint32(0, high);
    return view.getFloat32(0);
}

test("the text that the tests expect of a number is that of JavaScript", () => {
    const random = bits(7),
        wrong = [];
    const check = value => {
        if (Number.isFinite(value) && shortestText("double", value) !== (Object.is(value, -0) ? "-0" : String(value))) {
            wrong.push(String(value));
        }
    };
    for (const value of halves("double", 40)) {
        check(value);
    }
    for (let bit = 0n; bit < 64n; bit += 1n) {
        for (const by of [-1n, 0n, 1n]) {
            check(numberOf("double", (1n << bit) + by));
        }
    }
    for (let i = 0; i < 20000; i += 1) {
        check(double(random.next().value));
    }
    // Two texts with equally many digits, and the even one is the text.
    for (const [value, text] of [
        [2097152.25, "2097152.2"],
        [2097152.75, "2097152.8"],
    ]) {
        assert.equal(shortestText("single", value), text);
    }
    assert.equal(numberOf("single", bitsOf("single", 0.5)), 0.5);
    assert.deepEqual(wrong, []);
});

test("a decimal literal formats back to its shortest round-trip spelling", () => {
    const random = bits(20261223),
        rows = [];
    const add = (type, value, text) => {
        if (Number.isFinite(value)) {
            rows.push(`    if (shown${type}(${text}) !== "${text}") throw new Error("${text}");`);
        }
    };
    for (const value of [
        1,
        10,
        1e21,
        1e20,
        1e-6,
        1e-7,
        5e-324,
        2 ** 1023,
        2 ** -1022,
        2 ** 53,
        2 ** 89,
        9007199254740993,
        4.35,
        0.3,
    ]) {
        add("Double", value, String(value));
    }
    // The limits of the types, the powers of two, where the next number is nearer on one side, and the middle between two texts.
    const singles = [...halves("single", 12), 1e-45, 2 ** -126, 3.4028234663852886e38],
        doubles = [...halves("double", 12)];
    for (let power = -149; power < 128; power += 5) {
        singles.push(2 ** power);
    }
    for (let power = -1074; power < 1024; power += 31) {
        doubles.push(2 ** power);
    }
    for (const value of singles) {
        add("Single", value, shortestText("single", value));
    }
    for (const value of doubles) {
        add("Double", value, String(value));
    }
    for (let i = 0; i < 2000; i += 1) {
        const pair = random.next().value,
            wide = double(pair),
            narrow = single(pair);
        add("Double", wide, String(wide));
        add("Double", pair[0] / 1000, String(pair[0] / 1000));
        add("Single", narrow, Number.isFinite(narrow) ? shortestText("single", narrow) : "");
    }
    assert.ok(singles.length > 150 && doubles.length > 150);
    const parts = [];
    for (let i = 0; i < rows.length; i += 100) {
        parts.push(
            `function check${i}(): boolean {\n${rows.slice(i, i + 100).join("\n")}\n    return true;\n}\nconst checked${i}: boolean = check${i}();`,
        );
    }
    const text = `function shownDouble(value: float64): string { return \`\${value}\`; }
function shownSingle(value: float32): string { return \`\${value}\`; }
${parts.join("\n")}
export function run(): void {}`;
    const outcome = current.check(projectOf({ source: text, library: true }));
    assert.deepEqual(outcome, { accepted: ["run"] });
});
