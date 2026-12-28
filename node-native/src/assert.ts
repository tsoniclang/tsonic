import { RegExp } from "lang:text";

export function assert(value: boolean): void {
    assert(value, null);
}

export function assert(value: boolean, message: string | null): void {
    ok(value, message);
}

export function deepStrictEqual(actual: string, expected: string): void {
    deepStrictEqual(actual, expected, null);
}

export function deepStrictEqual(actual: string, expected: string, message: string | null): void {
    if (actual !== expected) {
        failWith(
            "Expected values to be strictly deep-equal:\n+ actual - expected\n\n+ " +
                inspectText(actual) + "\n- " + inspectText(expected),
            message
        );
    }
}

export function deepStrictEqual(actual: Slice<uint8>, expected: Slice<uint8>): void {
    deepStrictEqual(actual, expected, null);
}

export function deepStrictEqual(actual: Slice<uint8>, expected: Slice<uint8>, message: string | null): void {
    const difference = firstDifference(actual, expected);
    if (difference !== null) {
        failWith(
            "Expected values to be strictly equal:\n\nbytes differ at index " + `${difference}`,
            message
        );
    }
}

export function doesNotMatch(actual: string, pattern: string): void {
    doesNotMatch(actual, pattern, null);
}

export function doesNotMatch(actual: string, pattern: string, message: string | null): void {
    if (matchesPattern(actual, pattern)) {
        failWith(
            "The input was expected to not match the regular expression /" + pattern + "/. Input:\n\n" + inspectText(actual),
            message
        );
    }
}

export function doesNotReject(callback: owned<() => Task<void>>): Task<void> {
    return doesNotReject(move(callback), null);
}

export async function doesNotReject(callback: owned<() => Task<void>>, message: string | null): Task<void> {
    let saved: string | null = null;
    if (message !== null) {
        saved = copy(message);
    }
    let rejected = false;
    let actual = "";
    try {
        await callback();
    } catch (error) {
        rejected = true;
        actual = copy(error.message);
    }
    if (rejected) {
        failWith("Got unwanted rejection.\nActual message: " + inspectText(actual), saved);
    }
}

export function doesNotThrow(callback: () => void): void {
    doesNotThrow(callback, null);
}

export function doesNotThrow(callback: () => void, message: string | null): void {
    try {
        callback();
    } catch (error) {
        failWith("Got unwanted exception.\nActual message: " + inspectText(error.message), message);
    }
}

export function equal(actual: int32, expected: int32): void {
    strictEqual(actual, expected, null);
}

export function equal(actual: int32, expected: int32, message: string | null): void {
    strictEqual(actual, expected, message);
}

export function equal(actual: string, expected: string): void {
    strictEqual(actual, expected, null);
}

export function equal(actual: string, expected: string, message: string | null): void {
    strictEqual(actual, expected, message);
}

export function equal(actual: Slice<uint8>, expected: Slice<uint8>): void {
    deepStrictEqual(actual, expected, null);
}

export function equal(actual: Slice<uint8>, expected: Slice<uint8>, message: string | null): void {
    deepStrictEqual(actual, expected, message);
}

export function fail(): never {
    fail(null);
}

export function fail(message: string | null): never {
    failWith("Failed", message);
}

function failWith(generated: string, message: string | null): never {
    const text = message === null || message.isEmpty ? generated : message;
    throw new Error("ERR_ASSERTION: " + text);
}

function firstDifference(actual: Slice<uint8>, expected: Slice<uint8>): uint32 | null {
    const actualCount = actual.count;
    const expectedCount = expected.count;
    const common = actualCount < expectedCount ? actualCount : expectedCount;
    for (let i: uint32 = 0; i < common; i += 1) {
        if (actual[i] !== expected[i]) return i;
    }
    if (actualCount !== expectedCount) return common;
    return null;
}

export function ifError(error: string | null): void {
    if (error !== null) {
        throw new Error("ERR_ASSERTION: " + error);
    }
}

function inspectText(text: string): string {
    const escaped = text.replaceAll("\\", "\\\\").replaceAll("'", "\\'");
    return "'" + escaped.replaceAll("\n", "\\n").replaceAll("\r", "\\r").replaceAll("\t", "\\t") + "'";
}

export function match(actual: string, pattern: string): void {
    match(actual, pattern, null);
}

export function match(actual: string, pattern: string, message: string | null): void {
    if (!matchesPattern(actual, pattern)) {
        failWith(
            "The input did not match the regular expression /" + pattern + "/. Input:\n\n" + inspectText(actual),
            message
        );
    }
}

