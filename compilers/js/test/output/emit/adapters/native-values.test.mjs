import assert from "node:assert/strict";
import { test } from "node:test";
import { foreign, lent, marker, quiet } from "../../../support/foreign.mjs";
import { exercise, text } from "../../../support/project.mjs";

const fails = { fails: true },
    keeps = { keeps: true };

const outcome = 'const outcome = task => task.catch(reason => "failed: " + (reason.message ?? reason));';

test("native fixed halves cross as ordinary arrays and return to half storage inside lists too", () => {
    const output = foreign(
        `
        import { inspect, read, nested, readNested, controls } from "./foreign.js";
        export function run(): void {
            const halves: float16[2] = [1, 2];
            inspect(halves);
            inspect(read());
            nested(readNested());
            const bytes: uint8[2] = [3, 4];
            const list: float16[] = [5, 6];
            controls(bytes, list);
        }
    `,
        ["run"],
        [
            { declaration: "inspect(xs: float16[2]): void", parameters: { xs: lent } },
            { declaration: "read(): float16[2]" },
            { declaration: "nested(rows: float16[][2]): void", parameters: { rows: lent } },
            { declaration: "readNested(): float16[][2]" },
            {
                declaration: "controls(bytes: uint8[2], list: float16[]): void",
                parameters: { bytes: lent, list: lent },
            },
        ],
        {
            native: `
        export const seen = [];
        export function inspect(xs) { seen.push([Array.isArray(xs), xs.length, ...xs]); }
        export function read() { return [1.0001, -2.0001]; }
        export function readNested() { return [[3.0001, 4.0001]]; }
        export function nested(rows) { seen.push(Array.isArray(rows)); inspect(rows[0]); }
        export function controls(bytes, list) { seen.push(bytes instanceof Uint8Array); inspect(list); }
    `,
        },
    );
    exercise(
        output,
        `
        import { seen } from "./provided.js";
        api.run();
        assert.deepEqual(seen, [[true, 2, 1, 2], [true, 2, 1, -2], true, [true, 2, 3, 4], true, [true, 2, 5, 6]]);
    `,
    );
});

test("a task is a promise on the side of a native file, in both directions", () => {
    const output = foreign(
        `
        import { load, refuse, plain, use, name } from "./foreign.js";
        export async function sum(): Task<int32> { return await load(3) + await plain(); }
        export async function refused(): Task<int32> { return await refuse(); }
        async function twice(value: owned<int32>): Task<int32> { return value * 2 + await load(value); }
        async function broken(value: owned<int32>): Task<int32> { if (value > 0) throw new Error("own"); return value; }
        export async function called(): Task<string> { return await use(value => twice(value)) + "/" + await use(value => broken(value)); }
        export async function named(): Task<string | null> { return await name(); }
    `,
        ["sum", "refused", "called", "named"],
        [
            { declaration: "load(value: int32): Task<int32>", rules: fails, parameters: { value: lent } },
            { declaration: "refuse(): Task<int32>", rules: fails },
            { declaration: "plain(): Task<int32>", rules: fails },
            {
                declaration: "use(run: owned<(value: owned<int32>) => Task<int32>>): Task<string>",
                rules: { ...fails, reenters: true },
                parameters: { run: { ...lent, ...keeps, calls: ["later", "repeated"], accepts: "native" } },
            },
            { declaration: "name(): Task<string | null>", rules: fails },
        ],
        {
            native: `
        export const load = async value => value + 1;
        export const refuse = () => Promise.reject("no");
        export const plain = () => 10;
        export const name = async () => null;
        export async function use(run) {
            const task = run(4);
            if (!(task instanceof Promise)) throw new Error("not a promise");
            try { return String(await task); } catch (error) { return "caught " + error.message; }
        }
    `,
        },
    );
    exercise(
        output,
        `${outcome}
        assert.equal(await outcome(api.sum()), 14);
        assert.equal(await outcome(api.refused()), "failed: no");
        assert.equal(await outcome(api.called()), "13/caught own");
        assert.equal(await outcome(api.named()), null);
    `,
    );
});

