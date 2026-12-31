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
    const answers = Array.from(
        text.matchAll(
            /expression=x(\d+) access=(CopyValue|Lend|MoveValue) mode=\{access=(\w+)\} place=\{root=(b\d+) path=.*? last=(true|false)/g,
        ),
    )
        .filter(m => m[4] === root)
        .sort((a, b) => positions.get(a[1]) - positions.get(b[1]))
        .map(m => {
            assert.ok(positions.has(m[1]));
            if (m[2] === moved) {
                assert.equal(m[5], "true", source);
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
        ["wider", [copy]],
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
            .filter(use => use.place?.path.some(step => api.variantComponent(step) === "ArmPath"))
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
                assert.equal(api.textBinding(body, use.place.root.value.position).storage.partial, true, name);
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
