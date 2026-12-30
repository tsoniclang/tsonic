import { checkScalarIteration } from "../../shape.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { compile, execute, exercise, text, write } from "../../../support/project.mjs";
import { traced } from "../../../support/trace.mjs";

const sourceOf = output => output.modules.map(file => text(output, file)).join("\n");

test("entry order and the current cell survive continue and break through finally", () => {
    traced(
        `
        import { Map, Set } from "common:collections";
        export function entries(stop: int32, empty: boolean): void {
            let m = new Map<int32, int32>();
            if (!empty) {
                m.set(1, 10); m.set(2, 20); m.set(3, 30);
                m.remove(1); m.set(1, 11); m.set(2, 22);
            }
            for (const e of m) {
                try {
                    if (e.key === stop) break;
                    if (e.key === 2) continue;
                    note(e.key);
                } finally { note(e.value); }
            }
        }
        export function keys(stop: int32): void {
            let s = new Set<int32>();
            s.insert(1); s.insert(3); s.remove(1); s.insert(1);
            for (const key of s) { note(key); if (key === stop) break; }
        }
    `,
        ["entries", "keys"],
        `
        api.entries(0, true); events();
        api.entries(2, false); events(22);
        api.entries(3, false); events(22, 30);
        api.entries(0, false); events(22, 3, 30, 1, 11);
        api.keys(3); events(3);
        api.keys(0); events(3, 1);
    `,
        { dependencies: { "@tsonic/common": "*" } },
    );
});

test("element positions are relative to the slice and scalar iteration keeps whole characters", () => {
    const output = compile(
        {
            "main.ts": `
        export function parts(stop: int32, empty: boolean): int32 {
            const values: int32[4] = [8, 1, 2, 9];
            let n: int32 = 0;
            for (const a of values) n += a;
            const row: int32[] = [7, 8, 3, 4, 5, 6];
            for (const b of row.slice(1, 5).slice(1, empty ? 1 : 4)) {
                if (b === stop) break;
                n += b;
            }
            return n;
        }
        export function points(s: string): string {
            let result = "";
            for (const c of s) {
                if (c === char(" ")) continue;
                if (c === char("!")) break;
                result += \`\${c.code} \`;
            }
            return result;
        }
    `,
        },
        { names: ["parts", "points"] },
    );
    exercise(
        output,
        `
        assert.equal(api.parts(0, true), 20);
        assert.equal(api.parts(4, false), 23);
        assert.equal(api.parts(0, false), 32);
        assert.equal(api.points(""), "");
        assert.equal(api.points("A 😀!B"), "65 128512 ");
        assert.equal(api.points("😀😀"), "128512 128512 ");
    `,
    );
    checkScalarIteration(sourceOf(output));
});

test("ordinary indexed loops retain the user step and its order", () => {
    traced(
        `
        function step(i: int32): int32 { note(90 + i); return i + 2; }
        export function run(stop: int32): void {
            const a: int32[] = [1, 2, 3, 4, 5];
            for (let i: int32 = 0; i < 5; i = step(i)) {
                const n = a[uint32(i)];
                if (n === stop) break;
                if (i === 2) continue;
                note(n);
            }
        }
    `,
        ["run"],
        "api.run(5); events(1, 90, 92); api.run(9); events(1, 90, 92, 5, 94);",
    );
});

test("changing only the destination of an empty-work exit changes the independent trace", () => {
    const output = compile(
        {
            "main.ts": `
        export function count(stop: boolean): int32 {
            const rows: int32[] = [1, 2, 3];
            let n: int32 = 0;
            for (const item of rows) {
                n += item;
                if (stop) break; else continue;
            }
            return n;
        }
    `,
        },
        { names: ["count"] },
    );
    const file = output.manifest.exports[0].module,
        native = text(output, file);
    const changed = native.replace(/\bcontinue\b/, "break");
    assert.notEqual(changed, native);
    write(output.cwd, "out/diverted.mjs", changed);
    const trace = module =>
        JSON.parse(
            execute(
                output.cwd,
                `
        import { count } from "./out/${module}";
        console.log(JSON.stringify([count(true), count(false)]));
    `,
            ).stdout,
        );
    assert.deepEqual(trace(file), [1, 6]);
    assert.deepEqual(trace("diverted.mjs"), [1, 1]);
});

