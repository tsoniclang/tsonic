import assert from "node:assert/strict";
import { test } from "node:test";
import { Engine } from "../src/native/pattern.js";

test("a dynamic pattern resets its cursor after a hit, a miss and a failed search", t => {
    const engine = new Engine("(a)?b", "");
    const exec = RegExp.prototype.exec;
    const failure = new Error("search failed");
    let cursor;
    // Observe the otherwise private cursor. Fail inside exec after search
    // has set a nonzero boundary, before the engine can update it.
    t.mock.method(RegExp.prototype, "exec", function (text) {
        if (this.hasIndices && this.source === "(a)?b") {
            cursor = this;
            if (text === "fail") {
                throw failure;
            }
        }
        return exec.call(this, text);
    });
    function restart() {
        assert.equal(cursor.lastIndex, 0);
        assert.equal(engine.test("ab"), true);
        assert.deepEqual(engine.search("ab", 0), [0n, 2n, 0n, 1n]);
        assert.equal(cursor.lastIndex, 0);
    }
    const spans = engine.search("abb", 2);
    assert.deepEqual(spans, [2n, 3n, -1n, -1n]);
    restart();
    assert.equal(engine.search("ab", 2), null);
    restart();
    assert.throws(
        () => engine.search("fail", 2),
        error => error === failure,
    );
    restart();
    assert.deepEqual(spans, [2n, 3n, -1n, -1n]);
});