test("bytes are a Uint8Array that nobody copies", () => {
    const output = foreign(
        `
        import { read, store, view, parts, maybe, join, page, fill, count } from "./foreign.js";
        import type { Page } from "./foreign.js";
        export function length(): int32 { const bytes = read(); return int32(bytes.len()) * 1000 + int32(bytes[0]); }
        export function stored(): void { let bytes: uint8[] = [1, 2]; bytes.push(3); view(bytes); view(bytes.slice(1, 3)); store(move(bytes)); }
        export function listed(): int32 { let sum = 0; for (const part of parts([[1], [2, 3]])) sum += int32(part.len()); return sum; }
        export function absent(): boolean { return maybe(false) === null && maybe(true) !== null; }
        export function joined(): int32 { const all: uint8[][] = [[1, 2], [3], [4]]; return int32(join(all.slice(1, 3)).len()); }
        export function filled(): int32 {
            let bytes: uint8[] = [1, 2, 3, 4];
            bytes.push(5);
            fill(bytes.slice(1, 5));
            let numbers: int32[] = [1, 2, 3];
            { let part: mut<Slice<int32>> = numbers.slice(1, 3); count(part); }
            let sum = 0;
            for (const byte of bytes) sum = sum * 10 + int32(byte);
            for (const number of numbers) sum = sum * 10 + number;
            return sum;
        }
        export function paged(): int32 { const next = page({ path: "a", content: [7, 8] }); return int32(next.content.len()); }
    `,
        ["length", "stored", "listed", "absent", "joined", "filled", "paged"],
        [
            { declaration: "read(): uint8[]" },
            { declaration: "store(bytes: owned<uint8[]>): void", parameters: { bytes: keeps } },
            { declaration: "view(bytes: Slice<uint8>): void", parameters: { bytes: lent } },
            { declaration: "parts(list: uint8[][]): uint8[][]", parameters: { list: lent } },
            { declaration: "maybe(there: boolean): uint8[] | null", parameters: { there: lent } },
            { declaration: "join(list: Slice<uint8[]>): uint8[]", parameters: { list: lent } },
            {
                declaration: "fill(part: mut<Slice<uint8>>): void",
                parameters: { part: { ...lent, writes: ["contents", "none"] } },
            },
            {
                declaration: "count(part: mut<Slice<int32>>): void",
                parameters: { part: { ...lent, writes: ["contents", "none"] } },
            },
            { declaration: "page(value: Page): Page", parameters: { value: lent } },
        ],
        {
            header: "export type Page = { path: string; content: uint8[] };\n",
            native: `
        export const seen = [], source = Buffer.from("abc");
        export const read = () => source;
        export const store = bytes => { seen.push(bytes); };
        export const view = bytes => { seen.push([bytes.constructor === Uint8Array, ...bytes]); };
        export const parts = list => { if (!list.every(part => part instanceof Uint8Array)) throw new Error("form"); return [...list, Buffer.alloc(4)]; };
        export const maybe = there => there ? new Uint8Array(1) : null;
        export const join = ({ data, start, count }) => Buffer.concat(data.slice(start, start + count));
        export const fill = part => { if (part.length !== 4) throw new Error("length"); part.set([6, 7, 8, 9]); };
        export const count = ({ data, start, count }) => { for (let i = 0; i < count; i++) data[start + i] = i; };
        export const page = ({ path, content }) => ({ path, content: Buffer.concat([content, content]) });
    `,
        },
    );
    exercise(
        output,
        `
        import { seen, source } from "./provided.js";
        assert.equal(api.length(), 3097);
        api.stored();
        assert.deepEqual(seen.slice(0, 2), [[true, 1, 2, 3], [true, 2, 3]]);
        assert.deepEqual([seen[2].constructor, ...seen[2]], [Uint8Array, 1, 2, 3]);
        assert.equal(api.listed(), 7);
        assert.equal(api.absent(), true);
        assert.equal(api.joined(), 2);
        assert.equal(api.filled(), 16789101);
        assert.equal(api.paged(), 4);
    `,
    );
});

