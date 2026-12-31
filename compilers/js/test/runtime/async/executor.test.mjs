import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";
import * as api from "@tsonic/javascript";
import { emitted, prepared, providers, write } from "../../../build/project.mjs";

const host = import.meta.resolve("@tsonic/host/build");
const { build } = await import(new URL("../test/cases/current.mjs", host));
const { projectOf } = await import(new URL("../test/cases/read.mjs", host));
const { withDriver } = await import(new URL("../test/program/entry/executor.mjs", host));
const { caseFolder } = await import(new URL("../test/cases/emitted.mjs", host));

const source = `
    import { attr, native } from "lang:attributes";
    import { drop, reference } from "lang:classes";
    attr(native({ executor: "caller", thread: "any", requires: "nothing", reenters: false, fails: false }));
    declare function check(n: int32): void;
    class Mark {
        id: int32;
        constructor(id: int32) { this.id = id; }
        @drop end(this: mut<Mark>): void { check(this.id); }
    }
    function read(): void { check(1); }`;

const simple =
    source +
    `
    export function main(): void {
        const value = new Mark(3);
        const f = read;
        f();
        check(2);
    }`;

const probe = `
    const owner = { enter(body) { body(this); }, release() {} };
    export function open() { return owner; }
    export function schedule(plain, converted, endOnly) {
        if (arguments.length !== 3) throw new Error("Unexpected executor on a host call");
        queueMicrotask(() => {
            plain(1, "extra host argument");
            converted(new Uint8Array([2]));
            endOnly.release();
        });
    }
    export function invoke(body, executor) { body(new Uint8Array([5]), executor); }
    export function check(n, executor) { console.log(n, executor === owner); }`;

async function execute(source) {
    const project = build(api, projectOf({ source, ambient: { app: ["lang:all"] } }));
    const program = withDriver(api, project, "executor");
    const request = prepared(api, program, api.createChoices());
    const options = api.createOptions(false);
    for (const site of providers(api, request)) {
        if (site.runtime === null) {
            api.linkFunction(
                options,
                site.id,
                "native",
                api.libraryExport("./probe.mjs", site.method ? "object" : "named", site.name),
            );
        }
    }
    const result = emitted(api, request, options);
    const folder = join(await caseFolder(), "out");
    await write(folder, result, { runtime: "dist/runtime", extra: new Map([["probe.mjs", probe]]) });
    const run = spawnSync(process.execPath, ["--max-old-space-size=256", join(folder, result.launcher)], {
        encoding: "utf8",
        timeout: 5000,
    });
    assert.ifError(run.error);
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stderr, "");
    return run.stdout;
}

test("indirect calls, direct calls and drop hooks receive the same calling executor", async () => {
    assert.equal(await execute(simple), "1 true\n2 true\n3 true\n");
});

test("failure unwinds recursive fields, list elements and a capture on the calling executor", async () => {
    const program =
        source +
        `
        @reference class Node {
            last: Mark;
            next: Node | null;
            first: Mark;
            constructor(id: int32, next: owned<Node | null>) {
                this.last = new Mark(id + 2);
                this.next = move(next);
                this.first = new Mark(id);
            }
        }
        function capture(value: owned<Mark>): () => int32 {
            return move(() => { const own: borrow<Mark> = value; return own.id; });
        }
        function fail(): void {
            const later = capture(new Mark(7));
            const list: Mark[] = [new Mark(6), new Mark(5)];
            const node = new Node(1, new Node(2, null));
            throw new Error("fail");
        }
        export function main(): void {
            try { fail(); } catch (e) { if (e.message === "fail") { check(8); } }
        }`;
    const order = [1, 2, 4, 3, 5, 6, 7, 8];
    assert.equal(await execute(program), order.map(id => id + " true\n").join(""));
});

test("a native callback keeps its caller when the adapter converts its byte input", async () => {
    const program =
        source +
        `
        attr(native({ executor: "caller", thread: "any", requires: "nothing", reenters: true, fails: true }), {
            body: native({ keeps: false, calls: ["during"], accepts: "native" })
        });
        declare function invoke(body: owned<(items: owned<uint8[]>) => void>): void;
        function called(items: owned<uint8[]>): void { check(4); }
        export function main(): void { invoke(called); }`;
    assert.equal(await execute(program), "4 true\n");
});

test("retained host callbacks keep the executor for scalar calls, converted calls and release alone", async () => {
    const program =
        source +
        `
        attr(native({ thread: "any", requires: "nothing", reenters: false, fails: false }), {
            plain: native({ keeps: true, calls: ["later"], accepts: "native" }),
            converted: native({ keeps: true, calls: ["later"], accepts: "native" }),
            endOnly: native({ keeps: true, calls: ["later"], accepts: "native" })
        });
        declare function schedule(plain: owned<(n: int32) => void>, converted: owned<(items: owned<uint8[]>) => void>, endOnly: owned<() => int32>): void;
        function consume(items: owned<uint8[]>): void { check(int32(items[0])); }
        function capture(value: owned<Mark>): () => int32 {
            return move(() => { const own: borrow<Mark> = value; return own.id; });
        }
        export function main(): void {
            schedule((n: int32): void => { check(n); }, consume, capture(new Mark(3)));
        }`;
    assert.equal(await execute(program), "1 true\n2 true\n3 true\n");
});
