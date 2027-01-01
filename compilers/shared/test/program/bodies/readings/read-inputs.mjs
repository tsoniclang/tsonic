import assert from "node:assert/strict";
import { types, programs } from "../../../cases/generated/inputs.mjs";
import { checked, selection } from "../readings.mjs";

const tag = `
    class Tag implements Copy {
        code: int32;
        constructor(code: int32) { this.code = code; }
        matches(other: Tag): boolean { return this.code === other.code; }
        forward(other: Tag): Tag { return other; }
    }
    const value = new Tag(42);
`;

function inputs(api, body) {
    const { receiver, parameters } = body.signature;
    const formal = receiver === null ? parameters : [receiver, ...parameters];
    const positions = new Set(formal.map(p => p.position));
    for (const [position, binding] of body.bindings.entries()) {
        if (!positions.has(position)) {
            assert.equal(binding.storage.readOnlyInput, false, binding.name);
        }
    }
    return formal.map(p => api.textBinding(body, p.position).storage.readOnlyInput);
}

function firstCopy(api, body) {
    const calls = body.rows.expressions.filter(e => api.variantExpression(e.kind) === "Call");
    const copies = calls
        .flatMap(e => e.kind.value.inputs)
        .filter(input => api.variantAccess(input.access) === "CopyValue");
    assert.equal(copies.length, 1);
    return copies[0];
}

function stableSources(api) {
    for (const name of ["read", "other", "later", "receiver", "replaced", "moved", "value"]) {
        const source = types + "export function run(): int32 { " + programs[name][0] + " }";
        const result = selection(api, { library: true, source }, "run");
        const body = api.textBody(result, name === "value" ? "apply" : "run", null);
        const argumentsOfCalls = body.rows.expressions
            .filter(row => api.variantExpression(row.kind) === "Call")
            .flatMap(row => row.kind.value.inputs);
        const stable = argumentsOfCalls.filter(input => input.sourceUnchanged);
        if (name === "read") {
            // Both reads keep the same field available through the second call.
            const reads = argumentsOfCalls.slice(-3);
            assert.deepEqual(
                reads.map(input => api.variantAccess(input.access)),
                ["CopyValue", "CopyValue", "CopyValue"],
            );
            assert.deepEqual(
                reads.map(input => input.sourceUnchanged),
                [true, true, true],
            );
        } else if (name === "replaced") {
            // The old p needs a save. The scalar read from fresh(p) is already after that replacement.
            const [prior, current] = body.rows.expressions
                .filter(row => api.variantExpression(row.kind) === "Call")
                .find(row => row.kind.value.inputs.length === 2).kind.value.inputs;
            assert.ok(prior.save);
            assert.equal(prior.sourceUnchanged, false);
            assert.deepEqual(stable, [current]);
        } else {
            assert.equal(stable.length, 0, name);
        }
        for (const input of stable) {
            assert.equal(api.variantAccess(input.access), "CopyValue", name);
            assert.equal(input.save, null, name);
        }
    }
}

function lastRead(api) {
    const header = `
        type A = { a: int32, s: string };
        function twice<T extends Copy>(x: T, y: T): int32 { return 7; }
        function consume(x: owned<A>, y: A): int32 { return x.a + y.a; }
    `;
    const local = 'const a: A = { a: 1, s: "x" };';
    for (const [text, expected] of [
        [`${local} return twice(a, a);`, [true, true]],
        [`let i: int32 = 0; while (i < 2) { ${local} i += twice(a, a); } return i;`, [true, true]],
        [`let i: int32 = 0; try { ${local} return twice(a, a); } finally { i += 1; }`, [true, true]],
        [`${local} return consume(a, a);`, [false, true]],
    ]) {
        const source = header + `export function run(): int32 { ${text} }`;
        const result = selection(api, { library: true, source }, "run");
        const body = api.textBody(result, "run", null);
        const call = body.rows.expressions.find(
            row => api.variantExpression(row.kind) === "Call" && row.kind.value.inputs.length === 2,
        );
        const args = call.kind.value.inputs;
        assert.deepEqual(
            args.map(arg => arg.sourceUnchanged),
            expected,
            text,
        );
        assert.deepEqual(
            args.map(arg => api.variantAccess(arg.access)),
            ["CopyValue", "CopyValue"],
            text,
        );
        assert.deepEqual(args[0].handoff, args[1].handoff, text);
        assert.ok(
            body.rows.expressions[args[0].expression.position].site.start <
                body.rows.expressions[args[1].expression.position].site.start,
            text,
        );
        for (const input of args) {
            if (input.sourceUnchanged) {
                assert.equal(input.save, null, text);
                assert.ok(body.rows.expressions[input.expression.position].place && input.support.length > 0, text);
                assert.deepEqual(input.observe.node.value, input.expression, text);
            }
        }
    }
}

