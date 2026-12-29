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
    import { drop } from "lang:classes";
    attr(native({ executor: "caller", thread: "any", requires: "nothing", reenters: false, fails: false }));
    declare function check(n: int32): void;
    class Mark {
        @drop end(this: mut<Mark>): void { check(3); }
    }
    function read(): void { check(1); }
    export function main(): void {
        const value = new Mark();
        const f = read;
        f();
        check(2);
    }`;

const probe = `
    const owner = { enter(body) { body(this); }, release() {} };
    export function open() { return owner; }
    export function check(n, executor) { console.log(n, executor === owner); }`;

test("indirect calls, direct calls and drop hooks receive the same calling executor", async () => {
    const project = build(api, projectOf({ source, ambient: { app: ["lang:all"] } }));
    const program = withDriver(api, project, "executor");
    const request = prepared(api, program, api.createChoices());
    const options = api.createOptions(false);
    for (const site of providers(api, request)) {
        if (site.runtime === null) {
            api.linkFunction(options, site.id, "native", "./probe.mjs", site.method ? "object" : "named", site.name);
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
    assert.equal(run.stdout, "1 true\n2 true\n3 true\n");
});
