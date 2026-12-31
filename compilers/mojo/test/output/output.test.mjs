import assert from "node:assert/strict";
import test from "node:test";
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { compileClient } from "@tsonic/host/build";
import { target } from "../../build/target.mjs";
import { binary, generate, random } from "./generate.mjs";
import { print } from "./lower.mjs";
import { keywordNames, keywordProgram } from "./keywords.mjs";
import { expected, floatValue, integerValue, parsed } from "./shape.mjs";
import { join, runMojo, scratch } from "../support/build.mjs";

const api = await compileClient("test/output/client.ts", { contracts: target.contracts });
const integer = low => ({ kind: "integer", high: 0, low, signed: false });
const constant = value => ({ kind: "constant", binding: { wanted: "x" }, type: "Int32", value });
const line = value =>
    print(api, [constant(value)])
        .trimEnd()
        .replace("comptime x: Int32 = ", "");
const declarationLines = text =>
    text
        .split("\n")
        .map(row => row.trimEnd())
        .filter(row => row !== "");
const op = (operator, left, right) => ({ kind: "binary", operator, left, right });
const routine = (wanted, parameters, result, body) => ({
    kind: "function",
    binding: { wanted },
    parameters,
    result,
    error: null,
    body,
});

test("only unreferenced empty locals disappear across a loop exit", () => {
    const live = { wanted: "answer" },
        unused = { wanted: "unused" };
    const target = { kind: "reference", binding: live };
    const items = [
        routine("run", [], "Int32", [
            { kind: "variable", type: "Int32", value: null, binding: live },
            {
                kind: "while",
                test: null,
                body: [
                    { kind: "assign", target, value: integer(42) },
                    { kind: "jump", out: true },
                ],
            },
            { kind: "variable", type: "Int32", value: null, binding: unused },
            { kind: "return", value: target },
        ]),
    ];
    const text = print(api, items);
    assert.match(text, /var answer: Int32\n[\s\S]*answer = 42\n[\s\S]*break\n[\s\S]*return answer/);
    assert.doesNotMatch(text, /unused/);
    assert.deepEqual(parsed([text])[0], expected(items));
});

test("generated modules keep their structure and their names", () => {
    const modules = Array.from({ length: 10000 }, (_, seed) => generate(seed + 1));
    const texts = modules.map(items => print(api, items));
    const shapes = parsed(texts);
    modules.forEach((items, seed) => {
        const actual = JSON.stringify(shapes[seed]),
            wanted = JSON.stringify(expected(items));
        if (actual === wanted) {
            return;
        }
        let place = 0;
        while (actual[place] === wanted[place]) {
            place += 1;
        }
        assert.fail(
            "seed " +
                (seed + 1) +
                ": " +
                [actual, wanted].map(text => text.slice(Math.max(0, place - 60), place + 60)).join("\n") +
                "\n" +
                texts[seed],
        );
    });
});

test("every pair of operators keeps its grouping", () => {
    const [a, b, c] = [1, 2, 3].map(integer),
        rows = [];
    for (const outer of binary) {
        for (const inner of binary) {
            rows.push(op(outer, op(inner, a, b), c), op(outer, a, op(inner, b, c)));
        }
    }
    const shapes = parsed(rows.map(row => print(api, [constant(row)])));
    rows.forEach((row, index) => assert.deepEqual(shapes[index], expected([constant(row)]), line(row)));
});

test("parentheses appear only where they are needed", () => {
    const [a, b, c] = [1, 2, 3].map(integer),
        sum = op("+", a, b);
    const texts = [
        [op("*", sum, c), "(1 + 2) * 3"],
        [op("+", sum, c), "1 + 2 + 3"],
        [op("-", c, sum), "3 - (1 + 2)"],
        [op("|", sum, a), "1 + 2 | 1"],
        [op("<", op("<", a, b), c), "(1 < 2) < 3"],
        [op("and", op("<", a, b), op("or", a, b)), "1 < 2 and (1 or 2)"],
        [{ kind: "unary", operator: "not", operand: op("==", a, b) }, "not 1 == 2"],
        [{ kind: "unary", operator: "-", operand: { ...integer(0xffffffff), high: 0xffffffff, signed: true } }, "--1"],
        [
            {
                kind: "choice",
                test: a,
                yes: { kind: "choice", test: a, yes: b, no: c },
                no: { kind: "choice", test: a, yes: b, no: c },
            },
            "(2 if 1 else 3) if 1 else 2 if 1 else 3",
        ],
    ];
    for (const [row, text] of texts) {
        assert.equal(line(row), text);
    }
});

