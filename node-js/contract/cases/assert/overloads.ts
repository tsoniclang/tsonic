import { match, throws, deepStrictEqual, ok, strictEqual, notStrictEqual } from "node:assert";
import { stdout } from "node:process";

export function main(): void {
    ok(true);
    strictEqual("text", "text");
    strictEqual(9, 9, "int32");
    const bytes: uint8[] = [0, 255];
    deepStrictEqual(bytes, bytes);
    strictEqual(3, 3);
    strictEqual("ok", "ok");
    deepStrictEqual(bytes, bytes);
    notStrictEqual("left", "right");
    match("abc", "^a.c$");
    throws((): void => { throw new Error("expected"); });
    try { strictEqual("a", "b", "different"); }
    catch (error) {
        if (error.message !== "ERR_ASSERTION: different") throw new Error(error.message);
        stdout().write("assertions ok\n");
    }
}