function delayedOwners(api) {
    const header = `
        type Item = { name: string, other: string };
        function see(s: string): boolean { return s === "one"; }
        function consume(i: owned<Item>): boolean { return i.other === "two"; }
        function consumeText(s: owned<string>): boolean { return s === "two"; }
        function read(s: string, ok: boolean): boolean { return ok && s === "one"; }
    `;
    for (const [label, declaration, value, later, access] of [
        ["direct", "", "original.name", "consume(original)", "CopyValue"],
        ["saved", "const saved = original.name;", "saved", "consume(original)", "CopyValue"],
        ["chain", "const saved = original.name; const again = saved;", "again", "consume(original)", "CopyValue"],
        ["disjoint", "", "original.name", "consumeText(original.other)", "MoveValue"],
        ["solo", "", "original.name", null, null],
        ["owned", "", null, "consume(original)", "MoveValue"],
    ]) {
        const result = value === null ? later : later === null ? `see(${value})` : `read(${value}, ${later})`;
        const source =
            header + `export function run(original: owned<Item>): boolean { ${declaration} return ${result}; }`;
        const selected = selection(api, { library: true, source }, "run");
        const body = api.textBody(selected, "run", null);
        const calls = body.rows.expressions.filter(e => api.variantExpression(e.kind) === "Call");
        assert.equal(calls.length, value !== null && later !== null ? 2 : 1, label);
        const args = n => calls.find(e => e.kind.value.inputs.length === n).kind.value.inputs;
        if (declaration) {
            for (const name of value === "again" ? ["saved", "again"] : ["saved"]) {
                assert.equal(body.bindings.find(b => b.name === name).lendInitial, true, label);
            }
        }
        if (value !== null) {
            const [first, second] = args(later === null ? 1 : 2);
            assert.equal(api.variantAccess(first.access), "CopyValue", label);
            assert.equal(first.sourceUnchanged, true, label);
            assert.equal(first.save, null, label);
            assert.ok(body.rows.expressions[first.expression.position].place && first.support.length > 0, label);
            assert.deepEqual(first.observe.node.value, first.expression, label);
            if (second) {
                assert.deepEqual(first.handoff, second.handoff, label);
            }
        }
        if (later !== null) {
            const [input] = args(1);
            assert.equal(api.variantAccess(input.access), access, label);
            assert.equal(input.sourceUnchanged, false, label);
        }
    }
}

function argumentNames(api) {
    const source = `
        function callable(name: string, code: string): boolean { return name !== code; }
        export function run(row: { name: string, code: string }): boolean {
            return callable(row.name, row.code);
        }
    `;
    const result = selection(api, { library: true, source }, "run");
    const body = api.textBody(result, "run", null);
    const names = body.bindings.map(binding => binding.names.stem);
    assert.equal(names.filter(name => name === "callableResult").length, 1);
    for (const field of ["name", "code"]) {
        assert.equal(names.filter(name => name === field).length, 2, JSON.stringify(names));
    }
}

function arrayReads(api) {
    const source = `
        function same(line: string, part: string): boolean { return line === part; }
        export function run(name: string, i: uint32): boolean {
            const lines = ["{" + name + "}", "title: {" + name + " again}!", "{}", "empty"];
            const line: borrow<string> = lines[i & 3];
            return same(line, "{") || same(line, "}");
        }
    `;
    const result = selection(api, { library: true, source }, "run");
    const body = api.textBody(result, "run", null);
    const expressions = kind => body.rows.expressions.filter(e => api.variantExpression(e.kind) === kind);
    const parts = expressions("Construct")[0].kind.value.parts;
    assert.equal(parts.length, 4);
    for (const part of parts) {
        assert.equal(part.value.value.save, null);
        assert.deepEqual(part.value.value.handoff, parts[0].value.value.handoff);
    }
    const calls = expressions("Call");
    assert.equal(calls.length, 2);
    for (const call of calls) {
        const line = call.kind.value.inputs[0];
        assert.equal(line.save, null);
        assert.equal(line.sourceUnchanged, true);
    }
}

