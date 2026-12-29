import {
    doesNotMatch,
    doesNotReject,
    doesNotThrow,
    fail,
    ifError,
    match,
    notStrictEqual,
    ok,
    rejects,
    rejectsCode,
    strictEqual,
    throws,
    throwsCode,
} from "node:assert";

export function main(): void {
    ok(true);
    strictEqual(int32(12), int32(12));
    strictEqual("é", "é");
    notStrictEqual("a", "b");
    ifError(null);
    match("abc", "b");
    doesNotMatch("abc", "d");
    throws(() => {
        fail("failed");
    });
    doesNotThrow(() => {
        ok(true);
    });
}

// The checker validates these calls without executing host operations.

function checkDoesNotMatch(actual: string, pattern: string): void {
    doesNotMatch(actual, pattern);
}
function checkDoesNotReject(callback: owned<() => Task<void>>): void {
    doesNotReject(move(callback));
}
function checkDoesNotThrow(callback: () => void): void {
    doesNotThrow(callback);
}
function checkFail(): void {
    fail();
}
function checkIfError(error: string | null): void {
    ifError(error);
}
function checkMatch(actual: string, pattern: string): void {
    match(actual, pattern);
}
function checkNotStrictEqual(actual: string, expected: string): void {
    notStrictEqual(actual, expected);
}
function checkOk(value: boolean): void {
    ok(value);
}
function checkRejects(callback: owned<() => Task<void>>): void {
    rejects(move(callback));
}

function checkRejectsCode(callback: owned<() => Task<void>>, code: string): void {
    rejectsCode(move(callback), code);
}

function checkStrictEqual(actual: int32, expected: int32): void {
    strictEqual(actual, expected);
}
function checkThrows(callback: () => void): void {
    throws(callback);
}
function checkThrowsCode(callback: () => void, code: string): void {
    throwsCode(callback, code);
}