function matchesPattern(actual: string, pattern: string): boolean {
    try {
        const matcher = new RegExp(pattern);
        return matcher.test(actual);
    } catch {
        throw new Error("ERR_INVALID_ARG_VALUE: The pattern must be a valid regular expression");
    }
}

export function notDeepStrictEqual(actual: string, expected: string): void {
    notDeepStrictEqual(actual, expected, null);
}

export function notDeepStrictEqual(actual: string, expected: string, message: string | null): void {
    if (actual === expected) {
        failWith(
            "Expected \"actual\" to be strictly deep-unequal to: " + inspectText(expected),
            message
        );
    }
}

export function notEqual(actual: string, expected: string): void {
    notEqual(actual, expected, null);
}

export function notEqual(actual: string, expected: string, message: string | null): void {
    notStrictEqual(actual, expected, message);
}

export function notStrictEqual(actual: string, expected: string): void {
    notStrictEqual(actual, expected, null);
}

export function notStrictEqual(actual: string, expected: string, message: string | null): void {
    if (actual === expected) {
        failWith(
            "Expected \"actual\" to be strictly unequal to: " + inspectText(expected),
            message
        );
    }
}

export function ok(value: boolean): void {
    ok(value, null);
}

export function ok(value: boolean, message: string | null): void {
    if (!value) {
        failWith("The expression evaluated to a falsy value:\n\n  assert.ok(false)", message);
    }
}

export function rejects(callback: owned<() => Task<void>>): Task<void> {
    return rejects(move(callback), null);
}

export async function rejects(callback: owned<() => Task<void>>, message: string | null): Task<void> {
    let saved: string | null = null;
    if (message !== null) {
        saved = copy(message);
    }
    let rejected = false;
    try {
        await callback();
    } catch {
        rejected = true;
    }
    if (!rejected) {
        failWith("Missing expected rejection.", saved);
    }
}

export function rejectsCode(callback: owned<() => Task<void>>, code: string): Task<void> {
    return rejectsCode(move(callback), code, null);
}

export async function rejectsCode(
    callback: owned<() => Task<void>>,
    code: string,
    message: string | null
): Task<void> {
    const savedCode: string = copy(code);
    let saved: string | null = null;
    if (message !== null) {
        saved = copy(message);
    }
    let rejected = false;
    let matched = false;
    let actual = "";
    try {
        await callback();
    } catch (error) {
        rejected = true;
        actual = copy(error.message);
        matched = actual.startsWith(savedCode);
    }
    if (!rejected) {
        failWith("Missing expected rejection.", saved);
    }
    if (!matched) {
        failWith(
            "Expected rejection with code " + inspectText(savedCode) + ", got " + inspectText(actual) + ".",
            saved
        );
    }
}

export function strictEqual(actual: Slice<uint8>, expected: Slice<uint8>): void {
    strictEqual(actual, expected, null);
}

export function strictEqual(actual: Slice<uint8>, expected: Slice<uint8>, message: string | null): void {
    deepStrictEqual(actual, expected, message);
}

export function strictEqual(actual: string, expected: string): void {
    strictEqual(actual, expected, null);
}

export function strictEqual(actual: string, expected: string, message: string | null): void {
    if (actual !== expected) {
        failWith(
            "Expected values to be strictly equal:\n\n" + inspectText(actual) + " !== " + inspectText(expected),
            message
        );
    }
}

export function strictEqual(actual: int32, expected: int32): void {
    strictEqual(actual, expected, null);
}

export function strictEqual(actual: int32, expected: int32, message: string | null): void {
    if (actual !== expected) {
        failWith(
            "Expected values to be strictly equal:\n\n" + `${actual}` + " !== " + `${expected}`,
            message
        );
    }
}

export function throws(callback: () => void): void {
    throws(callback, null);
}

export function throws(callback: () => void, message: string | null): void {
    let threw = false;
    try {
        callback();
    } catch {
        threw = true;
    }
    if (!threw) {
        failWith("Missing expected exception.", message);
    }
}

export function throwsCode(callback: () => void, code: string): void {
    throwsCode(callback, code, null);
}

export function throwsCode(callback: () => void, code: string, message: string | null): void {
    let threw = false;
    let actual = "";
    try {
        callback();
    } catch (error) {
        threw = true;
        actual = copy(error.message);
    }
    if (!threw) {
        failWith("Missing expected exception.", message);
    }
    if (!actual.startsWith(code)) {
        failWith(
            "Expected exception with code " + inspectText(code) + ", got " + inspectText(actual) + ".",
            message
        );
    }
}