function heldReads(api, header) {
    const cases = [
        ["temporary", "row: Row, s: string", "", "check(pick(row).text, s)", [true, true]],
        ["temporary owner replaced", "row: mut<Row>", "", "check(pick(row).text, reset(row))", [false, false]],
        ["mutable result", "row: mut<Row>, s: string", "", "check(edit(row).text, s)", [false, true]],
        [
            "two owners",
            "a: Row, b: Row, yes: boolean, s: string",
            "const item = either(a, b, yes);",
            "check(item.text, s)",
            [true, true],
        ],
        [
            "second owner replaced",
            "a: Row, b: mut<Row>, yes: boolean",
            "",
            "check(either(a, b, yes).text, reset(b))",
            [false, false],
        ],
        [
            "loan in record",
            "row: Row, s: string",
            "const pair: Pair = { item: row.item };",
            "check(pair.item.text, s)",
            [true, true],
        ],
        ["union field", "row: Item | Other, s: string", "", "check(row.text, s)", [true, true]],
        [
            "element",
            "rows: Item[], i: uint32, s: string",
            "const items: borrow<Item[]> = rows;",
            "check(items[i].text, s)",
            [true, true],
        ],
        ["mutable array", "rows: mut<Item[]>, i: uint32, s: string", "", "check(rows[i].text, s)", [true, true]],
        [
            "element changes",
            "rows: mut<Item[]>, i: uint32",
            "",
            "check(rows[i].text, replace(rows[i]))",
            [false, false],
        ],
        [
            "index changes",
            "rows: Item[]",
            "let i: uint32 = 0; const items: borrow<Item[]> = rows;",
            "check(items[i].text, advance(i))",
            [false, false],
        ],
    ];
    assertProjected(api, header, cases);

    const source =
        header +
        `
        export function run(rows: Item[], s: string): boolean {
            for (const item of rows) {
                if (check(item.text, s)) return true;
            }
            return false;
        }
    `;
    const selected = selection(api, { library: true, source }, "run");
    const body = api.textBody(selected, "run", null);
    const [read] = body.rows.expressions.filter(
        e =>
            api.variantExpression(e.kind) === "Call" &&
            source.slice(e.site.start, e.site.end) === "check(item.text, s)",
    );
    const first = read.kind.value.inputs[0];
    assert.equal(first.sourceUnchanged, true);
    assert.equal(first.save, null);
    assert.ok(first.support.length);
}

function laterChoices(api) {
    const source =
        tag +
        `
        function check(x: Tag, y: Tag, n: int32): int32 { return x.code + y.code + n; }
        function change(x: mut<Tag>): int32 { x.code = 3; return x.code; }
        export function same(x: Tag, y: Tag, yes: boolean): int32 {
            return check(x, y, x.matches(y) ? (yes ? x.code : y.code) : 0);
        }
        export function left(x: mut<Tag>, y: Tag, yes: boolean): int32 {
            return check(x, y, yes ? change(x) : 0);
        }
        export function nested(x: Tag, y: mut<Tag>, yes: boolean, more: boolean): int32 {
            return check(x, y, yes ? 1 : (more ? 0 : change(y)));
        }
    `;
    const assembly = checked(api, { library: true, source });
    for (const [name, stable] of [
        ["same", [true, true]],
        ["left", [false, true]],
        ["nested", [true, false]],
    ]) {
        const body = api.textBody(api.textSelection(assembly, name), name, null);
        const outer = body.rows.expressions.find(
            row => api.variantExpression(row.kind) === "Call" && row.kind.value.inputs.length === 3,
        );
        const earlier = outer.kind.value.inputs.slice(0, 2);
        assert.deepEqual(
            earlier.map(input => input.sourceUnchanged),
            stable,
            name,
        );
        assert.deepEqual(
            earlier.map(input => input.save === null),
            stable,
            name,
        );
    }
}

