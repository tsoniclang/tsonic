import assert from "node:assert/strict";
import test from "node:test";
import { fault } from "../src/native/diagnostics.js";

test("local failures have no host detail and zero is a present native code", () => {
    assert.equal(fault(new Error("local")), null);
    assert.equal(fault({ code: null, kind: null }), null);
    assert.equal(fault({ code: 0 }).code(), 0);
    assert.equal(fault({ code: "" }).name(), "");
    assert.equal(fault({ cause: null, code: null }).kind(), 0);
});

test("host classification keeps the delivered snapshot and never runs a cause accessor", () => {
    const cause = { code: "EACCES" };
    const failure = { code: "ENOENT", cause };
    assert.equal(fault(failure).name(), "ENOENT");
    assert.equal(fault(failure).kind(), 1);
    assert.equal(fault({ cause, code: null }).name(), null);
    assert.equal(fault({ cause }).name(), "EACCES");
    const opaque = {
        get code() {
            throw new Error("read");
        },
    };
    assert.equal(fault({ cause: opaque }).kind(), 0);
    const proxy = new Proxy(
        {},
        {
            getOwnPropertyDescriptor() {
                throw new Error("trap");
            },
        },
    );
    assert.equal(fault({ cause: proxy }).kind(), 0);
});
