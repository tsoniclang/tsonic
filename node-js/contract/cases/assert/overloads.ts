import { assert, equal, match, throws, deepStrictEqual } from "node:assert";
import { equal as strict, deepEqual, notStrictEqual } from "node:assert/strict";
import { stdout } from "node:process";

export function main(): void {
    assert(true);
    equal("text", "text");
    equal(9, 9, "int32");
    const bytes: uint8[] = [0, 255];
    deepStrictEqual(bytes, bytes);
    strict(3, 3);
    strict("ok", "ok");
    deepEqual(bytes, bytes);
    notStrictEqual("left", "right");
    match("abc", "^a.c$");
    throws((): void => { throw new Error("expected"); });
    try { strict("a", "b", "different"); }
    catch (error) {
        if (error.message !== "ERR_ASSERTION: different") throw new Error(error.message);
        stdout().write("assertions ok\n");
    }
}
