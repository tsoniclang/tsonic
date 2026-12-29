import assert from "node:assert/strict";
import { test } from "node:test";

export function failureTests(client, compile, range) {
    function checked(source, frame = false) {
        const api = client();
        const assembly = compile({ "entry.ts": source }, ["entry.ts"], {}, {}, { frame });
        const program = assembly.program;
        const entries = [...api.programEntries(program)].map(row => row.name);
        const names = range(api.instanceCount(program)).map(i => api.instanceText(program, i));
        return (name, first, second) => {
            const pick = id => {
                assert.ok(entries.includes(id), id);
                return entries.indexOf(id);
            };
            const selection =
                second === undefined
                    ? api.reachOf(assembly, pick(first))
                    : api.reachBoth(assembly, pick(first), pick(second));
            const number = names.indexOf(name);
            assert.ok(number >= 0 && api.reaches(selection, number), name);
            const read = query => api.selectedFailure(program, selection, number, query);
            return [read("original"), read("call"), read("entry")];
        };
    }

    const functions = `
type F = (n: int32) => int32;
function read(n: int32): int32 { return n; }
function fail(n: int32): int32 { throw new Error("error"); }
function invoke(f: F, n: int32): int32 { return f(n); }
export function plain(): int32 { return invoke(read, 1); }
export function other(): int32 { return invoke(fail, 2); }
export function supplied(f: F): int32 { return invoke(f, 3); }
export function exported(): F { return read; }
export function arrow(): int32 { return invoke((n: int32): int32 => n, 4); }
export function broken(): int32 { return invoke((n: int32): int32 => { throw new Error("bad"); }, 5); }`;
    const closed = [true, false, false];
    const open = [true, true, true];

    privateFailures(checked, functions, closed, open);
    escapingFailures(checked, functions, closed, open);
}

function privateFailures(checked, functions, closed, open) {
    test("only private selected deliveries determine the invocation and its callers", () => {
        const inspect = checked(functions);
        assert.deepEqual(inspect("invoke", "plain"), closed);
        assert.deepEqual(inspect("plain", "plain"), closed);
        assert.deepEqual(inspect("invoke", "arrow"), closed);
        for (const root of ["other", "supplied", "exported", "broken"]) {
            assert.deepEqual(inspect("invoke", "plain", root), open, root);
        }
        assert.deepEqual(inspect("invoke", "plain"), closed);
    });

    test("a private owned function can lose both invocation and end failure", () => {
        const inspect = checked(`
type F = () => int32;
function one(): int32 { return 1; }
function fail(): int32 { throw new Error("bad"); }
function apply(f: owned<F>): int32 { return f(); }
function ignore(f: owned<F>): void {}
function quiet(f: owned<F>): int32 { try { return f(); } catch { return 0; } }
export function plain(): int32 { return apply(one); }
export function arrow(): int32 { return apply((): int32 => 2); }
export function broken(): int32 { return apply(fail); }
export function supplied(f: owned<F>): int32 { return apply(move(f)); }
export function unused(): void { ignore(fail); }
export function caught(): int32 { return quiet(fail); }`);
        assert.deepEqual(inspect("apply", "plain"), closed);
        assert.deepEqual(inspect("plain", "plain"), closed);
        assert.deepEqual(inspect("apply", "arrow"), closed);
        assert.deepEqual(inspect("apply", "plain", "broken"), open);
        assert.deepEqual(inspect("apply", "plain", "supplied"), open);
        assert.deepEqual(inspect("ignore", "unused"), closed);
        assert.deepEqual(inspect("quiet", "caught"), [true, true, false]);
        assert.deepEqual(inspect("apply", "plain"), closed);
    });

    test("a handler reached only by ending a replaced function keeps that premise", () => {
        const inspect = checked(`
type F = () => int32;
function one(): int32 { return 1; }
function replace(f: owned<F>): void {
    let current: F = move(f);
    try { current = one; }
    catch { throw new Error("end"); }
}
export function plain(): void { replace(one); }
export function outside(f: owned<F>): void { replace(move(f)); }`);
        assert.deepEqual(inspect("replace", "plain"), closed);
        assert.deepEqual(inspect("replace", "plain", "outside"), [true, false, true]);
    });

    test("shortening keeps the release premise of the removed elements", () => {
        const inspect = checked(`
type F = () => int32;
function one(): int32 { return 1; }
function clear(fs: owned<F[]>): void {
    try { fs.clear(); }
    catch { throw new Error("end"); }
}
export function plain(): void { clear([one]); }
export function outside(fs: owned<F[]>): void { clear(move(fs)); }`);
        assert.deepEqual(inspect("clear", "plain"), closed);
        assert.deepEqual(inspect("clear", "plain", "outside"), [true, false, true]);
    });
}