function projectedReads(api) {
    const header = `
        class Item implements Copy {
            text: string;
            constructor(text: string) { this.text = text; }
            set(this: mut<Item>, old: string): boolean { this.text = "b"; return old === "a"; }
        }
        class Row { item: Item; constructor(s: string) { this.item = new Item(s); } }
        function check(x: string, y: string): boolean { return x === y; }
        function replace(x: mut<Item>): string { x.text = "b"; return x.text; }
        function reset(r: mut<Row>): string { r.item = new Item("new"); return r.item.text; }
        function pick(r: Row): borrow<Item, r> { return r.item; }
        function edit(r: mut<Row>): mut<Item, r> { return r.item; }
        function advance(i: mut<uint32>): string { i += 1; return "b"; }
        type Pair = { item: borrow<Item> };
        type Other = { text: string; count: int32 };
        function either(a: Row, b: Row, yes: boolean): borrow<Item, a | b> {
            if (yes) return a.item;
            return b.item;
        }
        function at(rows: Item[], i: uint32): borrow<Item, rows> { return rows[i]; }
    `;
    const cases = [
        ["field", "row: Row", "const item: borrow<Item> = row.item;", "check(item.text, item.text)", [true, true]],
        [
            "array",
            "rows: Item[], i: uint32",
            "const item: borrow<Item> = rows[i];",
            "check(item.text, item.text)",
            [true, true],
        ],
        [
            "parent",
            "row: Row",
            "const ref: borrow<Row> = row; const item: borrow<Item> = ref.item;",
            "check(item.text, item.text)",
            [true, true],
        ],
        ["returned", "row: Row", "const item = pick(row);", "check(item.text, item.text)", [true, true]],
        [
            "indexed result",
            "rows: Item[], i: uint32",
            "const item = at(rows, i);",
            "check(item.text, item.text)",
            [true, true],
        ],
        ["owner replaced", "row: mut<Row>", "const item = pick(row);", "check(item.text, reset(row))", [false, false]],
        [
            "first owner changes",
            "a: mut<Row>, b: Row, yes: boolean",
            "const item = either(a, b, yes);",
            "check(item.text, replace(a.item))",
            [false, false],
        ],
        [
            "second owner changes",
            "a: Row, b: mut<Row>, yes: boolean",
            "const item = either(a, b, yes);",
            "check(item.text, replace(b.item))",
            [false, false],
        ],
        ["returned receiver", "row: mut<Row>", "const item = pick(row);", "row.item.set(item.text)", [false]],
        [
            "returned later",
            "row: mut<Row>",
            "const item = pick(row);",
            "check(item.text, replace(row.item))",
            [false, false],
        ],
        ["receiver", "row: mut<Row>", "const item: borrow<Item> = row.item;", "row.item.set(item.text)", [false]],
        [
            "later",
            "row: mut<Row>",
            "const item: borrow<Item> = row.item;",
            "check(item.text, replace(row.item))",
            [false, false],
        ],
    ];
    heldReads(api, header);
    assertProjected(api, header, cases);
}

function assertProjected(api, header, cases) {
    for (const [name, parameters, declarations, result, expected] of cases) {
        const source = header + `export function run(${parameters}): boolean { ${declarations} return ${result}; }`;
        const selected = selection(api, { library: true, source }, "run");
        const body = api.textBody(selected, "run", null);
        const calls = body.rows.expressions.filter(
            e => api.variantExpression(e.kind) === "Call" && source.slice(e.site.start, e.site.end) === result,
        );
        assert.equal(calls.length, 1, name);
        const args = calls[0].kind.value.inputs;
        assert.deepEqual(
            args.map(arg => arg.sourceUnchanged),
            expected,
            name,
        );
        if (expected[0]) {
            assert.ok(
                args.every(arg => arg.save === null),
                name,
            );
        } else {
            assert.ok(args[0].save, name);
        }
    }
}

