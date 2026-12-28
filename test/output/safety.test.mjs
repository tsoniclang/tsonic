import assert from "node:assert/strict";
import test from "node:test";
import { inventory } from "./safety.mjs";

test("count every name in code, excluding string contents and comments", () => {
    const text = [
        '""" unsafe_alloc',
        'unsafe_value """',
        'var s = "escaped \\" unsafe_take" # unsafe_get',
        "x.unsafe_get(1).unsafe_value()",
        "var a: Pointer[Int, MutUnsafeAnyOrigin]",
        "var b: Pointer[Int, MutUntrackedOrigin]",
    ].join("\n");
    const rows = inventory("example.mojo", text);
    assert.deepEqual(rows.map(r => [r.line, r.column, r.word, r.row]), [
        [4, 3, "unsafe_get", 11], [4, 17, "unsafe_value", 12],
        [5, 21, "MutUnsafeAnyOrigin", 7], [6, 21, "MutUntrackedOrigin", 7],
    ]);
    assert.ok(rows.every(r => r.status === "blocked"));
});

test("a row, a matching path or an unknown spelling cannot grant permission", () => {
    const path = "numbers/remainder.mojo";
    const call = 'return external_call["fmod", Float64](left, right)';
    assert.equal(inventory(path, call, true)[0].status, "boundary");
    for (const row of [inventory(path, call), inventory("elsewhere.mojo", call, true),
        inventory(path, call.replace("Float64", "Float32"), true), inventory(path, "unsafe_other()", true),
        inventory("async/loop.mojo", "from std.ffi import external_call", true)]) {
        assert.equal(row[0].status, "blocked");
    }
    assert.equal(inventory(path, "bitcast[DType.uint64](v)")[0].status, "checked");
});
