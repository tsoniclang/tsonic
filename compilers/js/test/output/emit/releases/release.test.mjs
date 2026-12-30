import assert from "node:assert/strict";
import { test } from "node:test";
import { run } from "../../../support/source.mjs";
import { exercise, installed, text } from "../../../support/project.mjs";

const owners = `
    declare function record(number: int32): void;
    type Job = Sequence<int32>;
    interface View { id(): int32; }
    class File implements View {
        number: int32;
        constructor(number: int32) { this.number = number; }
        id(): int32 { return this.number; }
        @drop close(this: mut<File>): void { record(this.number); }
    }
    export function discard(it: owned<File>): void {}
`;
const union = `
    class Other {
        number: int32;
        more: int32;
        constructor(n: int32) { this.number = n; this.more = 0; }
        @drop close(this: mut<Other>): void { record(this.number); }
    }
    type Many = File | Other | int32;
    function many(it: owned<Many>): void {}
`;

async function host(source) {
    const { api, text, locate } = await run(owners + source, {
        rules: { record: { fails: false, reenters: false, requires: "nothing", thread: "any", inputs: [{}] } },
        provided: "export const trace = []; export function record(n) { trace.push(n); }",
    });
    const { trace } = await import(locate("../provided.mjs"));
    function seen(action) {
        trace.length = 0;
        try {
            action();
        } catch (error) {
            return [...trace, error.message];
        }
        return [...trace];
    }
    function job(n, broken = false) {
        return {
            return() {
                trace.push(n);
                if (broken) {
                    throw new Error("closing " + n);
                }
            },
        };
    }
    return { api, text, trace, seen, job };
}

const file = number => ({ number });

test("nested and outer returns share the pending home through conditional cleanup", async () => {
    const { api, seen } = await host(`
        function take(early: boolean, close: boolean): File | null {
            const guard = new File(1);
            const item = new File(2);
            if (close) discard(move(guard));
            if (early) return null;
            return move(item);
        }
        export function choose(early: boolean, close: boolean): void {
            const item = take(early, close);
            if (item !== null) record(item.number + 10);
        }
    `);
    assert.deepEqual(
        seen(() => api.choose(true, false)),
        [2, 1],
    );
    assert.deepEqual(
        seen(() => api.choose(true, true)),
        [1, 2],
    );
    assert.deepEqual(
        seen(() => api.choose(false, false)),
        [1, 12, 2],
    );
    assert.deepEqual(
        seen(() => api.choose(false, true)),
        [1, 12, 2],
    );
});

test("a class releases with its hook first and then its fields, also if one of them fails", async () => {
    const { api, seen, job } = await host(`
        class Both {
            number: int32; file: File; first: Job; second: Job;
            constructor(a: owned<Job>, b: owned<Job>) {
                this.number = 1; this.file = new File(2); this.first = move(a); this.second = move(b);
            }
            @drop close(this: mut<Both>): void { record(this.number); }
        }
        export function consume(it: owned<Both>): void {}`);
    const value = broken => ({ number: 1, file: file(2), first: job(3, broken), second: job(4, broken) });
    assert.deepEqual(
        seen(() => api.consume(value(false))),
        [1, 4, 3, 2],
    );
    assert.deepEqual(
        seen(() => api.consume(value(true))),
        [1, 4, 3, 2, "closing 3"],
    );
});

test("a class that has only a hook is released by the hook", async () => {
    const { api, text, seen } = await host("");
    assert.deepEqual(
        seen(() => api.discard(file(5))),
        [5],
    );
    // This hook only reads a field, so its receiver needs no writable location.
    assert.equal(text.match(/^ +close\(value\);/gm)?.length, 1);
});

test("an array releases the last element first, also if some fail", async () => {
    const { api, seen, job } = await host(`
        export function files(a: owned<File[3]>): void {}
        export function nested(a: owned<File[3][2]>): void {}
        export function tasks(a: owned<Job[3]>): void {}`);
    assert.deepEqual(
        seen(() => api.files([1, 2, 3].map(file))),
        [3, 2, 1],
    );
    assert.deepEqual(
        seen(() => api.nested([[1, 2, 3].map(file), [4, 5, 6].map(file)])),
        [6, 5, 4, 3, 2, 1],
    );
    assert.deepEqual(
        seen(() => api.tasks([job(1, true), job(2), job(3, true)])),
        [3, 2, 1, "closing 1"],
    );
});

