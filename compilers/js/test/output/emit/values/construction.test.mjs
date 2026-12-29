import { traced } from "../../../support/trace.mjs";
import { test } from "node:test";
import { compile, exercise, installed } from "../../../support/project.mjs";
import { foreign, lent } from "../../../support/foreign.mjs";

test("a converted record can hold a class that carries a loan", () => {
    const output = foreign(
        `
        import { Cell, size } from "./foreign.js";
        import type { Options } from "./foreign.js";
        export function run(): int32 {
            let number: int32 = 6;
            let request: Options = { bytes: [7, 8], cell: new Cell(number) };
            const count = size(request);
            request.cell.n += count;
            return number;
        }
    `,
        ["run"],
        [{ declaration: "size(options: Options): int32", parameters: { options: lent } }],
        {
            header: `export class Cell { n: mut<int32>; constructor(n: mut<int32>) { this.n = n; } }
            export type Options = { bytes: uint8[]; cell: Cell };\n`,
            native: "export const size = options => options.bytes instanceof Uint8Array && options.cell ? options.bytes.length : -1;",
        },
    );
    exercise(output, "assert.equal(api.run(), 8);");
});

test("a constructor calls a method on the completed receiver or keeps the receiver private", () => {
    const output = compile(
        {
            "main.ts": `
        class Seen {
            x: int32;
            constructor(log: mut<int32>) { this.x = 2; this.note(log); this.x = 5; }
            note(log: mut<int32>): void { log = this.x; }
        }
        class Plain {
            x: int32;
            constructor(n: int32) { const get = (): int32 => n; this.x = get(); }
        }
        export function run(): int32 {
            let log: int32 = 0;
            const seen = new Seen(log);
            const plain = new Plain(7);
            return log * 100 + seen.x * 10 + plain.x;
        }
    `,
        },
        { names: ["run"] },
    );
    exercise(output, "assert.equal(api.run(), 257);");
});

test("a branch that stops leaves no arguments pending and an ignored sequence still advances", () => {
    const output = installed(
        `
        import { Atomic } from "common:atomic";
        import { Arc } from "common:arc";
        function stop(): never { throw new Error("stop"); }
        function two(a: int32, b: int32): int32 { return a + b; }
        function first(log: mut<int32>): int32 { log += 1; return log; }
        function* steps(log: owned<Arc<Atomic<int32>>>): Sequence<int32> {
            log.value.store(1); yield 4; log.value.store(2); yield 5; log.value.store(3);
        }
        export function run(ok: boolean): int32 {
            let count: int32 = 0;
            try { count = ok ? 7 : two(first(count), stop()); } catch (e) { count += 10; }
            return count;
        }
        export function all(): int32 {
            const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
            for (const ignored of steps(log.clone())) {}
            return log.value.load();
        }
    `,
        ["run", "all"],
    );
    exercise(output, "assert.deepEqual([api.run(true), api.run(false), api.all()], [7, 11, 3]);");
});

test("constructor failure uses arrival ranks until the last field and the whole hook thereafter", () => {
    traced(
        `
        class Item {
            n: int32;
            constructor(n: int32) { this.n = n; }
            @drop end(this: mut<Item>): void { note(this.n); }
        }
        class Row {
            a: Item;
            b: Item;
            c: Item;
            constructor(reverse: boolean, fail: int32) {
                if (reverse) { this.b = new Item(2); this.a = new Item(1); }
                else { this.a = new Item(1); this.b = new Item(2); }
                this.a = new Item(4);
                if (fail === 1) throw new Error("partial");
                try {
                    if (fail === 2) throw new Error("local");
                } catch { note(5); }
                this.c = new Item(3);
                try {
                    if (fail === 3) throw new Error("complete");
                } finally {
                    if (fail === 4) throw new Error("last");
                }
            }
            @drop end(this: mut<Row>): void { note(9); }
        }
        export function run(reverse: boolean, fail: int32): void {
            const row = new Row(reverse, fail);
            note(6);
        }
    `,
        ["run"],
        `
        assert.throws(() => api.run(false, 1), /partial/); events(1, 2, 4);
        assert.throws(() => api.run(true, 1), /partial/); events(1, 4, 2);
        for (const reverse of [true, false]) {
            api.run(reverse, 0); events(1, 6, 9, 3, 2, 4);
            api.run(reverse, 2); events(1, 5, 6, 9, 3, 2, 4);
            assert.throws(() => api.run(reverse, 3), /complete/); events(1, 9, 3, 2, 4);
            assert.throws(() => api.run(reverse, 4), /last/); events(1, 9, 3, 2, 4);
        }
    `,
    );
});