test("an async sequence is an async iterable, and leaving the loop ends it", () => {
    const output = foreign(
        `
        import { opened, pieces, stream, failing, total } from "./foreign.js";
        export async function all(): Task<int32> { let sum = 0; for await (const piece of pieces()) sum += int32(piece.len()); return sum; }
        export async function first(): Task<int32> { for await (const piece of stream()) return int32(piece.len()); return 0; }
        export async function broken(): Task<int32> { let count = 0; for await (const piece of failing()) count += 1; return count; }
        async function* own(): AsyncSequence<uint8[]> { yield [1, 2]; yield [3]; }
        export async function given(): Task<int32> { return await total(own()); }
        export function unused(): void { const none = pieces(); }
        export async function later(): Task<int32> { let sum = 0; for await (const piece of await opened()) sum += int32(piece.len()); return sum; }
    `,
        ["all", "first", "broken", "given", "unused", "later"],
        [
            { declaration: "opened(): Task<AsyncSequence<uint8[]>>", rules: fails },
            { declaration: "pieces(): AsyncSequence<uint8[]>", rules: fails },
            { declaration: "stream(): AsyncSequence<uint8[]>", rules: fails },
            { declaration: "failing(): AsyncSequence<int32>", rules: fails },
            {
                declaration: "total(source: owned<AsyncSequence<uint8[]>>): Task<int32>",
                rules: { ...fails, reenters: true },
                parameters: { source: keeps },
            },
        ],
        {
            native: `
        import { Readable } from "node:stream";
        export const seen = [];
        export async function* pieces() { try { yield Buffer.from("ab"); yield Buffer.from("c"); } finally { seen.push("ended"); } }
        export const stream = () => new Readable({ highWaterMark: 1, read() { this.push(Buffer.from("xyz")); }, destroy(error, done) { seen.push("destroyed"); done(); } });
        export async function opened() {
            await null;
            const inner = pieces();
            return { next: () => inner.next(), return: value => { seen.push("returned"); return inner.return(value); }, [Symbol.asyncIterator]() { return this; } };
        }
        export async function* failing() { yield 1; throw "no more"; }
        export async function total(source) { let sum = 0; for await (const piece of source) sum += piece.length * (piece instanceof Uint8Array ? 1 : 100); return sum; }
    `,
        },
    );
    exercise(
        output,
        `import { seen } from "./provided.js"; ${outcome}
        assert.equal(await outcome(api.all()), 3);
        assert.deepEqual(seen.splice(0), ["ended"]);
        assert.equal(await outcome(api.first()), 3);
        await new Promise(done => setTimeout(done, 20));
        assert.deepEqual(seen.splice(0), ["destroyed"]);
        assert.equal(await outcome(api.broken()), "failed: no more");
        assert.equal(await outcome(api.given()), 3);
        api.unused();
        assert.equal(await outcome(api.later()), 3);
        seen.length = 0;
        assert.equal(await api.later(), 3);
        assert.deepEqual(seen, ["ended"]);
    `,
    );
});

test("a guarded old end that fails installs the prepared sequence before unwinding", () => {
    const output = foreign(
        `
        import { rows } from "./foreign.js";
        export function fail(take: boolean): void {
            let value = rows(1);
            if (take) { const previous = move(value); }
            value = rows(2);
        }
    `,
        ["fail"],
        [{ declaration: "rows(id: int32): Sequence<int32>", parameters: { id: lent }, rules: fails }],
        {
            native: `
        export const log = [];
        export function rows(id) {
            return {
                next() { throw new Error("opened"); },
                [Symbol.iterator]() { return this; },
                return() {
                    log.push(id);
                    if (id === 1) throw new Error("old");
                    return { done: true };
                }
            };
        }
    `,
        },
    );
    exercise(
        output,
        `
        import { log } from "./provided.js";
        assert.throws(() => api.fail(false), /old/);
        assert.deepEqual(log, [1, 2]);
        log.length = 0;
        assert.throws(() => api.fail(true), /old/);
        assert.deepEqual(log, [1]);
    `,
    );
});

test("unread converted bytes wait for the provider return and never open its iterator", () => {
    const output = foreign(
        `
        import { bytes } from "./foreign.js";
        export async function run(): Task<int32> {
            const all = bytes();
            return 0;
        }
    `,
        ["run"],
        [{ declaration: "bytes(): AsyncSequence<uint8[]>", rules: fails }],
        {
            native: `
        export const log = [];
        export function bytes() {
            return {
                [Symbol.asyncIterator]() { throw new Error("opened"); },
                async return() { await null; log.push(1); throw new Error("close"); }
            };
        }
    `,
        },
    );
    exercise(
        output,
        `
        import { log } from "./provided.js";
        await assert.rejects(api.run(), /close/);
        assert.deepEqual(log, [1]);
    `,
    );
});

test("release of an unread async iterable awaits only a return method that exists", () => {
    const output = foreign(
        `
        import { counts } from "./foreign.js";
        export async function run(kind: int32, skip: boolean): Task<int32> {
            const all = counts(kind);
            if (skip) return 0;
            let sum: int32 = 0;
            for await (const n of move(all)) sum += n;
            return sum;
        }
    `,
        ["run"],
        [{ declaration: "counts(kind: int32): AsyncSequence<int32>", rules: fails }],
        {
            native: `
        import { Readable } from "node:stream";
        export const log = [];
        export function counts(kind) {
            if (kind === 0) return Readable.from([1, 2, 3]);
            return {
                [Symbol.asyncIterator]() { throw new Error("opened"); },
                async return() { await null; log.push(kind); if (kind === 2) throw new Error("close"); }
            };
        }
    `,
        },
    );
    exercise(
        output,
        `
        import { log } from "./provided.js";
        assert.equal(await api.run(0, false), 6);
        assert.equal(await api.run(0, true), 0);
        assert.equal(await api.run(1, true), 0);
        assert.deepEqual(log, [1]);
        await assert.rejects(api.run(2, true), /close/);
        assert.deepEqual(log, [1, 2]);
    `,
    );
});