test("a long chain needs no stack", () => {
    const b = api.createBuilder(),
        id = api.nameBinding(b, "a");
    let left = api.reference(b, id);
    for (let count = 0; count < 200000; count += 1) {
        left = api.binary(b, "+", left, api.reference(b, id));
    }
    api.constantItem(b, id, "Int32", left);
    assert.equal(api.print(b), "comptime a: Int32 = a" + " + a".repeat(200000) + "\n");
});

// The two programs below ask Mojo itself, so that the grammar of Python is not the only witness.

// A random expression of int32 or bool with its value for these inputs.
function computed(r, inputs, truth, depth) {
    const number = () => computed(r, inputs, false, depth + 1),
        decision = () => computed(r, inputs, true, depth + 1);
    if (depth > 6 || r.chance(15)) {
        const input = r.pick(inputs),
            other = r.pick(inputs);
        if (truth) {
            return {
                row: op(
                    "<",
                    { kind: "reference", binding: input.binding },
                    { kind: "reference", binding: other.binding },
                ),
                value: input.value < other.value,
            };
        }
        return { row: { kind: "reference", binding: input.binding }, value: input.value };
    }
    if (truth) {
        const kind = r.below(4);
        if (kind === 0) {
            const x = decision();
            return { row: { kind: "unary", operator: "not", operand: x.row }, value: !x.value };
        }
        if (kind === 1) {
            const x = decision(),
                y = decision(),
                and = r.chance(50);
            return { row: op(and ? "and" : "or", x.row, y.row), value: and ? x.value && y.value : x.value || y.value };
        }
        const x = number(),
            y = number(),
            operator = r.pick(["==", "!=", "<", "<=", ">", ">="]);
        return {
            row: op(operator, x.row, y.row),
            value: {
                "==": x.value === y.value,
                "!=": x.value !== y.value,
                "<": x.value < y.value,
                "<=": x.value <= y.value,
                ">": x.value > y.value,
                ">=": x.value >= y.value,
            }[operator],
        };
    }
    const kind = r.below(6);
    if (kind === 0) {
        const x = number(),
            not = r.chance(50);
        return {
            row: { kind: "unary", operator: not ? "~" : "-", operand: x.row },
            value: not ? ~x.value : -x.value | 0,
        };
    }
    if (kind === 1) {
        const test = decision(),
            x = number(),
            y = number();
        return {
            row: { kind: "choice", test: test.row, yes: x.row, no: y.row },
            value: test.value ? x.value : y.value,
        };
    }
    const x = number(),
        literal = r.chance(20),
        low = r.below(1000);
    const y = literal ? { row: { ...integer(low) }, value: low } : number(),
        operator = r.pick(["+", "-", "*", "&", "|", "^"]);
    const value = {
        "+": (x.value + y.value) | 0,
        "-": (x.value - y.value) | 0,
        "*": Math.imul(x.value, y.value),
        "&": x.value & y.value,
        "|": x.value | y.value,
        "^": x.value ^ y.value,
    }[operator];
    return { row: op(operator, x.row, y.row), value };
}

test("Mojo computes what the tree says", () => {
    const r = random(11),
        folder = scratch("output"),
        items = [],
        values = [];
    const inputs = [7, -3, 2147483647, -2147483648, 12345678].map((value, index) => ({
        binding: { wanted: "i" + index },
        value,
    }));
    for (let count = 0; count < 600; count += 1) {
        const { row, value } = computed(r, inputs, false, 0);
        items.push(
            routine(
                "f",
                inputs.map(({ binding }) => ({ convention: "", binding, type: "Int32" })),
                "Int32",
                [{ kind: "return", value: row }],
            ),
        );
        values.push(value);
    }
    let text = print(api, items) + "\n\ndef main():\n    var i: List[Int32] = [" + inputs.map(row => row.value) + "]\n";
    values.forEach((value, index) => {
        const name = "f" + (index === 0 ? "" : "_" + index);
        text += "    if " + name + "(i[0], i[1], i[2], i[3], i[4]) != " + value + ': print("' + name + '")\n';
    });
    writeFileSync(join(folder, "main.mojo"), text + '    print("end")\n');
    assert.deepEqual(runMojo(join(folder, "main.mojo")), { code: 0, out: "end\n", errors: "" });
});

