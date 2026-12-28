import { ok, strictEqual, notStrictEqual, ifError, match, doesNotMatch, throws, doesNotThrow, fail } from "node:assert";

export function main(): void {
    ok(true);
    strictEqual(int32(12), int32(12));
    strictEqual("é", "é");
    notStrictEqual("a", "b");
    ifError(null);
    match("abc", "b");
    doesNotMatch("abc", "d");
    throws(() => { fail("failed"); });
    doesNotThrow(() => { ok(true); });
}