test("a failed next consumes the producer and a synchronous body error loses to a close error", () => {
    traced(
        `
        function* rows(fail: owned<boolean>): Sequence<int32 | null> {
            try {
                yield null;
                if (fail) throw new Error("next");
                yield 3;
            } finally {
                note(8);
                if (!fail) throw new Error("close");
            }
        }
        export function run(fail: boolean): void {
            for (const n of rows(fail)) {
                if (n === null) { note(1); continue; }
                note(n);
                throw new Error("body");
            }
        }
    `,
        ["run"],
        `
        assert.throws(() => api.run(true), /next/); events(1, 8);
        assert.throws(() => api.run(false), /close/); events(1, 3, 8);
    `,
    );
});

test("a grouped switch evaluates its subject and runs its chosen body and finalizer once", () => {
    traced(
        `
        function pick(k: int32): int32 | string | null {
            note(k);
            if (k === 0) return null;
            if (k === 1) return "one";
            return k;
        }
        export function grouped(k: int32, stop: boolean): int32 {
            let result: int32 = 0;
            try {
                const x = pick(k);
                switch (x) {
                    case null:
                    case is<string>:
                        note(10);
                        if (stop) return 7;
                        result = 8;
                    case is<int32>:
                        note(20);
                        result = x;
                }
                note(30);
                return result;
            } finally {
                note(40);
            }
        }
        `,
        ["grouped"],
        `
        assert.equal(api.grouped(0, true), 7); events(0, 10, 40);
        assert.equal(api.grouped(1, false), 8); events(1, 10, 30, 40);
        assert.equal(api.grouped(2, true), 2); events(2, 20, 30, 40);
        `,
    );
});

test("index faults precede construction and a failed bound ends the prepared element", () => {
    traced(
        `
        class Token {
            id: int32;
            constructor(n: int32) { this.id = n; note(n); }
            @drop end(this: mut<Token>): void { note(-this.id); }
        }
        function mark(n: int32, value: float64): float64 { note(n); return value; }
        export function insert(n: float64, d: float64): void {
            let rows: Token[] = [];
            rows.insert(uint32(mark(1, n)) % uint32(mark(2, d)), new Token(3));
            note(4);
        }
        `,
        ["insert"],
        `
        assert.throws(() => api.insert(-1, 0), { category: "ConversionRange", operation: "Convert" });
        events(1);
        assert.throws(() => api.insert(5, 0), { category: "ZeroDivisor", operation: "Remainder" });
        events(1, 2);
        assert.throws(() => api.insert(5, 2), { category: "Bounds", operation: "Index" });
        events(1, 2, 3, -3);
        api.insert(4, 2);
        events(1, 2, 3, 4, -3);
        `,
    );
});

test("discarded calls end only the successfully produced owners and do so once", () => {
    traced(
        `
        class Token {
            id: int32;
            constructor(id: int32) { this.id = id; }
            @drop close(this: mut<Token>): void { note(this.id); }
        }
        function make(id: int32, fail: boolean): Token {
            note(-id);
            if (fail) throw new Error("make");
            return new Token(id);
        }
        function consume(first: owned<Token>, next: int32): void { note(99); }
        function stop(): never { throw new Error("stop"); }
        export function prefix(failFirst: boolean, failSecond: boolean): void {
            make(1, failFirst);
            consume(make(2, failSecond), stop());
        }
        export function items(): void {
            let list: Token[] = [new Token(3), new Token(4), new Token(5)];
            list.pop();
            note(6);
            list.remove(0);
            note(7);
            const last = list.pop();
            if (last !== null) note(-last.id);
            note(8);
        }
        `,
        ["prefix", "items"],
        `
        assert.throws(() => api.prefix(true, false), /make/);
        events(-1);
        assert.throws(() => api.prefix(false, true), /make/);
        events(-1, 1, -2);
        assert.throws(() => api.prefix(false, false), /stop/);
        events(-1, 1, -2, 2);
        api.items();
        events(5, 6, 3, 7, -4, 8, 4);
        `,
    );
});