function literalNames() {
    return [
        ...keywordNames,
        "borrowed",
        "capturing",
        "escaping",
        "exec",
        "extern",
        "inferred",
        "inout",
        "print",
        "super",
        "type",
        "unsafe",
        "λ",
        "𝒳",
        "ʼn",
        "$x",
        "Int32",
        "__init__",
        "__",
    ];
}

test("Mojo reads names, texts and numbers as they are meant", () => {
    const folder = scratch("literals"),
        r = random(7);
    const words = literalNames();
    const show = { wanted: "show" };
    const body = words.flatMap((wanted, index) => {
        const binding = { wanted },
            reference = { kind: "reference", binding };
        return [
            { kind: "variable", binding, type: "Int64", value: integer(index) },
            { kind: "assign", target: reference, value: op("+", reference, integer(1)) },
            {
                kind: "evaluate",
                used: true,
                value: { kind: "invoke", callee: { kind: "reference", binding: show }, inputs: [reference] },
            },
        ];
    });
    const texts = ["", "a\"b'c", "\\ \n\r\t\0\x07\x7f", "𝒳 λ é \u2028"];
    const floats = [],
        integers = [];
    while (floats.length < 400) {
        const row = { kind: "float", high: r.next(), low: r.next(), single: floats.length % 2 === 1 };
        if (Number.isFinite(floatValue(row))) {
            floats.push(row);
        }
    }
    floats.push(
        ...[
            [0, 0],
            [0x80000000, 0],
            [0, 1],
            [0x7fefffff, 0xffffffff],
        ].map(([high, low]) => ({ kind: "float", high, low, single: false })),
    );
    for (const signed of [true, false]) {
        for (const high of [0, 0x7fffffff, 0x80000000, 0xffffffff]) {
            for (const low of [0, 1, 0xffffffff]) {
                integers.push({ kind: "integer", high, low, signed });
            }
        }
    }
    const text = value =>
        print(api, [constant(value)])
            .trimEnd()
            .split(" = ")
            .slice(1)
            .join(" = ");
    const more = [
        ...texts.map(
            value =>
                "    for b in String(" + text({ kind: "text", value }) + ').as_bytes(): print(b, end=" ")\n    print()',
        ),
        ...floats.map(row => "    print(" + (row.single ? "Float32" : "Float64") + "(" + text(row) + ").to_bits())"),
        ...integers.map(row => "    print(" + (row.signed ? "Int64" : "UInt64") + "(" + text(row) + "))"),
    ];
    const names = print(api, [
        { kind: "import", binding: show, module: "shown", name: "show" },
        routine("names", [], null, body),
    ]);
    writeFileSync(join(folder, "shown.mojo"), "def show(value: Int64):\n    print(value)\n");
    writeFileSync(join(folder, "main.mojo"), names + "\n\ndef main():\n    names()\n" + more.join("\n") + "\n");
    const { out, errors } = runMojo(join(folder, "main.mojo"), ["-O0"]);
    const bits = row => (row.single ? String(row.low) : String((BigInt(row.high) << 32n) | BigInt(row.low)));
    const wanted = [
        ...words.map((_, index) => String(index + 1)),
        ...texts.map(value => [...Buffer.from(value), ""].join(" ")),
        ...floats.map(bits),
        ...integers.map(row => String(integerValue(row))),
    ];
    assert.deepEqual(out.split("\n").slice(0, -1), wanted, errors);
});

