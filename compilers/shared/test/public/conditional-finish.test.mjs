import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/host";

const owner =
    'import { finish } from "lang:classes";\n' +
    "class Tx { constructor() {} @finish close(this: owned<Tx>): void {} }\n";
const drop = "function discard<T>(item: owned<T>): void {}\n";

function inspect(body) {
    const text = owner + body;
    const project = api.createProject(false);
    api.limitSource(project, 1, 100000, 10000, 100);
    api.limitAnalysis(project, 128, 1000000, 100);
    api.limitEvaluation(project, 1000, 64, 10000);
    api.addModule(project, "app", "entry.ts", Buffer.from(text));
    api.addRoot(project, "app", "entry.ts");
    const result = api.checkSource(project);
    assert.equal(result.issue, null);
    assert.equal(result.limit, null);
    const excerpt = site => text.slice(site.start, site.end);
    return result.diagnostics.map(d => [d.code, excerpt(d.site), ...d.related.map(excerpt)]);
}

test("an open end admits ordinary owners and a transfer takes the obligation with it", () => {
    assert.deepEqual(inspect(drop + "export function run(): void { discard<int32>(2); }"), []);
    assert.deepEqual(
        inspect(`
        function take<T>(x: owned<T>): T { return move(x); }
        export function run(): void { const y = take<Tx>(new Tx()); move(y).close(); }
    `),
        [],
    );
});

test("a closed owner reports its first application and the end of the open body", () => {
    const call = "discard<Tx>(new Tx())";
    assert.deepEqual(inspect(drop + `export function run(): void { discard<int32>(2); ${call}; ${call}; }`), [
        ["FINISH02", call, "}"],
    ]);
});

test("replacement carries a conditional duty even when the new value is returned", () => {
    const call = "overwrite<Tx>(new Tx(), new Tx())";
    assert.deepEqual(
        inspect(`
        function overwrite<T>(a: owned<T>, b: owned<T>): origins<T, b> { a = move(b); return move(a); }
        export function run(): void { const result = ${call}; move(result).close(); }
    `),
        [["FINISH02", call, "a = move(b)"]],
    );
});

test("the closed duty follows an owned field", () => {
    const call = "forget<Tx>(new Box<Tx>(new Tx()))";
    assert.deepEqual(
        inspect(`
        class Box<T> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
        function forget<T>(x: owned<Box<T>>): void {}
        export function run(): void { ${call}; }
    `),
        [["FINISH02", call, "}"]],
    );
});

test("a known obligation is still checked in an unused template", () => {
    assert.deepEqual(
        inspect(`
        function unused<T>(item: owned<T>): void { const tx = new Tx(); }
        export function run(): void {}
    `),
        [["FINISH02", "}", "const tx = new Tx();"]],
    );
});

test("an async sequence has a finish obligation only on an open item request", () => {
    const sequence = 'import { AsyncSequence } from "lang:sequences";\n';
    assert.deepEqual(
        inspect(
            sequence +
                `
        export function leave(items: owned<AsyncSequence<Tx>>): void {}
        export function pass(items: owned<AsyncSequence<Tx>>): AsyncSequence<Tx> { return move(items); }
        async function pause(): Task<void> {}
        export async function wait(items: owned<AsyncSequence<Tx>>): Task<void> { await pause(); }
    `,
        ),
        [],
    );
    const loop = "for await (const item of move(items)) move(item).close();";
    assert.deepEqual(
        inspect(
            sequence +
                `
        export async function take(items: owned<AsyncSequence<Tx>>): Task<void> { ${loop} }
    `,
        ),
        [["FINISH02", loop, "Tx"]],
    );
});
