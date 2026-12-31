import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { compileClient } from "@tsonic/host/build";
import { target } from "../../../build/target.mjs";
import { binary, generate, random } from "../generate.mjs";
import { print } from "../lower.mjs";
import { expected, floatValue, parsed, wideValue } from "../shape.mjs";

const api = await compileClient("test/output/client.ts", { contracts: target.contracts });
const name = wanted => ({ wanted });
const reference = binding => ({ kind: "reference", binding });
const integer = magnitude => ({ kind: "integer", negative: false, magnitude });
const example = value => ({
    kind: "function",
    binding: name("example"),
    parameters: [],
    star: false,
    body: [{ kind: "evaluate", value }],
});
function line(value) {
    const text = print(api, [example(value)]);
    const match = /^function example\(\) \{\n    ([^\n]+)\n\}\n$/.exec(text);
    assert.ok(match, text);
    return match[1];
}

function expressionBody(builder, value) {
    const statement = api.evaluate(builder, value);
    api.gatherStatement(builder, statement);
    api.functionItem(builder, api.nameBinding(builder, "example"), false, api.takeBlock(builder));
}
const routine = (kind, parameters, body, star = false) => ({ kind, star, parameters, body });

function valid(texts) {
    const child = spawnSync(
        process.execPath,
        ["--experimental-vm-modules", "--no-warnings", fileURLToPath(new URL("../validate.mjs", import.meta.url))],
        { input: JSON.stringify(texts), encoding: "utf8", maxBuffer: 1 << 26 },
    );
    assert.equal(child.status, 0, child.stderr);
    return JSON.parse(child.stdout);
}

test("generated modules keep their structure and their names", () => {
    const texts = [];
    for (let seed = 1; seed <= 10000; seed += 1) {
        const items = generate(seed);
        const text = print(api, items);
        texts.push(text);
        assert.equal(JSON.stringify(parsed(text)), JSON.stringify(expected(items)), "seed " + seed + "\n" + text);
    }
    assert.deepEqual(valid(texts), []);
});

test("every pair of operators keeps its grouping", () => {
    const texts = [];
    const [a, b, c] = [1, 2, 3].map(integer);
    for (const outer of binary) {
        for (const inner of binary) {
            for (const value of [
                {
                    kind: "binary",
                    operator: outer,
                    left: { kind: "binary", operator: inner, left: a, right: b },
                    right: c,
                },
                {
                    kind: "binary",
                    operator: outer,
                    left: a,
                    right: { kind: "binary", operator: inner, left: b, right: c },
                },
            ]) {
                const items = [example(value)];
                const text = print(api, items);
                texts.push(text);
                assert.deepEqual(parsed(text), expected(items), text);
            }
        }
    }
    assert.deepEqual(valid(texts), []);
});

test("parentheses appear only where they are needed", () => {
    const sum = { kind: "binary", operator: "+", left: integer(1), right: integer(2) };
    const of = (operator, left, right) => line({ kind: "binary", operator, left, right });
    assert.equal(of("*", sum, integer(3)), "(1 + 2) * 3;");
    assert.equal(of("+", sum, integer(3)), "1 + 2 + 3;");
    assert.equal(of("-", integer(3), sum), "3 - (1 + 2);");
    assert.equal(of("|", sum, integer(0)), "1 + 2 | 0;");
    assert.equal(line({ kind: "member", object: integer(1), name: "x" }), "(1).x;");
    assert.equal(
        line({ kind: "unary", operator: "-", operand: { kind: "integer", negative: true, magnitude: 1 } }),
        "-(-1);",
    );
    assert.equal(line({ kind: "object", fields: [] }), "({});");
});

test("numbers have the value of their bits", () => {
    const r = random(7);
    const patterns = [
        0, 1, 0x7fffffff, 0x80000000, 0xffffffff, 0x7ff00000, 0xfff00000, 0x7ff80000, 0x7f800000, 0xff800000,
        0x000fffff, 0x3ff00000,
    ];
    const cases = patterns.flatMap(high => patterns.map(low => ({ high, low })));
    for (let index = 0; index < 5000; index += 1) {
        cases.push({ high: r.next(), low: r.next() });
    }
    const rows = cases.flatMap(bits =>
        [true, false].flatMap(flag => [
            { kind: "float", single: flag, ...bits },
            { kind: "wide", signed: flag, ...bits },
        ]),
    );
    const printed = eval("[" + rows.map(row => line({ kind: "array", items: [row] }).slice(1, -2)).join(",") + "]");
    rows.forEach((row, index) =>
        assert.ok(
            Object.is(printed[index], row.kind === "float" ? floatValue(row) : wideValue(row)),
            JSON.stringify(row),
        ),
    );
});