test("the start module calls the program with only the import folder", () => {
    const folder = scratch("start"),
        options = ["-I", folder];
    mkdirSync(join(folder, "app"));
    writeFileSync(join(folder, "app", "__init__.mojo"), "");
    const start = (fails, body) => {
        const made = api.start("app.main", "run", fails);
        writeFileSync(join(folder, "app", "main.mojo"), body);
        writeFileSync(join(folder, api.startPath(made)), api.startText(made));
        return join(folder, api.startPath(made));
    };
    const good = start(false, 'def run():\n    print("good")\n');
    cpSync("dist/mojo/tsonic_runtime", join(folder, "tsonic_runtime"), { recursive: true });
    assert.doesNotMatch(api.startText(api.start("app.main", "run", false)), /tsonic_runtime/);
    assert.deepEqual(runMojo(good, options), { code: 0, out: "good\n", errors: "" });
    const bad = start(
        true,
        'from tsonic_runtime.fault import Failure\n\n\ndef run() raises Failure:\n    raise Failure("broken", "main.ts:3:9")\n',
    );
    assert.match(api.startText(api.start("app.main", "run", true)), /from tsonic_runtime.fault import report/);
    assert.deepEqual(runMojo(bad, options), { code: 1, out: "", errors: "Error: broken\n    at main.ts:3:9\n" });
});

test("struct field runs stay separate and may reference later structs", () => {
    const b = api.createBuilder();
    const first = api.nameBinding(b, "First");
    const middle = api.nameBinding(b, "Middle");
    const second = api.nameBinding(b, "Second");
    api.primitiveField(b, "value", "Int32");
    api.namedField(b, "other", second);
    api.structItem(b, first);
    api.primitiveField(b, "mid", "Int64");
    api.structItem(b, middle);
    api.primitiveField(b, "value", "Int64");
    api.structItem(b, second);
    assert.deepEqual(declarationLines(api.print(b)), [
        "@fieldwise_init",
        "struct First(Movable):",
        "    var value: Int32",
        "    var other: Second",
        "@fieldwise_init",
        "struct Middle(Movable):",
        "    var mid: Int64",
        "@fieldwise_init",
        "struct Second(Movable):",
        "    var value: Int64",
    ]);
});

test("Mojo compiles each keyword as a file, type, field, function and local in one program", () => {
    const folder = scratch("keywords");
    const expected = keywordProgram(api, (file, text) => writeFileSync(join(folder, file), text));
    const result = runMojo(join(folder, "main.mojo"));
    assert.equal(result.code, 0, result.errors);
    assert.equal(result.out, expected);
    assert.equal(result.errors, "");
});

test("struct fields escape keywords", () => {
    const b = api.createBuilder();
    const escaped = api.nameBinding(b, "Escaped");
    api.primitiveField(b, "if", "Int32");
    api.structItem(b, escaped);
    assert.deepEqual(declarationLines(api.print(b)), [
        "@fieldwise_init",
        "struct Escaped(Movable):",
        "    var `if`: Int32",
    ]);
});

test("prelude names get aliases only where declarations need them", () => {
    const unused = api.createBuilder();
    const movableName = api.nameBinding(unused, "Movable");
    const initName = api.nameBinding(unused, "fieldwise_init");
    api.functionItem(unused, movableName, null, null, api.takeBlock(unused));
    api.constantItem(unused, initName, "Int32", api.integer(unused, 0, 1, false));
    const plain = api.print(unused);
    assert.equal(plain.includes("std.prelude"), false);
    assert.deepEqual(declarationLines(plain), ["def Movable():", "    pass", "comptime fieldwise_init: Int32 = 1"]);

    const used = api.createBuilder();
    const movable = api.nameBinding(used, "Movable");
    const init = api.nameBinding(used, "fieldwise_init");
    const shape = api.nameBinding(used, "Shape");
    api.functionItem(used, movable, null, null, api.takeBlock(used));
    api.constantItem(used, init, "Int32", api.integer(used, 0, 1, false));
    api.primitiveField(used, "value", "Int32");
    api.structItem(used, shape);
    const text = api.print(used);
    const movableImport = text.match(/from std\.prelude import Movable as ([A-Za-z0-9_]+)/);
    assert.ok(movableImport);
    assert.equal(text.includes("from std.prelude import fieldwise_init"), false);
    const movableAlias = movableImport[1];
    assert.notEqual(movableAlias, "Movable");
    const lines = declarationLines(text);
    assert.ok(lines.includes("@fieldwise_init"));
    assert.ok(lines.includes("struct Shape(" + movableAlias + "):"));
    assert.ok(lines.includes("def Movable():"));
    assert.ok(lines.includes("comptime fieldwise_init: Int32 = 1"));
    assert.equal(lines.filter(row => row.startsWith("from std.prelude import Movable as ")).length, 1);
    assert.equal(lines.filter(row => row.startsWith("from std.prelude import ")).length, 1);
});

