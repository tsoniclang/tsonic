import { test } from "node:test";
import assert from "node:assert/strict";
import { compileClient } from "./build.mjs";

test("growth keeps proof authority and refuses damaged spread, store and duplicate links", async () => {
    const api = await compileClient("test/program/growth.tsonic.ts");
    assert.equal(api.growthLink(0), true);
    assert.throws(() => api.growthLink(1), /leading spread/);
    assert.throws(() => api.growthLink(2), /destination installation/);
    assert.equal(api.growthLink(3), true);
    assert.throws(() => api.growthLink(4), /Duplicate list prefix step/);
    assert.equal(api.growthLink(5), true, "an unreached installation cannot publish growth");
    assert.equal(api.textLink(0), true);
    assert.throws(() => api.textLink(1), /copy of a text prefix/);
    assert.throws(() => api.textLink(2), /copy of a text prefix/);
    assert.equal(api.textLink(3), true, "a missing proof publishes nothing");
    assert.throws(() => api.textLink(4), /text prefix join/);
});