test("texts have the value they were built from", () => {
    const scalars = [
        ...Array(0x250).keys(),
        0x2028,
        0x2029,
        0xd7ff,
        0xe000,
        0xfeff,
        0xffff,
        0x10000,
        0x1f600,
        0x10ffff,
    ];
    for (const scalar of scalars) {
        for (const after of ["", "0", "f", '"']) {
            const value = "a" + String.fromCodePoint(scalar) + after;
            const text = line({ kind: "text", value });
            assert.equal((0, eval)(text), value);
            assert.doesNotMatch(text, /[\u0000-\u001f\u2028\u2029]/);
        }
    }
});

test("names stay as written unless they collide", () => {
    const outer = name("value"),
        parameter = name("value"),
        local = name("value"),
        other = name("await"),
        temporary = name(null);
    const body = [
        { kind: "constant", binding: local, value: reference(parameter) },
        { kind: "constant", binding: other, value: reference(outer) },
        { kind: "constant", binding: temporary, value: reference(local) },
        { kind: "return", value: reference(temporary) },
    ];
    const text = print(api, [
        { kind: "constant", binding: outer, value: integer(1) },
        { ...routine("function", [parameter], body), binding: name("Math") },
    ]);
    assert.equal(
        text,
        "const value = 1;\n\nfunction Math(value_2) {\n    const value_3 = value_2;\n    const _await = value;\n" +
            "    const value_4 = value_3;\n    return value_4;\n}\n",
    );
});

test("unused globals leave their names free", () => {
    for (const spelling of ["Float32Array", "Float64Array", "Int32Array", "BigUint64Array"]) {
        const text = print(api, [{ kind: "constant", binding: name(spelling), value: integer(1) }]);
        const emitted = spelling;
        assert.equal(text, `const ${emitted} = 1;\n`);
    }
});

test("native globals and strict words use the next free prefixed spelling", () => {
    const values = ["Math", "_Math", "class", "_class"].map(name);
    const body = values.map((binding, i) => ({ kind: "constant", binding, value: integer(i) }));
    body.push({ kind: "return", value: { kind: "imul" } });
    const code = print(api, [{ ...routine("function", [], body), binding: name("run") }]);
    assert.match(code, /const _Math_2 = 0;/);
    assert.match(code, /const _Math = 1;/);
    assert.match(code, /const _class_2 = 2;/);
    assert.match(code, /const _class = 3;/);
    assert.match(code, /return Math\.imul;/);
});

test("strict module words keep their member and export names in a running program", async () => {
    const reserved = `arguments await break case catch class const continue debugger default delete do else enum eval
        export extends false finally for function if implements import in instanceof interface let new null package
        private protected public return static super switch this throw true try typeof var void while with yield`.split(
        /\s+/,
    );
    const items = [];
    for (const [i, word] of reserved.entries()) {
        const fn = name(word);
        const local = name(word);
        const body = [
            { kind: "constant", binding: local, value: integer(i) },
            { kind: "return", value: { kind: "object", fields: [{ name: word, value: reference(local) }] } },
        ];
        items.push({ ...routine("function", [], body), binding: fn }, { kind: "export", binding: fn, name: word });
    }
    const code = print(api, items);
    const program = await import("data:text/javascript," + encodeURIComponent(code));
    for (const [i, word] of reserved.entries()) {
        assert.ok(code.includes("function _" + word + "()"), word);
        assert.deepEqual(program[word](), { [word]: i });
    }
});

test("jumps share the chosen label spelling, including escaped labels and reserved prefixes", async () => {
    const labels = ["_class", "class", "arguments", "eval", "loop", null].map(wanted => ({ wanted }));
    let body = labels.map(label => ({ kind: "break", label }));
    for (const label of labels.slice().reverse()) {
        body = [{ kind: "group", label, body }];
    }
    const fn = name("run");
    const code = print(api, [
        { ...routine("function", [], body), binding: fn },
        { kind: "export", binding: fn, name: "run" },
    ]);
    for (const text of ["_class", "_class_2", "arguments", "eval", "loop", "loop_2"]) {
        assert.ok(code.includes(text + ": "), code);
        assert.ok(code.includes("break " + text + ";"), code);
    }
    const module = await import("data:text/javascript," + encodeURIComponent(code));
    module.run();
});

test("a name is free again after its block", () => {
    const block = value => ({
        kind: "group",
        label: null,
        body: [{ kind: "constant", binding: name("item"), value: integer(value) }],
    });
    const text = print(api, [{ ...routine("function", [], [block(1), block(2)]), binding: name("run") }]);
    assert.equal(text.match(/const item = /g).length, 2);
});

test("a function can use a binding that is declared after it", () => {
    const later = name("later");
    const body = [
        {
            kind: "constant",
            binding: name("first"),
            value: routine("arrow", [], [{ kind: "return", value: reference(later) }]),
        },
        { kind: "constant", binding: later, value: integer(5) },
    ];
    assert.match(
        print(api, [{ ...routine("function", [], body), binding: name("run") }]),
        /const first = \(\) => later;\n    const later = 5;/,
    );
});

