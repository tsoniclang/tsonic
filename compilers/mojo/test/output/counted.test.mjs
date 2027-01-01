// Every counted loop that shared proves becomes a range, for each integer type and up to its largest value.
import assert from "node:assert/strict";
import { test } from "node:test";
import { projectsOf } from "../support/emission.mjs";
import { runOutput } from "../support/output.mjs";

const source = `
    function small(end: int8): int32 {
        let seen: int32 = 0;
        for (let i: int8 = 120; i < end; i += 1) { seen += int32(i); }
        return seen;
    }
    function byte(start: uint8): int32 {
        let seen: int32 = 0;
        for (let i = start; i < 255; i += 1) { seen += 1; }
        return seen;
    }
    function wide(end: uint64): uint64 {
        let seen: uint64 = 0;
        for (let i: uint64 = 0; i < end; i += 1) { seen += i; }
        return seen;
    }
    function below(end: int64): int64 {
        let seen: int64 = 0;
        for (let i: int64 = -3; i < end; i += 1) { seen += i; }
        return seen;
    }
    function literal(): uint32 {
        let seen: uint32 = 0;
        for (let i: uint32 = 0; i < 4; i += 1) { seen += i; }
        return seen;
    }
    function empty(start: int32, end: int32): int32 {
        let seen: int32 = 0;
        for (let i = start; i < end; i += 1) { seen += 1; }
        return seen;
    }
    // The body changes the counter, so this stays a while loop.
    function skips(end: int32): int32 {
        let seen: int32 = 0;
        for (let i: int32 = 0; i < end; i += 1) { if (i === 1) { i += 1; } seen += i; }
        return seen;
    }
    // A continue advances once.
    function odd(end: int32): int32 {
        let seen: int32 = 0;
        for (let i: int32 = 0; i < end; i += 1) { if (i % 2 === 0) { continue; } seen += i; }
        return seen;
    }
    function check(actual: int64, expected: int64): void {
        if (actual !== expected) { throw new Error("wrong loop"); }
    }
    export function main(): void {
        check(int64(small(127)), 861);
        check(int64(byte(250)), 5);
        check(int64(wide(5)), 10);
        check(below(2), -5);
        check(int64(literal()), 6);
        check(int64(empty(3, 3)) + int64(empty(4, 3)), 0);
        check(int64(skips(4)), 5);
        check(int64(odd(6)), 9);
    }
`;

test("counted loops are ranges for every integer type and keep their bounds", () => {
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    const body = name => code.split(new RegExp(`def ${name}\\(`))[1].split(/\ndef /)[0];
    for (const name of ["small", "byte", "wide", "below", "literal", "empty", "odd"]) {
        assert.match(body(name), /for \w+ in range\(/, name);
    }
    assert.match(body("wide"), /in range\(end\)/);
    assert.match(body("skips"), /while /);
    assert.doesNotMatch(body("odd"), /\+= 1\n\s+continue/);
    assert.equal(runOutput(files, "counted"), "");
});