test("an empty type keeps its constructor and has no synthetic field", () => {
    const b = api.createBuilder();
    const empty = api.nameBinding(b, "Empty");
    api.structItem(b, empty);
    const code = api.print(b);
    assert.match(code, /@fieldwise_init\s+struct Empty[^:]*:\s+pass\s*$/);
    assert.doesNotMatch(code, /var nothing/);
});

test("Mojo constructs and reads printed struct values", () => {
    const b = api.createBuilder();
    const second = api.nameBinding(b, "Second");
    const first = api.nameBinding(b, "First");
    const movable = api.nameBinding(b, "Movable");
    const init = api.nameBinding(b, "fieldwise_init");
    api.functionItem(b, movable, null, null, api.takeBlock(b));
    api.functionItem(b, init, null, null, api.takeBlock(b));
    api.primitiveField(b, "if", "Int32");
    api.namedField(b, "right", second);
    api.structItem(b, first);
    api.primitiveField(b, "value", "Int32");
    api.structItem(b, second);
    const source =
        api.print(b) +
        "\n\ndef main():\n    Movable()\n    fieldwise_init()\n    var p = First(12, Second(30))\n    print(p.`if` + p.right.value)\n";
    const folder = scratch("structs");
    writeFileSync(join(folder, "main.mojo"), source);
    const result = runMojo(join(folder, "main.mojo"));
    assert.equal(result.code, 0);
    assert.equal(result.out, "42\n");
    assert.equal(result.errors, "");
});

test("a nested function keeps read and change captures distinct and scopes its parameters", () => {
    const b = api.createBuilder();
    const name = text => api.nameBinding(b, text),
        ref = id => api.reference(b, id);
    const param = (how, id) => api.gatherParameter(b, how, id, "Int32");
    const call = (id, ...values) => {
        for (const value of values) {
            api.gatherValue(b, value);
        }
        return api.invoke(b, ref(id));
    };
    const statement = id => api.gatherStatement(b, id);
    const apply = name("apply"),
        action = name("visit"),
        stop = name("stop"),
        total = name("total");
    const local = name("state"),
        current = name("stop"),
        n = name("n");
    param("mut", current);
    param("var", n);
    statement(api.assign(b, ref(total), api.binary(b, "+", ref(current), ref(n))));
    statement(api.giveBack(b, api.binary(b, "<", ref(total), ref(stop))));
    const nested = api.visitor(b, action, stop, api.takeBlock(b));
    statement(api.variable(b, local, "Int32", api.integer(b, 0, 4, false)));
    statement(nested);
    statement(api.giveBack(b, call(action, ref(local), api.integer(b, 0, 3, false))));
    param("", stop);
    param("mut", total);
    api.functionItem(b, apply, "Bool", null, api.takeBlock(b));
    const source = api.print(b);
    assert.match(source, /def visit\(mut stop_1: Int32, var n: Int32\) \{imm stop, mut\} -> Bool/);
    const path = join(scratch("visit"), "main.mojo");
    writeFileSync(path, source + "\ndef main():\n    var value: Int32 = 0\n    print(apply(7, value), value)\n");
    assert.deepEqual(runMojo(path), { code: 0, out: "False 7\n", errors: "" });
});

test("discarded initializers leave the first visible spelling free", () => {
    const discarded = { wanted: null };
    const kept = { wanted: null };
    const text = print(api, [
        routine("answer", [], "Int32", [
            { kind: "variable", type: "Int32", value: integer(7), binding: discarded },
            { kind: "variable", type: "Int32", value: integer(42), binding: kept },
            { kind: "return", value: { kind: "reference", binding: kept } },
        ]),
    ]);
    assert.match(text, /_ = 7\s+var value: Int32 = 42\s+return value\b/);
    assert.doesNotMatch(text, /value_\d/);
});