function escapingFailures(checked, functions, closed, open) {
    test("a second release and a captured failing end each keep an independent failure", () => {
        const inspect = checked(`
class Lease {
    n: int32;
    task: Task<void>;
    constructor(task: owned<Task<void>>) { this.n = 1; this.task = move(task); }
}
type F = () => int32;
function one(): int32 { return 1; }
function apply(f: owned<F>): int32 { return f(); }
function pair(f: owned<F>, other: owned<Lease>): int32 { return f(); }
export function both(task: owned<Task<void>>): int32 { return pair(one, new Lease(move(task))); }
function read(lease: Lease): int32 { return lease.n; }
export function captured(task: owned<Task<void>>): int32 {
    const lease = new Lease(move(task));
    return apply(move((): int32 => read(lease)));
}
export function field(task: owned<Task<void>>): int32 {
    const lease = new Lease(move(task));
    return apply(move((): int32 => lease.n));
}`);
        assert.deepEqual(inspect("pair", "both"), [true, false, true]);
        assert.deepEqual(inspect("apply", "captured"), [true, false, true]);
        assert.deepEqual(inspect("apply", "field"), [true, false, false]);
        assert.deepEqual(inspect("apply", "field", "captured"), [true, false, true]);
        assert.deepEqual(inspect("apply", "captured", "field"), [true, false, true]);
    });

    test("a caught invocation, a failing handler, a finalizer and an independent end keep distinct causes", () => {
        const inspect = checked(
            functions +
                `
function take(f: F): int32 { try { return f(1); } catch { return 1; } }
function again(f: F): int32 { try { return f(1); } catch { throw new Error("caught"); } }
function always(f: F): int32 { try { return f(1); } finally { throw new Error("finally"); } }
function end(f: F, waits: mut<Task<void>[]>): int32 {
    try { waits.clear(); return f(1); }
    catch { throw new Error("cleanup"); }
}
function replaced(f: F): int32 { try { return f(1); } finally { return 0; } }
function saved(f: F): int32 { try { return f(1); } finally { read(1); } }
export function caught(): int32 { return take(fail); }
export function handler(): int32 { return again(read); }
export function finish(): int32 { return always(read); }
export function cleanup(waits: mut<Task<void>[]>): int32 { return end(read, waits); }
export function replace(): int32 { return replaced(fail); }
export function resume(): int32 { return saved(read); }`,
            true,
        );
        assert.deepEqual(inspect("take", "caught"), [false, true, false]);
        assert.deepEqual(inspect("again", "handler"), closed);
        assert.deepEqual(inspect("again", "handler", "other"), open);
        assert.deepEqual(inspect("always", "finish"), [true, false, true]);
        assert.deepEqual(inspect("end", "cleanup"), [true, false, true]);
        assert.deepEqual(inspect("replaced", "replace"), [false, true, false]);
        assert.deepEqual(inspect("saved", "resume"), closed);
        assert.deepEqual(inspect("saved", "resume", "other"), open);
    });

    test("an interface requirement follows its own selected implementations", () => {
        const inspect = checked(`
interface View { get(): int32; other(): int32; }
class Item implements View {
    constructor() {}
    get(): int32 { return 3; }
    other(): int32 { throw new Error("unrelated"); }
}
class Fault implements View {
    constructor() {}
    get(): int32 { throw new Error("related"); }
    other(): int32 { return 4; }
}
function use(row: View): int32 { return row.get(); }
export function good(): int32 { return use(new Item()); }
export function bad(): int32 { return use(new Fault()); }
export function foreign(row: View): int32 { return use(row); }`);
        assert.deepEqual(inspect("use", "good"), closed);
        assert.deepEqual(inspect("use", "good", "bad"), open);
        assert.deepEqual(inspect("use", "good", "foreign"), open);
    });

    test("a recursive dependency needs a real failure to start propagation", () => {
        const inspect = checked(
            functions +
                `
function step(f: F, recur: boolean): int32 {
    if (recur) return step(f, false);
    return f(1);
}
export function run(): int32 { return step(read, true); }`,
        );
        assert.deepEqual(inspect("step", "run"), closed);
        assert.deepEqual(inspect("step", "run", "other"), open);
    });
}
