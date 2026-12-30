import assert from "node:assert/strict";
import test from "node:test";
import { projectsOf } from "../support/emission.mjs";
import { runOutput } from "../support/output.mjs";

const mark = `
import { record as note, notes } from "./boundary";
class Mark {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Mark>): void { note(this.n); }
}
`;

function check(name, source) {
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    assert.equal(runOutput(files, name), "");
}

test("a move into a wider alternative vacates the original guarded home", () => {
    check(
        "widen-move",
        mark +
            `
function choose(transfer: boolean): Mark | null {
    const b = new Mark(1);
    if (transfer) return move(b);
    return null;
}
function take(transfer: boolean): void {
    const result = choose(transfer);
    if (result !== null) note(2);
}
export function main(): void {
    take(true);
    take(false);
    const log = notes();
    if (log.len() !== 3 || log[0] !== 2 || log[1] !== 1 || log[2] !== 1) throw new Error("guard");
}
`,
    );
});

test("a switch after narrowing still selects the original arm", () => {
    check(
        "narrow-switch",
        `
function select(x: int32 | string | null): int32 {
    if (x === null) return 0;
    switch (x) {
        case is<int32>: return 1;
        case is<string>: return 2;
    }
}
export function main(): void {
    if (select(null) !== 0 || select(3) !== 1 || select("s") !== 2) throw new Error("wrong arm");
}
`,
    );
});

test("local cleanup at finalizer completion preserves the pending exit", () => {
    check(
        "carry-exit",
        mark +
            `
function choose(early: boolean): int32 {
    try {
        try { if (early) return 7; }
        finally { const local = new Mark(1); }
        note(2);
        return 8;
    } finally { note(3); }
}
export function main(): void {
    if (choose(true) !== 7 || choose(false) !== 8) throw new Error("return");
    const log = notes();
    if (log.len() !== 5 || log[0] !== 1 || log[1] !== 3 ||
        log[2] !== 1 || log[3] !== 2 || log[4] !== 3) throw new Error("selector");
}
`,
    );
});

test("a failed request cleans its live scope before entering the handler", () => {
    check(
        "failed-next",
        mark +
            `
function* values(): Sequence<int32> {
    yield 1;
    throw new Error("request");
}
export function main(): void {
    try {
        const local = new Mark(2);
        for (const value of values()) note(value);
        note(4);
    } catch (e) { if (e.message === "request") note(3); }
    const log = notes();
    if (log.len() !== 3 || log[0] !== 1 || log[1] !== 2 || log[2] !== 3) throw new Error("request order");
}
`,
    );
});

test("an outer end failure bypasses the exited inner catch", () => {
    check(
        "end-between",
        `
import { record as note, notes, started } from "./boundary";
function* pending(): Sequence<int32> {
    try { yield 1; } finally { throw new Error("closed"); }
}
function leave(): int32 {
    try {
        const child = started(pending());
        try { return 8; }
        catch { note(1); return 9; }
    } finally { note(2); }
}
export function main(): void {
    try { note(leave()); }
    catch (e) { if (e.message === "closed") note(3); }
    const log = notes();
    if (log.len() !== 2 || log[0] !== 2 || log[1] !== 3) throw new Error("catch");
}
`,
    );
});

test("an early break gives the selected producer end its own failure route", () => {
    check(
        "break-next",
        mark +
            `
function* values(): Sequence<int32> {
    try { yield 1; } finally { note(2); throw new Error("close"); }
}
export function main(): void {
    try {
        const local = new Mark(3);
        for (const value of values()) {
            note(value);
            if (value === 1) break;
        }
        note(5);
    } catch (e) { if (e.message === "close") note(4); }
    const log = notes();
    if (log.len() !== 4 || log[0] !== 1 || log[1] !== 2 ||
        log[2] !== 3 || log[3] !== 4) throw new Error("break order");
}
`,
    );
});

test("an empty break still takes the selected left edge", () => {
    check(
        "empty-break",
        `
function count(stop: int32): int32 {
    let n: int32 = 0;
    while (n < 5) {
        if (n === stop) break;
        n += 1;
    }
    return n;
}
export function main(): void {
    if (count(2) !== 2 || count(6) !== 5) throw new Error("break");
}`,
    );
});

test("nested choices install only the value of the selected arm", () => {
    check(
        "nested-installs",
        mark +
            `
function make(left: boolean, take: boolean, first: owned<Mark | null>): void {
    const result = left && take ? move(first) ?? new Mark(2) : new Mark(3);
    note(result.n + 3);
}
export function main(): void {
    make(true, true, new Mark(1));
    make(true, true, null);
    make(false, true, null);
    const log = notes();
    if (log.len() !== 6 || log[0] !== 4 || log[1] !== 1 || log[2] !== 5 || log[3] !== 2 || log[4] !== 6 || log[5] !== 3) throw new Error("nested");
}`,
    );
});

