import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "@tsonic/host/build";
import { accepted, collect, prepared } from "../../../build/project.mjs";
import { target } from "../../../build/target.mjs";
import { store } from "../../support/build.mjs";

let client;
before(async () => {
    client = await compileClient("test/output/layout/copies.ts", {
        contracts: target.contracts,
        roots: ["src/index.ts"],
        hostRoots: ["src/index.ts"],
    });
});

const holder = "class Holder { items:int32[]; constructor(){this.items=[1];} }\n";
async function program(text) {
    const root = { instance: "app", module: "main.ts", bytes: Buffer.from(text), named: null };
    const checked = accepted(client, await collect(client, false, [root], {}));
    const choices = client.createChoices();
    client.selectEntry(choices, 0);
    return prepared(client, checked, choices);
}

test("an internal request for an impossible copy retains the function, type, place and cause", async () => {
    const source = holder + "export function twice(it:mut<Holder>):void {it.items[0]=1;}";
    const error = client.requestCopy(await program(source));
    assert.deepEqual(
        { ...error, cause: error.cause.message },
        {
            name: "twice",
            subject: "Holder",
            source: "main.ts",
            start: source.indexOf("export function"),
            cause: "The type has no copy",
        },
    );
});

test("a union copy stops with an internal error on the excluded arm and copies the mutable arm", async () => {
    const request = await program(
        holder +
            `
        import { Clone } from "lang:capabilities";
        class Point implements Clone { x:int32; constructor(){this.x=1;} }
        type Either = int32 | Holder | Point;
        export function change(it:Either, h:mut<Holder>, p:mut<Point>):void { h.items[0]=1; p.x=1; }`,
    );
    const text = client.requestCopy(request);
    assert.equal(typeof text, "string", JSON.stringify(text));
    const path = "project/main.mjs";
    const at = await store({ files: [{ path, text }], runtime: ["fault.mjs"] });
    const { copied } = await import(at(path));
    const bad = { tag: client.inputTag(request, 1), value: { items: [1] } };
    assert.throws(() => copied(bad), { message: "Internal error: this member of a union has no copy" });
    const good = { tag: client.inputTag(request, 2), value: { x: 1 } };
    const other = copied(good);
    assert.deepEqual(other, good);
    other.value.x = 2;
    assert.equal(good.value.x, 1);
});