test("nested blocks keep statement order and indentation at every occurrence", () => {
    for (let seed = 1; seed <= 100; seed += 1) {
        const r = random(seed),
            held = name("held");
        const call = value => ({
            kind: "evaluate",
            value: { kind: "assign", target: reference(held), value: integer(value) },
        });
        const guard = body => ({ kind: "if", test: reference(held), yes: body, no: null });
        const runs = [[call(0)]];
        for (let value = 1; value <= 200; value += 1) {
            const own = r.chance(20) ? guard([call(value), call(value + 1)]) : call(value);
            runs.push([own, ...(r.chance(90) ? runs.at(-1) : r.pick(runs))]);
        }
        const block = (depth, shared) => {
            const own = [call(depth)];
            if (depth !== 0) {
                own.push(guard(block(depth - 1, shared)));
            }
            own.push(...r.pick(shared));
            return own;
        };
        const blocks = Array.from({ length: 120 }, () => guard(block(r.below(4), runs)));
        const expected = ["function run(held) {"];
        function visit(rows, indent) {
            for (const row of rows) {
                if (row.kind === "if") {
                    expected.push(indent + "if (held) {");
                    visit(row.yes, indent + "    ");
                    expected.push(indent + "}");
                } else {
                    expected.push(indent + "held = " + row.value.value.magnitude + ";");
                }
            }
        }
        visit(blocks, "    ");
        expected.push("}", "");
        const actual = print(api, [{ ...routine("function", [held], blocks), binding: name("run") }]);
        assert.equal(actual, expected.join("\n"), "seed " + seed);
    }
});

test("a binding used outside its scope stops the printer", () => {
    const lost = name("lost");
    const inside = {
        ...routine("function", [], [{ kind: "constant", binding: lost, value: integer(1) }]),
        binding: name("run"),
    };
    assert.throws(() => print(api, [inside, example(reference(lost))]), /outside its scope/);
});

test("a chain of 100,000 operators needs no deep stack", () => {
    const builder = api.createBuilder();
    let id = api.integer(builder, false, 0);
    for (let index = 1; index <= 100000; index += 1) {
        id = api.binary(builder, "+", id, api.integer(builder, false, 1));
    }
    expressionBody(builder, id);
    assert.equal(api.print(builder).text.split(" + ").length, 100001);
});

test("a program starts with main, and one that gives a task ends with it", () => {
    const first = '#!/usr/bin/env node\nimport { setSourceMapsSupport } from "node:module";\n',
        maps = "setSourceMapsSupport(true, { nodeModules: true });\n";
    const load = 'const { main } = await import("./project/main.mjs");\n';
    const plain = api.start("project/main.mjs", "main", false);
    assert.deepEqual(
        [api.filePath(plain, 0), api.fileText(plain, 0), api.runtimeCount(plain)],
        ["start.mjs", first + maps + load + "main();\n", 0],
    );
    const waiting = api.start("project/main.mjs", "main", true);
    assert.equal(api.fileText(waiting, 0), first + maps + load + "await main();\n");
    api.useRuntime(waiting);
    const names = Array.from({ length: api.runtimeCount(waiting) }, (_, position) =>
        api.runtimeName(waiting, position),
    );
    assert.deepEqual(names, ["slice.mjs", "fault.mjs", "block.mjs"]);
});

test("a thousand conditional values print in order along the false arm", () => {
    const b = api.createBuilder(),
        test = api.truth(b, false);
    let value = api.integer(b, false, 1000);
    for (let i = 999; i >= 0; --i) {
        value = api.choice(b, test, api.integer(b, false, i), value);
    }
    expressionBody(b, value);
    const { text } = api.print(b);
    assert.deepEqual(
        [...text.matchAll(/false \? (\d+) : /g)].map(entry => Number(entry[1])),
        Array.from({ length: 1000 }, (_, i) => i),
    );
    assert.match(text, /999 : 1000;/);
});

test("a test prepared inside else uses its own block and name", () => {
    const b = api.createBuilder(),
        name = api.nameBinding(b, "choose"),
        test = api.truth(b, false);
    const block = (...ids) => {
        for (const id of ids) {
            api.gatherStatement(b, id);
        }
        return api.takeBlock(b);
    };
    const result = i => api.giveBack(b, api.integer(b, false, i));
    let tail = block(result(1000));
    for (let i = 999; i >= 0; --i) {
        const item = api.nameBinding(b, "item");
        const setup = api.constant(b, item, test);
        const choice = api.branch(b, api.reference(b, item), block(result(i)), tail);
        tail = block(setup, choice);
    }
    api.functionItem(b, name, false, tail);
    const { text } = api.print(b);
    assert.equal((text.match(/else \{/g) ?? []).length, 1000);
    assert.equal((text.match(/const item(?:_\d+)? = false;/g) ?? []).length, 1000);
    assert.doesNotMatch(text, /\bitem_1\b/);
    assert.match(text, /if \(item_1000\) \{\s+return 999;/);
    assert.match(text, /return 1000;/);
});