test("a task releases its stop handle after the last piece of the answer", () => {
    const output = foreign(
        `
        import { Stop, get, pieces } from "./foreign.js";
        import type { Head } from "./foreign.js";
        class Open {
            private readonly stop: Stop;
            constructor(stop: Stop) { this.stop = stop; }
            @drop end(this: mut<Open>): void { this.stop.now(); }
        }
        class Response {
            private readonly head: Head;
            private readonly open: Open;
            constructor(head: Head, open: owned<Open>) { this.head = head; this.open = move(open); }
            async size(this: owned<Response>): Task<int32> {
                let sum = 0;
                for await (const piece of pieces(this.head)) sum += int32(piece.len());
                return sum;
            }
        }
        async function request(delay: owned<int32>): Task<Response> {
            const stop = new Stop();
            const open = new Open(stop);
            const head = await get(delay, stop);
            return new Response(head, move(open));
        }
        export async function read(delay: owned<int32>): Task<int32> {
            const response = await request(delay);
            return await move(response).size();
        }
    `,
        ["read"],
        [],
        {
            native: `
        export const seen = [];
        export class Stop { #controller = new AbortController(); get signal() { return this.#controller.signal; } now() { this.#controller.abort(); } }
        const wait = (time, signal) => new Promise((done, fail) => {
            const timer = setTimeout(done, time);
            signal.addEventListener("abort", () => { clearTimeout(timer); fail(signal.reason); });
        });
        export async function get(delay, stop) {
            stop.signal.addEventListener("abort", () => seen.push("stopped"));
            await wait(delay, stop.signal);
            return { async *[Symbol.asyncIterator]() { for (let i = 0; i < 3; i++) { await wait(delay, stop.signal); seen.push("piece"); yield new Uint8Array(2); } } };
        }
        export const pieces = head => head;
    `,
            header: `import { Stop as NativeStop, get as nativeGet, pieces as nativePieces } from "./provided.js";
        attr(native({ binds: NativeStop, category: "handle", identity: true }), {
            constructor: ${marker(quiet)}, now: ${marker({ ...quiet, receiver: lent })}
        });
        export declare class Stop implements Copy { constructor(); now(): void; }
        attr(native({ category: "handle", identity: true }));
        export declare class Head implements Copy {}
        attr(${marker({ ...quiet, ...fails }, "nativeGet")}, { delay: ${marker(lent)}, stop: ${marker(lent)} });
        export declare function get(delay: int32, stop: Stop): Task<Head>;
        attr(${marker({ ...quiet, ...fails }, "nativePieces")}, { head: ${marker(lent)} });
        export declare function pieces(head: Head): AsyncSequence<uint8[]>;`,
        },
    );
    exercise(
        output,
        `import { seen } from "./provided.js"; ${outcome}
        const later = time => new Promise(done => setTimeout(done, time));
        assert.equal(await outcome(api.read(1)), 6);
        assert.deepEqual(seen.splice(0), ["piece", "piece", "piece", "stopped"]);
        const reading = api.read(5);
        while (seen.length === 0) await later(1);
        assert.equal(await reading, 6);
        assert.deepEqual(seen, ["piece", "piece", "piece", "stopped"]);
    `,
    );
});

test("forwarded places share the failure adapter across type arguments", () => {
    const output = foreign(
        `import { add } from "./foreign.js";
        export function both(x: int32, s: string): int32 {
            let total: int32 = 0;
            add<int32>(total, x);
            add<string>(total, s);
            return total;
        }`,
        ["both"],
        [
            {
                declaration: "add<T>(total: mut<int32>, sample: T): void",
                rules: fails,
                parameters: { total: { ...lent, writes: ["replace", "none"] }, sample: lent },
            },
        ],
        {
            native: `export function add(base, key, sample) {
            if (sample === "fail") throw new Error("bad sample");
            base[key] += Number(sample);
        }`,
        },
    );
    const code = text(output, output.manifest.exports[0].module);
    assert.equal(code.match(/function add(?:_\d+)?\(total, key, sample\)/g)?.length, 1);
    exercise(
        output,
        `assert.equal(api.both(4, "5"), 9);
        assert.throws(() => api.both(4, "fail"), /bad sample/);`,
    );
});