function resultOrigins(api) {
    const header = `
        type Entry = { instance: string, enabled: boolean };
        class Rows {
            first: Entry;
            constructor(name: string) { this.first = { instance: name, enabled: true }; }
            at(key: string): borrow<Entry, this> { return this.first; }
            change(this: mut<Rows>, key: string): borrow<Entry, this> {
                this.first.instance = "next";
                this.first.enabled = key === "old";
                return this.first;
            }
            retain(key: string): borrow<string, key> { return key; }
        }
    `;
    for (const [call, stable] of [
        ["rows.at(other.instance)", true],
        ["rows.at(rows.first.instance)", true],
        ["rows.change(other.instance)", true],
        ["rows.change(rows.first.instance)", false],
        ["rows.retain(other.instance)", false],
    ]) {
        const result = call.includes("retain") ? 'found === "old"' : "found.enabled";
        const receiver = call.includes("change") ? "mut<Rows>" : "Rows";
        const source =
            header +
            `
            export function run(rows: ${receiver}, other: Entry): boolean {
                const found = ${call};
                return ${result};
            }
        `;
        const program = selection(api, { library: true, source }, "run");
        const body = api.textBody(program, "run", null);
        const input = body.rows.expressions.find(row => api.variantExpression(row.kind) === "Call").kind.value
            .inputs[0];
        assert.equal(input.sourceUnchanged, stable, call);
        if (stable) {
            assert.equal(api.variantAccess(input.access), "CopyValue", call);
            assert.equal(input.save, null, call);
        }
        if (call === "rows.change(rows.first.instance)") {
            assert.ok(input.save, call);
        }
    }
}

function moduleInputs(api) {
    const header = `
        class Token implements Copy {
            text: string;
            constructor(text: string) { this.text = text; }
        }
        type Names = { first: Token };
        type Table = { names: Names };
        const token = new Token("first");
        const table: Table = { names: { first: token } };
        const tokens: Token[] = [token];
        function read(t: Token): boolean { return t.text === "first"; }
    `;
    function argument(code, arity = 1) {
        const program = selection(api, { library: true, source: header + code }, "run");
        const body = api.textBody(program, "run", null);
        const calls = body.rows.expressions.filter(
            row => api.variantExpression(row.kind) === "Call" && row.kind.value.inputs.length === arity,
        );
        assert.equal(calls.length, 1, code);
        return calls[0].kind.value.inputs[0];
    }
    for (const place of ["token", "table.names.first"]) {
        const input = argument(`export function run(): boolean { return read(${place}); }`);
        assert.equal(api.variantAccess(input.access), "CopyValue", place);
        assert.equal(input.sourceUnchanged, true, place);
        assert.equal(input.save, null, place);
    }
    for (const place of ["tokens[i]", "token.clone()"]) {
        const input = argument(`export function run(i: uint32): boolean { return read(${place}); }`);
        assert.equal(input.sourceUnchanged, false, place);
    }
    const asyncInput = argument(`
        async function later(t: Token): Task<boolean> { return t.text === "first"; }
        export async function run(): Task<boolean> { return await later(token); }
    `);
    assert.equal(asyncInput.sourceUnchanged, false);
    const earlier = argument(
        `
        function test(t: Token, b: boolean): boolean { return b && t.text === "first"; }
        function ready(b: boolean): boolean { if (!b) throw new Error("later"); return b; }
        export function run(b: boolean): boolean { return test(token, ready(b)); }
    `,
        2,
    );
    assert.equal(api.variantAccess(earlier.access), "CopyValue");
    assert.equal(earlier.sourceUnchanged, true);
    assert.equal(earlier.save, null);
}

function orderedFields(api) {
    for (const [call, stable] of [
        ["update(row.count)", true],
        ["rename(row)", false],
        ["assign(row.name)", false],
    ]) {
        const source = `
            type State = {name: string, count: int32};
            function update(count: mut<int32>): int32 { count += 1; return count; }
            function rename(row: mut<State>): int32 { row.name = "after"; return 1; }
            function assign(name: mut<string>): int32 { name = "after"; return 1; }
            function compare(name: string, n: int32): boolean { return name === "before" && n === 1; }
            export function run(): boolean {
                let row: State = {name: "before", count: 0};
                return compare(row.name, ${call}) && row.name !== "";
            }`;
        const result = selection(api, { library: true, source }, "run");
        const body = api.textBody(result, "run", null);
        const outer = body.rows.expressions.find(
            row => api.variantExpression(row.kind) === "Call" && row.kind.value.inputs.length === 2,
        );
        const first = outer.kind.value.inputs[0];
        assert.equal(api.variantAccess(first.access), "CopyValue", call);
        assert.equal(first.sourceUnchanged, stable, call);
        assert.equal(first.save === null, stable, call);
    }
}

