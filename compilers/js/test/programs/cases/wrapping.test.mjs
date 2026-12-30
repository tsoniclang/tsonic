import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { caseAPI, emit } from "../../support/adapter.mjs";

const cases = new URL("../test/cases/", import.meta.resolve("@tsonic/host/build"));
const { compiler } = await import(new URL("current.mjs", cases));
const { projectOf } = await import(new URL("read.mjs", cases));
const { callAll } = await import(new URL("emitted.mjs", cases));

test("aliased modular instructions keep their width through generic selection", async () => {
    const operations = await readFile(new URL("../../../../../libs/common/src/wrapping.ts", import.meta.url), "utf8");
    const main = [
        'import { Wrapping, add as plus, multiply as times, negate as neg, subtract as sub, power } from "./operations";',
        "function twice<T extends int32 | uint8>(x:T):T { return plus(x,x); }",
        "export function run(n:int32):int32 { return times(twice(n),3); }",
        "export function other(n:uint8):uint8 { return sub(power(n,256),neg(twice(n))); }",
        "export function wide(n:int64):int64 { return plus(n,1); }",
        "export function box(n:uint8):uint8 { const x=new Wrapping<uint8>(n); const y=new Wrapping<uint8>(2); return (x+y).value; }",
    ].join("\n");
    const project = projectOf({
        modules: [
            { instance: "app", module: "operations.ts", text: operations },
            { instance: "app", module: "main.ts", text: main },
        ],
        roots: [["app", "main.ts"]],
        library: true,
        ambient: { app: ["lang:all"] },
    });
    const api = compiler(caseAPI, emit);
    const { outcome, program } = api.prepare(project);
    assert.deepEqual(outcome, { accepted: ["run", "other", "wide", "box"] });
    const calls = [
        { call: "run", with: [2147483647] },
        { call: "other", with: [255] },
        { call: "box", with: [255] },
    ];
    const output = await api.emit(project, [...calls, { call: "wide" }], program);
    assert.equal(output.failed, undefined);
    const code = (
        await Promise.all(
            [...new Set(output.exports.map(row => row.module))].map(file =>
                readFile(join(output.folder, file), "utf8"),
            ),
        )
    ).join("\n");
    assert.match(code, /Math\.imul/);
    assert.match(code, /BigInt\.asIntN/);
    assert.deepEqual(await callAll(output, calls), { calls: [{ gives: -6 }, { gives: 255 }, { gives: 1 }] });
});