test("a union releases the active arm, with and without a tag", async () => {
    const { api, seen, job } = await host(
        union +
            `
        export function maybe(f: owned<File | null>): void {}
        export function last(f: owned<Job | null>): void {}
        export function one(f: owned<File>): void { many(move(f)); }
        export function two(f: owned<Other>): void { many(move(f)); }
        export function three(n: int32): void { many(n); }`,
    );
    assert.deepEqual(
        seen(() => {
            api.maybe(file(7));
            api.maybe(null);
        }),
        [7],
    );
    assert.deepEqual(
        seen(() => {
            api.one(file(7));
            api.two({ number: 8, more: 0 });
            api.three(3);
        }),
        [7, 8],
    );
    assert.deepEqual(
        seen(() => {
            api.last(null);
            api.last(job(4, true));
        }),
        [4, "closing 4"],
    );
});

test("the last owner of a shared value releases what is inside", () => {
    const output = installed(
        `
        import { Arc } from "common:arc";
        import { Atomic } from "common:atomic";
        class File {
            readonly log: Arc<Atomic<int32>>;
            constructor(log: Arc<Atomic<int32>>) { this.log = log.clone(); }
            @drop close(this: mut<File>): void { this.log.value.fetchAdd(6); }
        }
        function discard(it: owned<Arc<File>>): void {}
        export function run(): int32 {
            const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
            const first = new Arc<File>(new File(log));
            const last = first.clone();
            discard(move(first));
            if (log.value.load() !== 0) throw new Error("early release");
            discard(move(last));
            return log.value.load();
        }`,
        ["run"],
    );
    exercise(output, "assert.equal(api.run(), 6);");
});

test("an interface value is released if its class has something to release", async () => {
    const { api, seen } = await host(`
        class Pixel implements View {
            red: int32;
            constructor() { this.red = 1; }
            id(): int32 { return this.red; }
        }
        function view(it: owned<View>): void {}
        export function fileView(it: owned<File>): void { view(move(it)); }
        export function pixelView(it: owned<Pixel>): void { view(move(it)); }`);
    assert.deepEqual(
        seen(() => {
            api.fileView(file(3));
            api.pixelView({ red: 1 });
        }),
        [3],
    );
});

test("a hook cannot replace the whole object but leaves a new field to be released", async () => {
    for (const several of [false, true]) {
        const source = `
            class Pair {
                file: File;
                constructor(n: int32) { this.file = new File(n); }
                @drop close(this: mut<Pair>): void { reset(this); }
            }
            function reset(it: mut<Pair>): void { it.file = new File(2); }
            export function consume(it: owned<Pair>): void {}
            ${several ? "export function other(rows: mut<Pair[2]>, at: uint32): void { reset(rows[at]); }" : ""}`;
        await assert.rejects(host(source.replace("it.file = new File(2)", "it = new Pair(2)")), /DROP03/);
        const { api, seen } = await host(source);
        assert.deepEqual(
            seen(() => api.consume({ file: file(1) })),
            [1, 2],
        );
    }
});

test("a guard writes its value back and lets the next one in", () => {
    const output = installed(
        `
        import { Mutex } from "common:mutex";
        function touch(it: Mutex<int32>): int32 {
            let g = it.lock();
            g.value += 1;
            return g.value;
        }
        export function run(): int32 {
            const value = new Mutex<int32>(4);
            const first = touch(value);
            return first * 10 + touch(value);
        }`,
        ["run"],
    );
    exercise(output, "assert.equal(api.run(), 56);");
});

test("an owner that is taken out of one union and put into another one keeps its release", async () => {
    const { api, seen } = await host(
        union +
            `
        type Few = File | Other;
        type Maybe = File | null;
        function asFew(it: owned<File>): Few { return move(it); }
        function asMaybe(it: owned<File>): Maybe { return move(it); }
        function fewMany(it: owned<Few>): Many { if (is<File>(it)) return move(it); return 0; }
        function maybeMany(it: owned<Maybe>): Many { if (it !== null) return move(it); return 0; }
        function fewMaybe(it: owned<Few>): Maybe { if (is<File>(it)) return move(it); return null; }
        function maybeFew(it: owned<Maybe>): Few { if (it !== null) return move(it); return new Other(0); }
        export function a(f: owned<File>): void { many(fewMany(asFew(move(f)))); }
        export function b(f: owned<File>): void { many(maybeMany(asMaybe(move(f)))); }
        export function c(f: owned<File>): void { many(maybeMany(fewMaybe(asFew(move(f))))); }
        export function d(f: owned<File>): void { many(fewMany(maybeFew(asMaybe(move(f))))); }`,
    );
    for (const [index, fn] of [api.a, api.b, api.c, api.d].entries()) {
        assert.deepEqual(
            seen(() => fn(file(index + 1))),
            [index + 1],
        );
    }
});