export function readInputs(api) {
    orderedFields(api);
    moduleInputs(api);
    resultOrigins(api);
    laterChoices(api);
    projectedReads(api);
    delayedOwners(api);
    argumentNames(api);
    arrayReads(api);
    stableSources(api);
    lastRead(api);
    const choose = code => selection(api, { library: true, source: tag + code }, "run");
    const body = (selected, name = "run") => api.textBody(selected, name, null);
    const compare = choose("export function run(x: Tag): boolean { return x.matches(value); }");
    assert.deepEqual(inputs(api, api.textMethod(compare, "matches", null)), [true, true]);
    assert.equal(firstCopy(api, body(compare)).save, null);
    assert.equal(firstCopy(api, body(compare)).sourceUnchanged, true);
    const through = choose("export function run(x: Tag): Tag { return x.forward(value); }");
    assert.deepEqual(inputs(api, api.textMethod(through, "forward", null)), [true, false]);

    // The first input is read only. Its value still has to be saved before
    // the other input changes the same source, in the call or even earlier.
    for (const later of ["x", "change(x)"]) {
        const selected = choose(`
            function change(b: mut<Tag>): mut<Tag, b> { b.code = 0; return b; }
            function read(a: Tag, b: mut<Tag>): int32 { b.code = 3; return a.code; }
            export function run(): int32 { let x = new Tag(1); return read(x, ${later}); }
        `);
        assert.deepEqual(inputs(api, body(selected, "read")), [true, false], later);
        const saved = firstCopy(api, body(selected)).save;
        assert.ok(saved, later);
        assert.equal(api.textBinding(body(selected), saved.position).storage.readOnlyInput, false);
    }
}

export function inputTransfers(api) {
    for (const [code, expected] of [
        ["function run(x: Tag): int32 { return x.code; }", [true]],
        ["function run(x: int32): boolean { return x === 0; }", [true]],
        ["function run(x: int32): int32 { return x; }", [false]],
        ["function run(x: Tag): Tag { return x; }", [false]],
        ["function run(x: owned<Tag>): Tag { return move(x); }", [false]],
        ["function run(x: Tag): boolean { const saved = x; return saved.code === 0; }", [false]],
        ["function run(x: Tag): borrow<int32, x> { return x.code; }", [false]],
        ["function run(x: Tag): boolean { const y: borrow<Tag> = x; return y.code === 1; }", [false]],
        ["function run(x: Tag): boolean { const f = (): boolean => x.code === 0; return f(); }", [false]],
        ["function run(x: Tag): boolean { return other(x); }", [true]],
        ["function run(x: Tag): boolean { return twice(x); }", [true]],
        ["function run(x: Tag): boolean { return x.matches(x); }", [true]],
        ["function run(x: Tag): boolean { return x.forward(x).code === 0; }", [false]],
        ["function run(x: Tag): boolean { return recurse(x); }", [false]],
        ["function run(x: Tag, f: (y: Tag) => boolean): boolean { return f(x); }", [false, false]],
        ["function run(x: Box): Tag { return x.tag; }", [false]],
        ["function run(x: Box): int32 { return x.tag.code; }", [true]],
        ["function run(x: Ref, y: Ref): boolean { return x === y; }", [false, false]],
        ["function run(x: mut<Tag>): void { try { throw new Error('e'); } catch { x.code = 3; } }", [false]],
        ["function run(x: mut<Tag>): void { try { return; } finally { x.code = 4; } }", [false]],
    ]) {
        const source =
            tag +
            `
            class Box { tag: Tag; constructor() { this.tag = new Tag(0); } }
            @reference class Ref {}
            function other(x: Tag): boolean { return x.code === 1; }
            function twice(x: Tag): boolean { return other(x) && other(x); }
            function recurse(x: Tag): boolean { return other(x) || recurse(x); }
            export ${code}
        `;
        const selected = selection(api, { library: true, source }, "run");
        assert.deepEqual(inputs(api, api.textBody(selected, "run", null)), expected, code);
    }
}