test("grouped runtime keys join once and skip later alternatives on a hit", () => {
    check(
        "grouped-shapes",
        `
type A = { a: int32 };
type B = { b: int32 };
type C = { c: int32 };
function select(x: A | B | C): int32 {
    switch (x) {
        case has<A>:
        case has<B>: return 5;
        default: return 6;
    }
}
export function main(): void {
    const a: A = { a: 1 };
    const b: B = { b: 2 };
    const c: C = { c: 3 };
    if (select(a) !== 5 || select(b) !== 5 || select(c) !== 6) throw new Error("key");
}
`,
    );
});

test("a discarded call ends its saved result once at observation", () => {
    check(
        "discarded-call",
        mark +
            `
function work(): void {
    let list: Mark[] = [new Mark(1), new Mark(2)];
    list.pop();
    note(9);
}
export function main(): void {
    work();
    const log = notes();
    if (log.len() !== 3 || log[0] !== 2 || log[1] !== 9 || log[2] !== 1) throw new Error("order");
}
`,
    );
});

test("a single failing finalizer call displaces only the selected waiting owner", () => {
    const source =
        mark +
        `
function make(n: int32): Mark {
    if (n === 0) throw new Error("body");
    return new Mark(n);
}
function risky(fail: boolean): void {
    note(8);
    if (fail) throw new Error("end");
}
function choose(n: int32, fail: boolean): Mark {
    try { return make(n); }
    finally { risky(fail); }
}
function run(n: int32, fail: boolean): void {
    try { const item = choose(n, fail); note(7); }
    catch (e) { if (e.message === "body") note(5); else note(6); }
}
export function main(): void {
    run(0, false);
    run(1, false);
    run(0, true);
    run(2, true);
    const log = notes();
    if (log.len() !== 10 || log[0] !== 8 || log[1] !== 5 ||
        log[2] !== 8 || log[3] !== 7 || log[4] !== 1 ||
        log[5] !== 8 || log[6] !== 6 || log[7] !== 8 ||
        log[8] !== 2 || log[9] !== 6) throw new Error("displacement");
}
`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    const entry = files.find(file => file.path.endsWith("/entry.mojo")).text;
    const choose = entry.split("def choose(")[1].split("\ndef ")[0];
    assert.equal(choose.match(/\brisky\(/g)?.length, 1);
    assert.equal(runOutput(files, "displace-on-failure"), "");
});

test("a finalizer return displaces either pending result exactly once", () => {
    check(
        "replace-result",
        mark +
            `
class Other {
    @drop end(this: mut<Other>): void { note(2); }
}
function choose(first: boolean) {
    try {
        if (first) return new Mark(1);
        return new Other();
    } finally { return; }
}
export function main(): void {
    choose(true);
    choose(false);
    const log = notes();
    if (log.len() !== 2 || log[0] !== 1 || log[1] !== 2) throw new Error("displacement");
}
`,
    );
});

test("a second yield resumes its own arm without repeating the branch test", () => {
    check(
        "resume-arm",
        `
import { record, notes } from "./boundary";
function again(code: uint32): boolean { record(4); return code === 98; }
function* values(s: owned<string>): Sequence<int32> {
    for (const c of s) {
        yield 1;
        if (again(c.code)) yield 2;
        else yield 3;
    }
}
export function main(): void {
    let all: int32 = 0;
    for (const n of values("abé")) {
        if (all > 13121) throw new Error("replayed");
        all = all * 10 + n;
    }
    if (all !== 131213 || notes().len() !== 3) throw new Error("resumption");
}
`,
    );
});

test("an old owner and the bypass arm share the prepared install", () => {
    const source = `
import { record, notes } from "./boundary";
class Piece {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Piece>): void {
        record(this.n);
        if (this.n === 3) throw new Error("old");
    }
}
function change(taken: boolean, n: int32): void {
    let piece = new Piece(n);
    if (taken) { const old = move(piece); }
    record(8);
    piece = new Piece(2);
    record(piece.n + 10);
}
export function main(): void {
    change(true, 1);
    change(false, 1);
    try { change(false, 3); }
    catch (e) { if (e.message === "old") record(9); }
    const log = notes();
    if (log.len() !== 12 || log[0] !== 1 || log[1] !== 8 || log[2] !== 12 || log[3] !== 2 ||
        log[4] !== 8 || log[5] !== 1 || log[6] !== 12 || log[7] !== 2 ||
        log[8] !== 8 || log[9] !== 3 || log[10] !== 2 || log[11] !== 9) throw new Error("order");
}
`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    const code = files.find(file => file.path === "tsonic_program/app/entry.mojo").text;
    const change = code.split("def change(")[1].split("\ndef ")[0];
    assert.equal(change.match(/\bpiece = /g)?.length, 1, change);
    assert.equal(runOutput(files, "shared-install"), "");
});