test("unchanged generic native calls share a guard and function values keep their own identities", () => {
    const native = `export function measure(sample, offset) {
        if (sample === "fail") throw new Error("bad sample");
        return Number(sample) + offset;
    }`;
    const declarations = [
        {
            declaration: "measure<T>(sample: T, offset: int32): int32",
            rules: fails,
            parameters: { sample: lent, offset: lent },
        },
    ];
    const source = `
        import { measure } from "./foreign.js";
        export function both(x: int32, s: string): int32 {
            return measure<int32>(x, 2) + measure<string>(s, 3);
        }
    `;
    const guards = output =>
        text(output, output.manifest.exports[0].module).match(/function measure(?:_\d+)?\(sample, offset\) \{/g) ?? [];
    const calls = foreign(source, ["both"], declarations, { native });
    assert.equal(guards(calls).length, 1);
    exercise(
        calls,
        `
        assert.equal(api.both(4, "5"), 14);
        assert.throws(() => api.both(4, "fail"), /bad sample/);
    `,
    );
    // Only concrete declarations can be named as function values. Both exports bind the same JS provider.
    const values = foreign(
        `
        import { numberOf, textOf } from "./foreign.js";
        export function numbers(): (sample: int32, offset: int32) => int32 { return numberOf; }
        export function texts(): (sample: string, offset: int32) => int32 { return textOf; }
    `,
        ["numbers", "texts"],
        [
            { ...declarations[0], declaration: "numberOf(sample: int32, offset: int32): int32" },
            { ...declarations[0], declaration: "textOf(sample: string, offset: int32): int32" },
        ],
        { native: native + "\nexport { measure as numberOf, measure as textOf };" },
    );
    exercise(
        values,
        `
        assert.notEqual(api.numbers(), api.texts());
        assert.equal(api.numbers()(4, 2), 6);
        assert.equal(api.texts()("5", 3), 8);
    `,
    );
});

test("a function without such a type is used directly, and one that owns something can still be released", () => {
    const output = foreign(
        `
        import { add, keep } from "./foreign.js";
        class Held { @drop end(this: mut<Held>): void { add(1); } }
        export function sum(): int32 { return add(2); }
        export function hold(): void { const held = new Held(); keep(move(() => { const own: borrow<Held> = held; return [1, 2]; })); }
    `,
        ["sum", "hold"],
        [
            { declaration: "add(value: int32): int32", parameters: { value: lent } },
            {
                declaration: "keep(make: owned<() => uint8[]>): void",
                parameters: { make: { ...lent, ...keeps, calls: ["later", "repeated"], accepts: "native" } },
            },
        ],
        {
            native: "export let sum = 0, kept; export const add = value => sum += value; export const keep = make => { kept = make; };",
        },
    );
    assert.doesNotMatch(text(output, output.manifest.exports[0].module), /function add/);
    exercise(
        output,
        `
        import { sum, kept } from "./provided.js";
        assert.equal(api.sum(), 2);
        api.hold();
        assert.deepEqual([...kept()], [1, 2]);
        assert.equal(sum, 2);
        kept.release();
        assert.equal(sum, 3);
    `,
    );
});

test("a closure that a native file keeps is released with everything that its nodes own", () => {
    const output = foreign(
        `
        import { add, keep } from "./foreign.js";
        class Held { @drop end(this: mut<Held>): void { add(1); } }
        @reference class Node { next: (() => int32) | null; held: Held; constructor(next: owned<(() => int32) | null>) { this.next = move(next); this.held = new Held(); } }
        function closure(node: owned<Node>): () => int32 { return move(() => { const own: borrow<Node> = node; return own.next === null ? 1 : 2; }); }
        export function sum(): int32 { return add(0); }
        export function hold(count: int32): void {
            let node = new Node(null);
            for (let i = 1; i < count; i += 1) node = new Node(closure(move(node)));
            keep(closure(move(node)));
        }
    `,
        ["sum", "hold"],
        [
            { declaration: "add(value: int32): int32", parameters: { value: lent } },
            {
                declaration: "keep(make: owned<() => int32>): void",
                parameters: { make: { ...lent, ...keeps, calls: ["later", "repeated"], accepts: "native" } },
            },
        ],
        {
            native: "export let sum = 0, kept; export const add = value => sum += value; export const keep = make => { kept = make; };",
        },
    );
    exercise(
        output,
        `
        import { sum, kept } from "./provided.js";
        api.hold(100000);
        assert.deepEqual([kept(), sum], [2, 0]);
        kept.release();
        assert.equal(sum, 100000);
    `,
    );
});

test("a native file cannot get a task that somebody else owns", () => {
    foreign(
        `import { watch } from "./foreign.js"; async function one(): Task<int32> { return 1; }
        export async function run(): Task<int32> { const task = one(); watch(task); return await move(task); }`,
        ["run"],
        [{ declaration: "watch(task: Task<int32>): void", parameters: { task: lent } }],
        { native: "export const watch = task => {};", reject: /JS_PROVIDER watch gets a task that it does not own/ },
    );
});

test("the methods of a class get bytes in the same way, also for a part from the middle of a list", () => {
    const rules = { ...quiet, ...fails, receiver: lent },
        handle = { category: "handle", identity: true };
    const output = foreign(
        `
        import { Encoder, Decoder } from "./foreign.js";
        export function written(): string {
            let bytes: uint8[] = [0];
            const encoder = new Encoder();
            encoder.encodeInto("A", bytes);
            let more: uint8[] = [1, 2, 3, 4];
            encoder.encodeInto("BC", more.slice(1, 3));
            let result = "";
            for (const byte of bytes) result += \`\${byte}/\`;
            for (const byte of more) result += \`\${byte},\`;
            return result;
        }
        export function read(): string {
            const bytes: uint8[] = [65, 0xe2, 0x82, 0xac, 66];
            const decoder = new Decoder();
            return decoder.decode(bytes.slice(1, 3), true) + "|" + decoder.decode(bytes.slice(3, 5), false);
        }
    `,
        ["written", "read"],
        [],
        {
            header: `import { Encoder as NativeEncoder, Decoder as NativeDecoder } from "./provided.js";
            attr(${marker(handle, "NativeEncoder")}, { constructor: ${marker(quiet)},
                encodeInto: [${marker(rules)}, { bytes: native({ escapes: "no", writes: ["contents", "none"] }) }] });
            export declare class Encoder implements Copy { constructor(); encodeInto(text: string, bytes: mut<Slice<uint8>>): void; }
            attr(${marker(handle, "NativeDecoder")}, { constructor: ${marker(quiet)}, decode: [${marker(rules)}, { bytes: ${marker(lent)} }] });
            export declare class Decoder implements Copy { constructor(); decode(bytes: Slice<uint8>, more: boolean): string; }`,
            native: `
            export class Encoder { #own = new TextEncoder(); encodeInto(text, bytes) { this.#own.encodeInto(text, bytes); } }
            export class Decoder { #own = new TextDecoder(); decode(bytes, more) { return this.#own.decode(bytes, { stream: more }); } }
        `,
        },
    );
    exercise(output, `assert.deepEqual([api.written(), api.read()], ["65/1,66,67,4,", "|\u20acB"]);`);
});

test("a native function returned as a value gets a place and returns its key after the bytes", () => {
    const output = foreign(
        `
        import { lookup } from "./foreign.js";
        class Pair { a: int32; b: int32; constructor() { this.a = 1; this.b = 2; } }
        function increment(x: mut<int32>): void { x += 1; }
        export function edit(p: mut<Pair>): void {
            const f = lookup();
            const bytes: uint8[] = [5, 8];
            increment(f(p.a, bytes));
            increment(f(p.b, bytes));
        }
    `,
        ["edit"],
        [{ declaration: "lookup(): (x: mut<int32>, bytes: uint8[]) => mut<int32, x>" }],
        {
            native: `
        import assert from "node:assert/strict";
        export function lookup() {
            return (base, key, bytes, out) => {
                assert.deepEqual(bytes, Uint8Array.of(5, 8));
                base[key] += bytes[0];
                out[0] = key;
                return base;
            };
        }
    `,
        },
    );
    exercise(
        output,
        `
        const p = { a: 2, b: 4 };
        api.edit([p], 0);
        assert.deepEqual(p, { a: 8, b: 10 });
    `,
    );
});

test("a native file calls a program function with a place and a second input for reading", () => {
    const output = foreign(
        `
        import { visit } from "./foreign.js";
        function edit(x: mut<int32>, bytes: uint8[]): mut<int32, x> { x += int32(bytes[1]); return x; }
        export function run(): int32 { return visit(edit); }
    `,
        ["run"],
        [
            {
                declaration: "visit(f: (x: mut<int32>, bytes: uint8[]) => mut<int32, x>): int32",
                rules: { ...fails, reenters: true },
                parameters: { f: { ...lent, calls: ["during", "repeated"], accepts: "passes" } },
            },
        ],
        {
            native: `
        import assert from "node:assert/strict";
        export function visit(f) {
            const box = { n: 3 }, out = [];
            const base = f(box, "n", Uint8Array.of(4, 9), out);
            assert.equal(base, box);
            assert.equal(out[0], "n");
            return box.n;
        }
    `,
        },
    );
    exercise(output, "assert.equal(api.run(), 12);");
});

test("a function in a list reads a scalar and receives a place even with a single constant key", () => {
    const output = foreign(
        `
        import { edits } from "./foreign.js";
        class Pair { a: int32; b: int32; constructor() { this.a = 3; this.b = 7; } }
        export function run(): int32 {
            let pair = new Pair();
            const functions = edits();
            functions[0](pair.a, pair.b);
            return pair.a;
        }
    `,
        ["run"],
        [{ declaration: "edits(): ((x: mut<int32>, y: int32) => void)[]" }],
        {
            native: `
        import assert from "node:assert/strict";
        export const edits = () => [(base, key, y) => {
            assert.equal(key, "a");
            assert.equal(y, 7);
            base[key] += y;
        }];
    `,
        },
    );
    exercise(output, "assert.equal(api.run(), 10);");
});

test("a returned function takes a callback with its own input and result places", () => {
    const output = foreign(
        `
        import { caller } from "./foreign.js";
        function identity(x: mut<int32>): mut<int32> { return x; }
        export function run(): int32 { const call = caller(); return call(identity); }
    `,
        ["run"],
        [
            {
                declaration: "caller(): (f: (x: mut<int32>) => mut<int32, x>) => int32",
                rules: { result: [{ calls: ["during", "repeated"], accepts: "passes" }] },
            },
        ],
        {
            native: `
        import assert from "node:assert/strict";
        export const caller = () => f => {
            const box = [7, 13], out = [];
            const base = f(box, 1, out);
            assert.equal(base, box);
            assert.equal(out[0], 1);
            return base[out[0]];
        };
    `,
        },
    );
    exercise(output, "assert.equal(api.run(), 13);");
});

test("a native sequence supplies byte lists that a slice passes back to a native file", () => {
    const output = foreign(
        `
        import { rows, sum } from "./foreign.js";
        export function run(): int32 {
            let values: uint8[][] = [[99]];
            for (const row of rows()) values.push(move(row));
            return sum(values.slice(1, 3));
        }
    `,
        ["run"],
        [
            { declaration: "rows(): Sequence<uint8[]>" },
            { declaration: "sum(x: Slice<uint8[]>): int32", parameters: { x: lent } },
        ],
        {
            native: `
        import assert from "node:assert/strict";
        export function* rows() { yield Uint8Array.of(1, 2); yield Uint8Array.of(3, 4); }
        export function sum({ data, start, count }) {
            assert.equal(count, 2);
            assert.deepEqual(data.slice(start, start + count), [Uint8Array.of(1, 2), Uint8Array.of(3, 4)]);
            return data[start][0] + data[start + 1][1];
        }
    `,
        },
    );
    exercise(output, "assert.equal(api.run(), 5);");
});

test("a callback reads a byte slice, an offset slice of byte lists and a fixed byte array", () => {
    const output = foreign(
        `
        import { run } from "./foreign.js";
        function count(a: Slice<uint8>, b: Slice<uint8[]>, c: uint8[2]): int32 {
            return int32(a[1]) + int32(b[0][1]) + int32(c[1]);
        }
        export function total(): int32 { return run(count); }
    `,
        ["total"],
        [
            {
                declaration: "run(f: (a: Slice<uint8>, b: Slice<uint8[]>, c: uint8[2]) => int32): int32",
                rules: { ...fails, reenters: true },
                parameters: { f: { ...lent, calls: ["during", "repeated"], accepts: "passes" } },
            },
        ],
        {
            native: `
        export function run(f) {
            const part = { data: [Uint8Array.of(7), Uint8Array.of(33, 44)], start: 1, count: 1 };
            return f(Uint8Array.of(10, 11), part, Uint8Array.of(90, 91));
        }
    `,
        },
    );
    exercise(output, "assert.equal(api.total(), 146);");
});

test("native unions carry bytes as a fixed array, a function result and a record field", () => {
    const output = foreign(
        `
        import { fixed, make, data, kind } from "./foreign.js";
        export function run(ok: boolean): string {
            const a = fixed(ok);
            const b = make();
            const c = data(ok);
            const text = is<string>(a) ? a : \`\${a[1]}\`;
            const called = is<string>(b) ? b : kind(b());
            const item = is<string>(c) ? c : kind(c.bytes);
            return \`\${text} \${called} \${item} \${kind("end")}\`;
        }
    `,
        ["run"],
        [
            { declaration: "fixed(flag: boolean): uint8[2] | string", parameters: { flag: lent } },
            { declaration: "make(): (() => uint8[]) | string" },
            { declaration: "data(flag: boolean): { bytes: uint8[] } | string", parameters: { flag: lent } },
            { declaration: "kind(value: uint8[] | string): string", parameters: { value: lent } },
        ],
        {
            native: `
        export const fixed = ok => ok ? Uint8Array.of(3, 5) : "none";
        export const make = () => () => Uint8Array.of(11, 12);
        export const data = ok => ok ? { bytes: Uint8Array.of(17, 21) } : "none";
        export const kind = v => typeof v === "string" ? v : v instanceof Uint8Array ? String(v[1]) : "wrong";
    `,
        },
    );
    exercise(
        output,
        `
        assert.equal(api.run(true), "5 12 21 end");
        assert.equal(api.run(false), "none 12 none end");
    `,
    );
});

test("a native declaration converts bytes between the input key and returned key", () => {
    const output = foreign(
        `
        import { adjust } from "./foreign.js";
        class Pair { a: int32; b: int32; constructor() { this.a = 1; this.b = 2; } }
        function increment(x: mut<int32>): void { x += 1; }
        export function edit(p: mut<Pair>): void {
            const bytes: uint8[] = [3, 7];
            increment(adjust(p.b, bytes));
        }
    `,
        ["edit"],
        [
            {
                declaration: "adjust(x: mut<int32>, bytes: uint8[]): mut<int32, x>",
                parameters: { x: { escapes: "result", writes: ["replace", "none"] }, bytes: lent },
            },
        ],
        {
            native: `
        import assert from "node:assert/strict";
        export function adjust(base, key, bytes, out) {
            assert.deepEqual(bytes, Uint8Array.of(3, 7));
            base[key] += bytes[1];
            out[0] = key;
            return base;
        }
    `,
        },
    );
    exercise(output, "const p = {a: 9, b: 4}; api.edit([p], 0); assert.deepEqual(p, {a: 9, b: 12});");
});

test("a native file passes a union of two object types back for the program to inspect", () => {
    const output = foreign(
        `
        import { Packet, relay } from "./foreign.js";
        export function run(): int32 {
            const bytes: uint8[] = [1, 2, 3];
            const first = relay(move(bytes));
            const second = relay(new Packet());
            const length = is<Packet>(first) ? 0 : int32(first.len());
            return length * 10 + (is<Packet>(second) ? second.label : 0);
        }
    `,
        ["run"],
        [
            {
                declaration: "relay(input: owned<uint8[] | Packet>): uint8[] | Packet",
                parameters: { input: { keeps: false } },
            },
        ],
        {
            header: "export class Packet { label: int32; constructor() { this.label = 4; } }\n",
            native: "export const relay = value => value;",
        },
    );
    exercise(output, "assert.equal(api.run(), 34);");
});

test("a native result keeps the bounds of a borrowed slice of converted elements", () => {
    const output = foreign(
        `
        import { middle } from "./foreign.js";
        export function run(): int32 {
            const data: uint8[][] = [[1], [2], [3], [4]];
            const part = middle(data);
            return int32(part.len()) * 100 + int32(part[0][0]) * 10 + int32(part[1][0]);
        }
    `,
        ["run"],
        [
            {
                declaration: "middle(data: Slice<uint8[]>): borrow<Slice<uint8[]>, data>",
                parameters: { data: { escapes: "result" } },
            },
        ],
        {
            native: `
        let called = false;
        export function middle({ data, start, count }) {
            if (called) throw new Error("repeated call");
            called = true;
            return { data, start: start + 1, count: count - 2 };
        }
    `,
        },
    );
    exercise(output, "assert.equal(api.run(), 223);");
});

test("mutable access boxes a local after either branch gives it a value", () => {
    const output = foreign(
        `
        import { step } from "./foreign.js";
        export function run(flag: boolean): int32 {
            let value: int32;
            if (flag) value = 1; else value = 4;
            step(value);
            return value;
        }
    `,
        ["run"],
        [
            {
                declaration: "step(value: mut<int32>): void",
                parameters: { value: { ...lent, writes: ["replace", "none"] } },
            },
        ],
        { native: "export function step(base, key) { base[key] += 1; }" },
    );
    exercise(output, "assert.deepEqual([api.run(true), api.run(false)], [2, 5]);");
});
