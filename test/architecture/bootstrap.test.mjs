import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { pin, unpack } from "../../bootstrap/archive.mjs";

test("a bootstrap failure never extracts files or changes the acquisition source", async t => {
    await mkdir(".temp", {recursive:true});
    const parent = await mkdtemp(".temp/bootstrap-refusal-");
    const output = join(parent, "output");
    const previous = process.env.TSONIC_BOOTSTRAP;
    delete process.env.TSONIC_BOOTSTRAP;
    t.after(() => {
        if (previous === undefined) delete process.env.TSONIC_BOOTSTRAP;
        else process.env.TSONIC_BOOTSTRAP = previous;
    });
    const requested = [];
    const responses = [
        new Response(null, {status: 503}),
        new Response(new Uint8Array(1)),
        new Response(new Uint8Array(pin.archiveBytes + 1)),
        new Response(new Uint8Array(pin.archiveBytes)),
    ];
    t.mock.method(globalThis, "fetch", async url => {
        requested.push(url);
        return responses.shift();
    });
    for (const reason of [/HTTP 503/, /Incomplete bootstrap/, /Oversized bootstrap/, /Unrecognized bootstrap/]) {
        await assert.rejects(unpack(output), reason);
        assert.equal(existsSync(output), false);
    }
    process.env.TSONIC_BOOTSTRAP = join(parent, "absent");
    await assert.rejects(unpack(output), {code: "ENOENT"});
    assert.deepEqual(requested, Array(4).fill(pin.url));
    assert.equal(existsSync(output), false);
});
