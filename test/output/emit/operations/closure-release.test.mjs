import assert from "node:assert/strict";
import { test } from "node:test";
import { run } from "../../../support/source.mjs";

async function owners(source) {
    const { api, text, locate } = await run(`
        declare function record(number: int32): void;
        class File {
            number: int32;
            constructor(number: int32) { this.number = number; }
            @drop close(this: mut<File>): void { record(this.number); }
        }
        type Action = () => void;
        export function discard(it: owned<Action>): void {}
        function see(it: File): void {}
        ${source}`, {
        rules: { record: { fails: false, reenters: false, requires: "nothing", thread: "any", inputs: [{}] } },
        provided: "export const log = []; export function record(value) { log.push(value); }",
    });
    const { log } = await import(locate("../provided.mjs"));
    return { api, text, log };
}

test("a closure releases what it owns, the last capture first", async () => {
    const { api, text, log } = await owners(`
        function keep(job: Sequence<int32>, n: int32): void {}
        export function make(job: owned<Sequence<int32>>, n: int32): Action {
            const first = new File(1);
            const last = new File(3);
            return move((): void => { see(first); keep(job, n); see(last); });
        }`);
    for (const broken of [false, true]) {
        const job = { return() { log.push(2); if (broken) throw new Error("closing 2"); } };
        const action = api.make(job, 0);
        assert.deepEqual(log, []);
        if (broken) assert.throws(() => api.discard(action), /closing 2/);
        else api.discard(action);
        assert.deepEqual(log.splice(0), [3, 2, 1]);
    }
    assert.match(text, /\.release = /);
});

test("a closure without anything to release has no release", async () => {
    const { api, log } = await owners(`
        export function lent(it: File): Action { return (): void => { see(it); }; }
        export function plain(n: int32): Action { return move((): void => { record(n); }); }
        export function owner(n: int32): Action {
            const it = new File(n);
            return move((): void => { see(it); });
        }`);
    const plain = api.plain(1);
    assert.equal("release" in plain, false);
    assert.equal("release" in api.lent({ number: 5 }), false);
    api.discard(plain);
    api.discard(api.owner(4));
    assert.deepEqual(log, [4]);
});

test("a released value releases the closures inside it", async () => {
    const { api, log } = await owners(`
        type Holder = { first: Action, number: int32, second: Action };
        export function make(n: int32): Action {
            const file = new File(n);
            return move((): void => { see(file); });
        }
        export function outer(inner: owned<Action>, n: int32): Action {
            const file = new File(n);
            return move((): void => { inner(); see(file); });
        }
        export function holder(it: owned<Holder>): void {}
        export function two(it: owned<Action[2]>): void {}
        export function maybe(it: owned<Action | null>): void {}`);
    api.discard(api.outer(api.make(1), 2));
    assert.deepEqual(log.splice(0), [2, 1]);
    api.holder({ first: api.make(1), number: 0, second: api.make(2) });
    assert.deepEqual(log.splice(0), [2, 1]);
    api.two([api.make(1), api.make(2)]);
    assert.deepEqual(log.splice(0), [2, 1]);
    api.maybe(null);
    api.maybe(api.make(1));
    assert.deepEqual(log, [1]);
});

test("a closure releases the object that it has at the end", async () => {
    const { api, log } = await owners(`
        type Takes = (n: int32) => void;
        function set(it: mut<File>, n: int32): void { it = new File(n); }
        export function replace(boxed: boolean): void {
            let it = new File(1);
            if (boxed) {
                let update: Takes = move((n: int32): void => { set(it, n); });
                update(5);
                update(6);
                record(0);
            } else {
                let update: Takes = move((n: int32): void => { it = new File(n); });
                update(5);
                update(6);
                record(0);
            }
        }`);
    for (const boxed of [true, false]) {
        api.replace(boxed);
        assert.deepEqual(log.splice(0), [1, 5, 0, 6]);
    }
});

test("a closure can have a scope and a closure of its own that is released", async () => {
    const { api, log } = await owners(`
        export function make(): (n: int32) => void {
            return (n: int32): void => {
                const file = new File(n);
                { const act = move((): void => { see(file); }); act(); }
            };
        }`);
    const work = api.make();
    work(1);
    work(2);
    assert.deepEqual(log, [1, 2]);
});
