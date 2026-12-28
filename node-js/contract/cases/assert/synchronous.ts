import {
    deepStrictEqual,
    doesNotMatch,
    doesNotThrow,
    fail,
    ifError,
    match,
    notStrictEqual,
    ok,
    strictEqual,
    throws,
    throwsCode
} from "node:assert";
import { stdout } from "node:process";

function noop(): void {
}

function throwPlain(): void {
    throw new Error("plain failure");
}

function throwCoded(): void {
    throw new Error("E_SAMPLE: detail");
}

function expectThrow(callback: () => void, expected: string, label: string): void {
    let threw = false;
    try {
        callback();
    } catch (error) {
        threw = true;
        if (error.message !== expected) {
            throw new Error(label + " returned wrong error message");
        }
    }
    if (!threw) {
        throw new Error(label + " did not throw");
    }
}

function checkBasic(): void {
    ok(true, "assert true");
    expectThrow((): void => { ok(false, "assert detail"); }, "ERR_ASSERTION: assert detail", "ok(false, message)");
    ok(true);
    ok(true, "ok true");
    expectThrow((): void => { ok(false); }, "ERR_ASSERTION: The expression evaluated to a falsy value:\n\n  assert.ok(false)", "ok(false)");
    expectThrow((): void => { ok(false, "ok detail"); }, "ERR_ASSERTION: ok detail", "ok(false, message)");
    ifError(null);
    expectThrow((): void => { ifError("if detail"); }, "ERR_ASSERTION: if detail", "ifError(message)");
}

function checkEquality(): void {
    deepStrictEqual("same", "same");
    deepStrictEqual("same", "same", "deep same");
    expectThrow((): void => { deepStrictEqual("left", "right", "deep detail"); }, "ERR_ASSERTION: deep detail", "deepStrictEqual(string, message)");
    strictEqual(7, 7);
    strictEqual("same", "same", "equal text");
    notStrictEqual("left", "right");
    notStrictEqual("left", "right", "not deep");
    notStrictEqual("left", "right");
    notStrictEqual("left", "right", "not equal");
    notStrictEqual("left", "right", "not strict");
    expectThrow((): void => { notStrictEqual("same", "same", "not deep detail"); }, "ERR_ASSERTION: not deep detail", "notStrictEqual(message)");
    expectThrow((): void => { notStrictEqual("same", "same", "not equal detail"); }, "ERR_ASSERTION: not equal detail", "notStrictEqual(message)");
    expectThrow((): void => { notStrictEqual("same", "same", "not strict detail"); }, "ERR_ASSERTION: not strict detail", "notStrictEqual(message)");
}

function checkBytes(): void {
    const left: uint8[] = [0, 255];
    const right: uint8[] = [0, 255];
    deepStrictEqual(left, right, "deep bytes");
    strictEqual(left, right);
    strictEqual(left, right, "equal bytes");
    strictEqual(left, right);
    strictEqual(left, right, "strict bytes");
    strictEqual(7, 7, "strict int");
}

function checkMatch(): void {
    match("abc", "^a.c$", "match detail");
    expectThrow((): void => { match("abc", "^z", "match detail"); }, "ERR_ASSERTION: match detail", "match(message)");
    doesNotMatch("abc", "^z");
    doesNotMatch("abc", "^z", "does not match");
    expectThrow((): void => { doesNotMatch("abc", "^a", "not match detail"); }, "ERR_ASSERTION: not match detail", "doesNotMatch(message)");
}

function checkCallbacks(): void {
    doesNotThrow(noop);
    doesNotThrow(noop, "no throw detail");
    expectThrow((): void => { doesNotThrow(throwPlain, "no throw detail"); }, "ERR_ASSERTION: no throw detail", "doesNotThrow(message)");
    throws(throwPlain, "throws detail");
    expectThrow((): void => { throws(noop, "throws detail"); }, "ERR_ASSERTION: throws detail", "throws(message)");
    throwsCode(throwCoded, "E_SAMPLE");
    throwsCode(throwCoded, "E_SAMPLE", "throws code detail");
    expectThrow((): void => { throwsCode(throwCoded, "E_OTHER", "throws code mismatch"); }, "ERR_ASSERTION: throws code mismatch", "throwsCode(code, message)");
}

function checkFail(): void {
    expectThrow((): void => { fail(); }, "ERR_ASSERTION: Failed", "fail()");
    expectThrow((): void => { fail("fail detail"); }, "ERR_ASSERTION: fail detail", "fail(message)");
}

function checkDiagnostics(): void {
    const byteMessage = "ERR_ASSERTION: Expected values to be strictly equal:\n\nbytes differ at index 1";
    expectThrow((): void => {
        let left: uint8[] = [5];
        let right: uint8[] = [5, 1];
        deepStrictEqual(left, right);
    }, byteMessage, "bytes short");
    expectThrow((): void => {
        let left: uint8[] = [5, 9];
        let right: uint8[] = [5, 1];
        deepStrictEqual(left, right);
    }, byteMessage, "bytes differ");
    expectThrow((): void => {
        strictEqual(14, 18);
    }, "ERR_ASSERTION: Expected values to be strictly equal:\n\n14 !== 18", "strictEqual");
    expectThrow((): void => {
        throwsCode(noop, "E");
    }, "ERR_ASSERTION: Missing expected exception.", "throwsCode");
    expectThrow((): void => {
        match("a", "[");
    }, "ERR_INVALID_ARG_VALUE: The pattern must be a valid regular expression", "match invalid pattern");
    expectThrow((): void => {
        strictEqual("a'\\\n\r\t😺", "b");
    }, "ERR_ASSERTION: Expected values to be strictly equal:\n\n'a\\'\\\\\\n\\r\\t😺' !== 'b'", "escaped text");
}

export function main(): void {
    checkDiagnostics();
    checkBasic();
    checkEquality();
    checkBytes();
    checkMatch();
    checkCallbacks();
    checkFail();
    stdout().write("checks ok\n");
}