test("two ways that acquire in a different order release in their own order", async () => {
    const { api, seen } = await host(`
        class Incomplete {
            first: File; second: File; done: boolean;
            constructor(which: int32, a: owned<File>, b: owned<File>) {
                if (which === 1) { this.first = move(a); this.second = move(b); }
                else { this.second = move(b); this.first = move(a); }
                if (which >= 0) throw new Error("stop");
                this.done = true;
            }
        }
        export function run(which: int32, a: owned<File>, b: owned<File>): void {
            const it = new Incomplete(which, move(a), move(b));
        }`);
    assert.deepEqual(
        seen(() => api.run(1, file(1), file(2))),
        [2, 1, "stop"],
    );
    assert.deepEqual(
        seen(() => api.run(0, file(1), file(2))),
        [1, 2, "stop"],
    );
    assert.deepEqual(
        seen(() => api.run(-1, file(1), file(2))),
        [2, 1],
    );
});

test("the root scope releases like any other scope", async () => {
    const { api, text, seen, job } = await host(`
        export function keep(a: owned<File>, b: owned<Job>, stop: int32): File {
            if (stop === 1) throw new Error("stopped");
            if (stop === 2147483647) throw new Error("overflow");
            return move(a);
        }`);
    assert.deepEqual(
        seen(() => api.discard(file(1))),
        [1],
    );
    assert.doesNotMatch(text, /function discard\([^}]*return;/);
    let result;
    assert.deepEqual(
        seen(() => {
            result = api.keep(file(1), job(2), 5);
        }),
        [2],
    );
    assert.deepEqual(
        seen(() => api.discard(result)),
        [1],
    );
    assert.deepEqual(
        seen(() => api.keep(file(1), job(2), 1)),
        [2, 1, "stopped"],
    );
    const failed = seen(() => api.keep(file(1), job(2), 0x7fffffff));
    assert.deepEqual(failed, [2, 1, "overflow"]);
});

test("a flag is clear again in each round of a loop", async () => {
    const { api, seen } = await host(`
        export function run(start: int32): void {
            for (let n = start; n < 4; n += 1) {
                let r: File;
                if (n === 1) r = new File(n);
            }
        }`);
    assert.deepEqual(
        seen(() => api.run(0)),
        [1],
    );
    assert.deepEqual(
        seen(() => api.run(2)),
        [],
    );
});

test("an owned input that is moved away on one path has a flag that starts as set", async () => {
    const { api, seen } = await host(`
        export function run(which: int32, it: owned<File>): File | null {
            if (which === 1) return move(it);
            return null;
        }`);
    let result;
    assert.deepEqual(
        seen(() => {
            result = api.run(0, file(1));
        }),
        [1],
    );
    assert.equal(result, null);
    assert.deepEqual(
        seen(() => {
            result = api.run(1, file(1));
        }),
        [],
    );
    assert.deepEqual(
        seen(() => api.discard(result)),
        [1],
    );
});

test("a change of a flag can depend on another flag", async () => {
    const { api, seen } = await host(`
        class Incomplete {
            first: File | null; second: File; done: boolean;
            constructor(which: int32, replace: boolean) {
                if (which === 1) this.first = replace ? new File(1) : null;
                this.second = new File(2);
                this.first = new File(3);
                if (which >= 0) throw new Error("stop");
                this.done = true;
            }
        }
        export function run(which: int32, replace: boolean): void { const it = new Incomplete(which, replace); }`);
    const go = (which, replace) => seen(() => api.run(which, replace));
    assert.deepEqual(
        [go(1, true), go(0, true)],
        [
            [1, 2, 3, "stop"],
            [3, 2, "stop"],
        ],
    );
    assert.deepEqual(
        [go(1, false), go(0, false)],
        [
            [2, 3, "stop"],
            [3, 2, "stop"],
        ],
    );
});