test("direct operands keep their position across failures and later writes", () => {
    traced(
        `
        function argument(id: int32, fail: int32): int32 {
            note(id);
            if (fail === id) throw new Error("argument");
            return id;
        }
        function combine(a: int32, b: int32): int32 { note(3); return a * 10 + b; }
        export function call(fail: int32): int32 {
            return combine(argument(1, fail), argument(2, fail));
        }
        function bump(total: mut<int32>): int32 { note(4); total = 10; return 2; }
        function next(index: mut<uint32>): int32 { note(5); index = 1; return 7; }
        export function changed(): int32 {
            let total: int32 = 3;
            total = total + bump(total);
            let values: int32[] = [1, 2];
            let i: uint32 = 0;
            values[i] = next(i);
            return total * 100 + values[0] * 10 + values[i];
        }
        `,
        ["call", "changed"],
        `
        assert.throws(() => api.call(1), /argument/);
        events(1);
        assert.throws(() => api.call(2), /argument/);
        events(1, 2);
        assert.equal(api.call(0), 12);
        events(1, 2, 3);
        assert.equal(api.changed(), 572);
        events(4, 5);
        `,
    );
});

test("a guarded old end rejoins at one installation and keeps the failure departure", () => {
    const output = traced(
        `
        class Part {
            n: int32;
            constructor(n: int32) { this.n = n; }
            @drop end(this: mut<Part>): void { note(this.n); }
        }
        export function run(take: boolean): int32 {
            let item = new Part(1);
            if (take) { const previous = move(item); }
            item = new Part(2);
            return item.n;
        }
        class Checked {
            n: int32;
            constructor(n: int32) { this.n = n; }
            @drop end(this: mut<Checked>): void {
                note(this.n);
                if (this.n === 1) throw new Error("old");
            }
        }
        export function fail(take: boolean): void {
            let value = new Checked(1);
            if (take) { const previous = move(value); }
            value = new Checked(2);
        }
        `,
        ["run", "fail"],
        `
        assert.equal(api.run(false), 2); events(1, 2);
        assert.equal(api.run(true), 2); events(1, 2);
        assert.throws(() => api.fail(false), /old/); events(1, 2);
        assert.throws(() => api.fail(true), /old/); events(1);
        `,
    );
    const body = sourceOf(output).match(/^function run\([^]*?^}/m)[0];
    assert.equal(body.match(/^\s*item = /gm)?.length, 1, body);
});

test("single-use list and text operands stay direct without crossing later writes", () => {
    const output = traced(
        `
        function rows(): int32[] { note(1); return [1, 2]; }
        function hello(s: string): string { note(2); return s; }
        function change(n: mut<int32>): int32 { note(3); n = 9; return n; }
        export function size(): uint32 { let xs: int32[] = [11]; return xs.len(); }
        export function once(): uint32 { return rows().len(); }
        export function words(s: string): string { return \`a\${hello(s)}b\${hello(s)}\`; }
        export function numbers(): string { let n: int32 = 2; return \`\${n}\${change(n)}\${n}\`; }
        `,
        ["size", "once", "words", "numbers"],
        `
        assert.equal(api.size(), 1);
        assert.equal(api.once(), 2);
        events(1);
        assert.equal(api.words("!"), "a!b!");
        events(2, 2);
        assert.equal(api.numbers(), "299");
        events(3);
        `,
    );
    const source = sourceOf(output);
    assert.match(source, /return xs\.length;/);
    assert.match(source, /return "a" \+ hello\(s\) \+ "b" \+ hello\(s\);/);
});
