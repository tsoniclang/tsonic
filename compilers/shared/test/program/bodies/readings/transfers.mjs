import assert from "node:assert/strict";
import { selection } from "../readings.mjs";
import { bodyText } from "./text.mjs";

function selected(api, source, name, expected, loans = null) {
    const result = selection(api, { library: true, source }, "run");
    const body = api.textBody(result, "run", null);
    const text = bodyText(api, body);
    const binding = text.split("\n").find(line => /^b\d+ /.test(line) && line.includes(' name="' + name + '" '));
    assert.ok(binding, source);
    const root = binding.split(" ")[0];
    // Handler and finalizer rows need not be numbered in source order.
    const positions = new Map(
        Array.from(text.matchAll(/^x(\d+) \{site=\{[^}]* start=(\d+)/gm), m => [m[1], Number(m[2])]),
    );
    // The place of a use is that of its expression.
    const roots = new Map(Array.from(text.matchAll(/^x(\d+) \{.*? place=\{root=(b\d+) path=/gm), m => [m[1], m[2]]));
    const answers = Array.from(
        text.matchAll(
            /expression=x(\d+) access=(CopyValue|Lend|MoveValue) mode=\{access=(\w+)\} .*?last=(true|false)/g,
        ),
    )
        .filter(m => roots.get(m[1]) === root)
        .sort((a, b) => positions.get(a[1]) - positions.get(b[1]))
        .map(m => {
            assert.ok(positions.has(m[1]));
            if (m[2] === moved) {
                assert.equal(m[4], "true", source);
            }
            if (m[2] === "Lend") {
                return m[3];
            }
            return m[2];
        });
    assert.deepEqual(answers, expected, source);
    if (loans !== null) {
        assert.deepEqual(
            body.bindings.filter(b => b.lendInitial).map(b => b.name),
            loans,
            source,
        );
    }
    return api.textBinding(body, Number(root.slice(1))).storage;
}

const take = "function take(x: owned<string>): int32 { return 1; }";
const moved = "MoveValue";
const copy = "CopyValue";
const lend = "Read";

export function transferPaths(api) {
    const input = selected(api, "export function run(x: owned<string>): string {return x;}", "x", [moved]);
    assert.equal(input.readOnlyInput, false);
    selected(api, "export function run(x: string): string {return x;}", "x", [copy]);
    selected(api, "export function run(x: int32): int32 {return x;}", "x", [copy]);
    selected(
        api,
        "export function run(x: owned<string>, flag: boolean): string {if (flag) return x; else return x;}",
        "x",
        [moved, moved],
    );
    selected(
        api,
        "export function run(x: owned<string>, flag: boolean): string {const y = x; if (flag) return x; return y;}",
        "x",
        [copy, moved],
    );
    selected(
        api,
        take + "export function run(x: owned<string>): int32 {let n:int32=0; while(n<2){ n += take(x); } return n;}",
        "x",
        [copy],
    );
    selected(
        api,
        take + 'export function run(): int32 {let x="a"; let n:int32=0; while(n<2){ n += take(x); x="z"; } return n;}',
        "x",
        [moved],
    );
}

export function transferReads(api) {
    const pair = 'class Pair { left:string; right:string; constructor(){ this.left="a"; this.right="b"; } }';
    const observed = selected(
        api,
        pair + "export function run(x: owned<Pair>): string { const y=x.left; return y+x.right; }",
        "x",
        [copy, lend],
        ["y"],
    );
    assert.equal(observed.partial, false);
    const field = selected(
        api,
        pair +
            "function use(s: owned<string>): string { return move(s); }" +
            "export function run(x: owned<Pair>): string { const y=x.left; return use(y)+x.right; }",
        "x",
        [moved, lend],
        [],
    );
    assert.equal(field.partial, true);
    selected(api, pair + "export function run(x: owned<Pair>): string { const y=x.left; return y+x.left; }", "x", [
        copy,
        lend,
    ]);
    selected(api, 'export function run(x: owned<string>): string { return x + "a" + x; }', "x", [lend, lend]);
    selected(api, "export function run(x: owned<string>, y: owned<string>): boolean {return x === y;}", "x", [lend]);
    selected(
        api,
        'function change(x: mut<string>): string {x="new";return "y";} export function run(): boolean {let x="old";return x===change(x);}',
        "x",
        [copy, "Mut"],
    );
}

export function optionalTransfers(api) {
    const source = `
        export function single(x: owned<string | null>): string {
            if (x === null) return "";
            return x;
        }
        export function borrowed(x: string | null): string {
            if (x === null) return "";
            return x;
        }
        export function later(x: owned<string | null>, b: boolean): string {
            if (x === null) return "";
            const text = x;
            if (b) return x;
            return text;
        }
        export function testAgain(x: owned<string | null>): string {
            if (x === null) return "";
            const text = x;
            if (x === null) return "unexpected";
            return text;
        }
        export function other(x: owned<{s: string | null, v: string}>): string {
            if (x.s === null) return "";
            const text = x.s;
            return text + x.v;
        }
        export function wider(x: owned<string | int32 | null>): string {
            if (is<string>(x)) return x;
            return "";
        }
        export function field(x: owned<{s:string | int32 | null, v:string}>): string {
            if (is<string>(x.s)) return x.s;
            return "";
        }
        export function stillUsed(x: owned<string | int32 | null>): string {
            if (is<string>(x)) {
                const text = x;
                if (x === null) return "unexpected";
                return text;
            }
            return "";
        }
        export function borrowedWide(x: string | int32 | null): string {
            if (is<string>(x)) return x;
            return "";
        }
        export function repeats(x: owned<string | null>, n: int32): string {
            if (x === null) return "";
            let count = 0;
            let result = "";
            while(count < n) {
                const text = x;
                result = text;
                count += 1;
            }
            return result;
        }
        function send(x: owned<string>, fails: boolean): string {
            if (fails) throw new Error("lost");
            return x;
        }
        export function recover(x: owned<string | null>, fails: boolean): string {
            if (x === null) return "";
            try { return send(x, fails); } catch (e) { return x; }
        }
    `;
    for (const [name, expected] of [
        ["single", [moved]],
        ["borrowed", [copy]],
        ["later", [copy, moved]],
        ["testAgain", [copy]],
        ["other", [moved]],
        ["wider", [moved]],
        ["field", [moved]],
        ["stillUsed", [copy]],
        ["borrowedWide", [copy]],
        ["repeats", [copy]],
        ["recover", [copy, moved]],
    ]) {
        const chosen = selection(api, { library: true, source }, name);
        const body = api.textBody(chosen, name, null);
        const uses = [];
        for (const row of body.rows.statements) {
            const kind = api.variantStatement(row.kind);
            const input =
                kind === "Declare" ? row.kind.value.initial : kind === "ReturnValue" ? row.kind.value.value : null;
            if (input) {
                uses.push(input);
            }
        }
        for (const row of body.rows.expressions) {
            if (api.variantExpression(row.kind) === "Call") {
                uses.push(...row.kind.value.inputs);
            }
        }
        const arms = uses
            .filter(use =>
                api
                    .textExpression(body, use.expression)
                    .place?.path.some(step => api.variantComponent(step) === "ArmPath"),
            )
            .sort(
                (a, b) =>
                    api.textExpression(body, a.expression).site.start -
                    api.textExpression(body, b.expression).site.start,
            );
        assert.deepEqual(
            arms.map(use => api.variantAccess(use.access)),
            expected,
            name,
        );
        for (const use of arms) {
            if (api.variantAccess(use.access) === moved) {
                assert.equal(use.last, true, name);
                assert.equal(
                    api.textBinding(body, api.textExpression(body, use.expression).place.root.value.position).storage
                        .partial,
                    true,
                    name,
                );
            }
        }
    }
}

export function transferExits(api) {
    const fail =
        'function consume(s:owned<string>,fail:boolean): string {if(fail) throw new Error("failed");return s;}';
    selected(
        api,
        fail +
            "export function run(x: owned<string>,fail:boolean): string {try{return consume(x,fail);}catch(e){return x;}}",
        "x",
        [copy, moved],
    );
    selected(api, take + "export function run(x: owned<string>): string {try{return x;}finally{take(x);}}", "x", [
        copy,
        moved,
    ]);
}

const choices = `
    function check(text: string, marker: int32): boolean { return text === "a"; }
    function fresh(): string { return "new"; }
    function change(text: mut<string>): int32 { text = "b"; return 1; }
    function takeText(text: owned<string>): int32 { return 1; }
`;

function chosen(api, source, name) {
    const result = selection(api, { library: true, source: choices + source }, name);
    const body = api.textBody(result, name, null);
    const pairs = body.rows.expressions.filter(row => api.variantExpression(row.kind) === "Conditional");
    assert.ok(pairs.length, name);
    const arms = pairs.flatMap(row => [row.kind.value.yes, row.kind.value.no]);
    return {
        body,
        arms,
        access: arms.map(use => api.variantAccess(use.access)),
        loans: body.bindings.filter(b => b.lendInitial).map(b => b.name),
    };
}

export function choiceReads(api) {
    const source = `
        export function both(yes:boolean, a:string, b:string):boolean { return check(yes ? a : b, 0); }
        type Row = { text: string };
        function view(row: Row): borrow<Row, row> { return row; }
        export function expired(yes:boolean, a:Row, b:Row):boolean {
            return check(yes ? view(a).text : view(b).text, 0);
        }
        export function nested(yes:boolean, more:boolean, a:string, b:string):boolean {
            return check(yes ? (more ? a : b) : a, 0);
        }
        export function mix(yes:boolean, a:string):boolean { return check(yes ? a : fresh(), 0); }
        export function changed(yes:boolean, a:mut<string>, b:string):boolean {
            return check(yes ? a : b, change(a));
        }
        export function changedOther(yes:boolean, a:string, b:mut<string>):boolean {
            return check(yes ? a : b, change(b));
        }
        export function returned(yes:boolean, a:string, b:string):string { return yes ? a : b; }
        export function converted(yes:boolean, a:string):string | null { return yes ? a : null; }
        export function sibling(yes:boolean, a:owned<string>, b:owned<string>):boolean {
            return check(yes ? a : b, takeText(a));
        }
    `;
    for (const name of ["both", "nested", "sibling"]) {
        const { body, arms, access } = chosen(api, source, name);
        assert.deepEqual(
            access,
            arms.map(() => "Lend"),
            name,
        );
        for (const use of arms) {
            assert.equal(use.mode.access.label, "Read", name);
        }
        const call = body.rows.expressions.find(
            row => api.variantExpression(row.kind) === "Call" && row.kind.value.inputs.length === 2,
        );
        const first = call.kind.value.inputs[0];
        assert.equal(api.variantAccess(first.access), "Lend", name);
        if (name !== "sibling") {
            assert.equal(first.save, null, name);
        } else {
            // The other call can require saving the result of the test.
            // The saved operand is the selected loan, never an owned snapshot.
            assert.ok(first.save, name);
            assert.equal(api.textBinding(body, first.save.position).mode.access.label, "Read", name);
            const take = body.rows.expressions.find(
                row => api.variantExpression(row.kind) === "Call" && row.kind.value.inputs.length === 1,
            );
            assert.equal(api.variantAccess(take.kind.value.inputs[0].access), copy);
        }
    }
    // A temporary holder in either arm cannot be lent into the continuation.
    assert.deepEqual(chosen(api, source, "expired").access, [copy, copy]);
    for (const name of ["changed", "changedOther", "returned"]) {
        assert.deepEqual(chosen(api, source, name).access, [copy, copy], name);
    }
    assert.equal(chosen(api, source, "mix").access[0], copy);
    const converted = chosen(api, source, "converted");
    const cast = converted.body.rows.expressions.find(
        row =>
            api.variantExpression(row.kind) === "Cast" &&
            api.textExpression(converted.body, row.kind.value.value.expression).place,
    );
    assert.equal(api.variantAccess(cast.kind.value.value.access), copy);
}

export function choiceDeclarations(api) {
    const source = `
        export function fields(yes:boolean, a:{name:string}, b:{name:string}):boolean {
            const text = yes ? a.name : b.name;
            return check(text, 0);
        }
        export function later(yes:boolean, a:owned<string>, b:owned<string>):boolean {
            const text = yes ? a : b;
            const next = text;
            const left = takeText(a);
            const right = takeText(b);
            return check(next, left + right);
        }
        export function unstable(yes:boolean, a:mut<string>, b:string):boolean {
            const text = yes ? a : b;
            const n = change(a);
            return check(text, n);
        }
        export function second(yes:boolean, a:string, b:mut<string>):boolean {
            const text = yes ? a : b;
            const n = change(b);
            return check(text, n);
        }
        export function mixed(yes:boolean, a:string):boolean {
            const text = yes ? fresh() : a;
            return check(text, 0);
        }
        export function ownedResult(yes:boolean, a:string, b:string):string {
            const text = yes ? a : b;
            return text;
        }
    `;
    for (const name of ["fields", "later"]) {
        const { body, access, loans } = chosen(api, source, name);
        assert.deepEqual(loans, name === "fields" ? ["text"] : ["text", "next"], name);
        assert.deepEqual(access, ["Lend", "Lend"], name);
        if (name === "later") {
            const calls = body.rows.expressions.filter(
                row => api.variantExpression(row.kind) === "Call" && row.kind.value.inputs.length === 1,
            );
            assert.deepEqual(
                calls.map(row => api.variantAccess(row.kind.value.inputs[0].access)),
                [copy, copy],
            );
        }
    }
    for (const name of ["unstable", "second", "mixed", "ownedResult"]) {
        const { access, loans } = chosen(api, source, name);
        assert.deepEqual(loans, [], name);
        assert.ok(!access.includes("Lend"), name);
    }
}