test("a task delivers an owned result and both counted and ordinary sequences preserve iteration", async () => {
    const { api, text, seen } = await host(`
        export async function give(it: owned<File>): Task<File> { return move(it); }
        export async function wait(child: owned<Task<int32>>): Task<int32> { await move(child); return 2; }
        export function* pair(): Sequence<int32> { yield 1; yield 2; }
        export function* count(limit: owned<int32>): Sequence<int32> {
            for (let i = 0; i < limit; i += 1) yield i;
        }`);
    assert.deepEqual([...api.count(3)], [0, 1, 2]);
    const steps = api.count(3);
    assert.deepEqual(steps.next(), { value: 0, done: false });
    assert.deepEqual(steps.return(7), { value: 7, done: true });
    assert.equal(steps.next().done, true);
    assert.deepEqual([...api.pair()], [1, 2]);
    assert.match(text, /function\* pair\(/);
    const it = await api.give(file(9));
    assert.equal(it.number, 9);
    assert.deepEqual(
        seen(() => api.discard(it)),
        [9],
    );
    const child = Promise.withResolvers();
    const running = api.wait(child.promise);
    child.resolve(1);
    assert.equal(await running, 2);
});

test("a value that waits to be returned is released if the finalizer leaves by itself", async () => {
    for (const throws of [false, true]) {
        const { api, seen } = await host(`
            export function run(which: int32, a: owned<File>, b: owned<File>): File {
                try { return move(a); }
                finally { if (which === 1) ${throws ? 'throw new Error("left");' : "return move(b);"} }
            }`);
        let result;
        const go = value =>
            seen(() => {
                result = api.run(value, file(1), file(2));
            });
        assert.deepEqual(go(0), [2]);
        assert.deepEqual(
            seen(() => api.discard(result)),
            [1],
        );
        assert.deepEqual(go(1), throws ? [1, 2, "left"] : [1]);
        if (!throws) {
            assert.deepEqual(
                seen(() => api.discard(result)),
                [2],
            );
        }
    }
});

const failures = {
    "one scope": 'export function run(b: owned<Job>, a: owned<Job>): void { throw new Error("body"); }',
    "two scopes": `export function run(b: owned<Job>, a: owned<Job>): void {
        { const child = move(a); throw new Error("body"); }
    }`,
    "one object": `class Both {
        first: Job; second: Job;
        constructor(b: owned<Job>, a: owned<Job>) { this.first = move(b); this.second = move(a); }
    }
    export function run(it: owned<Both>): void { throw new Error("body"); }`,
    closing: `export function* run(b: owned<Job>, a: owned<Job>): Sequence<int32> {
        try { yield 3; } finally { throw new Error("body"); }
    }`,
};
for (const [way, source] of Object.entries(failures)) {
    test("the last of several errors arrives: " + way, async () => {
        const { api, seen, job } = await host(source);
        for (const [a, b, last] of [
            [false, false, "body"],
            [true, false, "closing 1"],
            [true, true, "closing 2"],
        ]) {
            const first = job(2, b),
                second = job(1, a);
            let result;
            if (way === "closing") {
                const rows = api.run(first, second);
                assert.equal(rows.next().value, 3);
                result = seen(() => rows.return());
            } else if (way === "one object") {
                result = seen(() => api.run({ first, second }));
            } else {
                result = seen(() => api.run(first, second));
            }
            assert.deepEqual(result, [1, 2, last]);
        }
    });
}

for (const way of ["break", "continue"]) {
    test(`a finalizer that leaves with ${way} ends the closing at the loop, and not before`, async () => {
        const { api, seen, job, text } = await host(`
        function* empty(): Job { if (false) yield 0; }
        export function* run(a: owned<Job>, b: owned<Job>, most: owned<int32>): Job {
            let first = move(a); let second = move(b);
            try {
                do {
                    try { const child = replace(first, empty()); yield 1; }
                    finally { const other = replace(second, empty()); ${way}; }
                } while (false);
                if (most === 2147483647) throw new Error("overflow");
            } catch (error) { record(9); }
        }`);
        const close = (a, b) => {
            const rows = api.run(job(2, a), job(3, b), 0x7fffffff);
            assert.equal(rows.next().value, 1);
            return seen(() => rows.return());
        };
        assert.deepEqual(close(false, false), [2, 3, 9]);
        assert.deepEqual(close(true, false), [2, 3, 9]);
        assert.deepEqual(close(false, true), [2, 3, "closing 3"]);
        assert.match(text, /if \(closing\)/);
    });
}

test("leaving a loop inside a finalizer does not end the closing", async () => {
    const { api, seen, job } = await host(`
        export function* run(a: owned<Job>): Job {
            try {
                try { yield 1; }
                finally {
                    for (;;) { try {} finally { break; } }
                    const other = move(a);
                }
            } catch (error) { record(9); }
        }`);
    const close = broken => {
        const rows = api.run(job(2, broken));
        assert.equal(rows.next().value, 1);
        return seen(() => rows.return());
    };
    assert.deepEqual(close(false), [2]);
    assert.deepEqual(close(true), [2, "closing 2"]);
});

test("a result that a finalizer abandons is released once", async () => {
    const { api, seen } = await host(`
        export function run(a: owned<File>, b: owned<File>): File {
            for (;;) { try { return move(a); } finally { break; } }
            return move(b);
        }`);
    let result;
    assert.deepEqual(
        seen(() => {
            result = api.run(file(1), file(2));
        }),
        [1],
    );
    assert.equal(result.number, 2);
    assert.deepEqual(
        seen(() => api.discard(result)),
        [2],
    );
});

test("a result is released once, after the root scope, if a release fails while it is on its way", async () => {
    for (const inside of [false, true]) {
        for (const finalizer of [false, true]) {
            const leave = finalizer ? "try { return move(a); } finally { record(9); }" : "return move(a);";
            const { api, text, seen, job } = await host(`
            export function run(a: owned<File>, b: owned<File>, pending: owned<Job>): File {
                ${inside ? "{ const child = move(pending); " + leave + " }" : leave}
            }`);
            const before = finalizer ? [9] : [],
                label = `${inside} ${finalizer}\n${text}`;
            let result;
            const go = fails =>
                seen(() => {
                    result = api.run(file(1), file(2), job(3, fails));
                });
            assert.deepEqual(go(false), [...before, 3, 2], label);
            assert.deepEqual(
                seen(() => api.discard(result)),
                [1],
            );
            assert.deepEqual(go(true), [...before, 3, 2, 1, "closing 3"], label);
        }
    }
});

test("small fixed arrays release their elements once in reverse order at every exit", () => {
    const output = installed(
        `
        import { Arc } from "common:arc";
        import { Atomic } from "common:atomic";
        class Item {
            log: Arc<Atomic<int32>>;
            id: int32;
            constructor(log: Arc<Atomic<int32>>, id: int32) {
                this.log = log.clone();
                this.id = id;
            }
            @drop end(this: mut<Item>): void {
                this.log.value.store(this.log.value.load() * 10 + this.id);
            }
        }
        function visit(log: Arc<Atomic<int32>>, mode: int32): void {
            outer: for (let i = 0; i < 2; i += 1) {
                const items = [new Item(log, 1), new Item(log, 2)];
                if (mode === 1) return;
                if (mode === 2) throw new Error("stop");
                if (mode === 3) break outer;
                if (mode === 4) continue outer;
                log.value.store(log.value.load() * 10 + items[0].id);
            }
        }
        export function run(mode: int32): int32 {
            const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
            try { visit(log, mode); }
            catch (error) { if (error.message !== "stop") throw move(error); }
            return log.value.load();
        }
        export function read(index: uint32): int32 {
            const pair = [new Arc<int32>(2), new Arc<int32>(5)];
            return pair[index].value;
        }
    `,
        ["run", "read"],
    );
    const code = text(output, output.manifest.exports[0].module);
    assert.match(code, /finally \{\s+release\w*\(pair\);/);
    assert.match(code, /release\w*\(value\.pop\(\)\);/);
    exercise(
        output,
        `
        assert.equal(api.read(0), 2);
        assert.equal(api.read(1), 5);
        assert.throws(() => api.read(2), error => error.category === "Bounds");
        assert.deepEqual([0, 1, 2, 3, 4].map(api.run), [121121, 21, 21, 21, 2121]);
    `,
    );
});

test("failed replacement in a finalizer loses only the pending return and installs once", async () => {
    const { api, seen, job } = await host(`
        export function pick(which: boolean, a: owned<Job>, b: owned<Job>, old: owned<Job>, fresh: owned<Job>): Job {
            let x = move(old);
            try { if (which) return move(a); return move(b); }
            finally { x = move(fresh); }
        }`);
    for (const which of [true, false]) {
        const pending = which ? 1 : 2,
            other = which ? 2 : 1;
        const call = (fails, later) => api.pick(which, job(1), job(2), job(3, fails), job(4, later));
        assert.deepEqual(
            seen(() => call(true, false)),
            [3, pending, 4, other, "closing 3"],
        );
        assert.deepEqual(
            seen(() => call(true, true)),
            [3, pending, 4, other, "closing 4"],
        );
        let kept;
        assert.deepEqual(
            seen(() => {
                kept = call(false, false);
            }),
            [3, 4, other],
        );
        assert.deepEqual(
            seen(() => kept.return()),
            [pending],
        );
    }
});

test("replacement in a finalizer follows a suspended close or normal completion", async () => {
    const { api, seen, job } = await host(`
        export function* rows(old: owned<Job>, fresh: owned<Job>): Job {
            let x = move(old);
            try {
                try { yield 1; }
                finally { x = move(fresh); }
            } catch (error) { record(9); }
        }`);
    for (const close of [true, false]) {
        const finish = broken => {
            const rows = api.rows(job(3, broken), job(4));
            assert.equal(rows.next().value, 1);
            return seen(() => (close ? rows.return() : rows.next()));
        };
        assert.deepEqual(finish(false), [3, 4]);
        assert.deepEqual(finish(true), close ? [3, 4, "closing 3"] : [3, 9, 4]);
    }
});

test("a local catch in a finalizer handles its own error then resumes the closing error", async () => {
    const { api, seen } = await host(`
        export function* run(): Job {
            try {
                try { yield 1; }
                finally {
                    try { throw new Error("escaping"); }
                    finally {
                        try { throw new Error("local"); }
                        catch (inner) { record(7); }
                    }
                }
            } catch (outer) { record(8); }
        }`);
    for (const mode of ["return", "next"]) {
        const rows = api.run();
        assert.equal(rows.next().value, 1);
        const actual = seen(() => rows[mode]());
        assert.deepEqual(actual, mode === "return" ? [7, "escaping"] : [7, 8]);
    }
});

test("a failed end at yield passes the enclosing catch only on close", async () => {
    const { api, seen, job } = await host(`
        export function* run(input: owned<Job>): Job {
            try { const child = move(input); yield 1; }
            catch (outer) { record(9); }
        }`);
    for (const mode of ["return", "next"]) {
        const rows = api.run(job(3, true));
        assert.equal(rows.next().value, 1);
        assert.deepEqual(
            seen(() => rows[mode]()),
            mode === "return" ? [3, "closing 3"] : [3, 9],
        );
    }
});

test("a test argument ends before either branch observes the result", async () => {
    const { api, seen } = await host(`
        function test(file: File, yes: boolean): boolean { return yes; }
        export function run(yes: boolean): void {
            if (test(new File(1), yes)) record(2);
            else record(3);
        }
    `);
    assert.deepEqual(
        seen(() => api.run(true)),
        [1, 2],
    );
    assert.deepEqual(
        seen(() => api.run(false)),
        [1, 3],
    );
});

test("a failed numeric check ends earlier arguments before the handler", async () => {
    const { api, seen } = await host(`
        function take(file: owned<File>, n: int32): void { record(n); }
        export function run(d: int32): void {
            try { take(new File(1), 6 / d); }
            catch { record(3); }
        }
    `);
    assert.deepEqual(
        seen(() => api.run(0)),
        [1, 3],
    );
    assert.deepEqual(
        seen(() => api.run(3)),
        [2, 1],
    );
});

test("a stopping index evaluates its effects and skips the incoming value", async () => {
    const { api, seen } = await host(`
        function stop(): never { record(2); throw new Error("index"); }
        function next(): int32 { record(3); return 1; }
        export function run(): void {
            let items: int32[] = [1];
            try { items[stop()] += next(); }
            catch { record(items[0]); }
        }
    `);
    assert.deepEqual(
        seen(() => api.run()),
        [2, 1],
    );
});

test("a saved narrowed argument has its receiving union tag before a later failure", async () => {
    const { api, seen } = await host(`
        class Plain { n: int32; constructor(n: int32) { this.n = n; } }
        class Other { n: int32; constructor(n: int32) { this.n = n; } }
        type Few = File | Plain;
        type Many = File | Plain | Other;
        function make(first: boolean): Few { return first ? new File(3) : new Plain(4); }
        function take(x: owned<Many>, after: int32): void { record(after); }
        export function run(first: boolean, divisor: int32): void {
            const few = make(first);
            try {
                if (is<File>(few)) take(move(few), 10 / divisor);
                else take(move(few), 10 / divisor);
            } catch { record(7); }
        }
    `);
    assert.deepEqual(
        seen(() => api.run(true, 0)),
        [3, 7],
    );
    assert.deepEqual(
        seen(() => api.run(false, 0)),
        [7],
    );
    assert.deepEqual(
        seen(() => api.run(true, 2)),
        [5, 3],
    );
});

test("a pending result becomes live before entering finally and ends once on displacement", async () => {
    const { api, seen } = await host(`
        function choose(mode: int32): File {
            try { return new File(1); }
            finally {
                record(3);
                if (mode === 1) return new File(2);
                if (mode === 2) throw new Error("failed");
            }
        }
        export function close(mode: int32): void {
            const selected = choose(mode);
            record(selected.number + 10);
        }
    `);
    assert.deepEqual(
        seen(() => api.close(0)),
        [3, 11, 1],
    );
    assert.deepEqual(
        seen(() => api.close(1)),
        [3, 1, 12, 2],
    );
    assert.deepEqual(
        seen(() => api.close(2)),
        [3, 1, "failed"],
    );
});

test("a discarded pop ends its result before the next statement", async () => {
    const { api, seen } = await host(`
        export function pop(): void {
            let files: File[] = [new File(1), new File(2)];
            files.pop();
            record(9);
        }
    `);
    assert.deepEqual(
        seen(() => api.pop()),
        [2, 9, 1],
    );
});

test("the outer finalizer displaces the return resumed by the inner finalizer", async () => {
    const { api, seen } = await host(`
        function choose(early: boolean) {
            try {
                try { if (early) return new File(1); }
                finally { record(5); }
                return new File(2);
            } finally { record(6); return; }
        }
        export function run(early: boolean): void { choose(early); }
    `);
    assert.deepEqual(
        seen(() => api.run(true)),
        [5, 6, 1],
    );
    assert.deepEqual(
        seen(() => api.run(false)),
        [5, 6, 2],
    );
});

test("a saved return and its pending payload share one home across await", async () => {
    const { api, trace } = await host(`
        async function later(): Task<void> { record(1); }
        export async function read(n: int32): Task<int32> {
            try {
                if (n === 0) throw new Error("zero");
                return n;
            } finally { await later(); }
        }
    `);
    assert.equal(await api.read(7), 7);
    await assert.rejects(async () => api.read(0), /zero/);
    assert.deepEqual(trace, [1, 1]);
});

test("a lazy arm releases its saved argument only on the taken path", async () => {
    const { api, seen } = await host(`
        function present(file: File): boolean { record(1); return file.number > 0; }
        export function chosen(flag: boolean): boolean {
            return flag && present(new File(2));
        }
    `);
    assert.deepEqual(
        seen(() => api.chosen(false)),
        [],
    );
    assert.deepEqual(
        seen(() => api.chosen(true)),
        [1, 2],
    );
});

test("a failed range end releases the partly initialized receiver and remaining input", async () => {
    const { api, seen, job } = await host(`
        class Pair {
            first: File;
            second: File;
            constructor(a: owned<File>, b: owned<File>, items: mut<Job[]>) {
                this.first = move(a);
                items.clear();
                this.second = move(b);
            }
        }
        export function clear(a: owned<Job>, b: owned<Job>): void {
            let items: Job[] = [move(a), move(b)];
            const pair = new Pair(new File(6), new File(7), items);
            record(8);
        }
    `);
    assert.deepEqual(
        seen(() => api.clear(job(1, true), job(2, true))),
        [2, 1, 6, 7, "closing 1"],
    );
    assert.deepEqual(
        seen(() => api.clear(job(1), job(2))),
        [2, 1, 8, 7, 6],
    );
});
