import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const held = "test/architecture/replacement.tsv";
const approval = "test/architecture/approved.tsv";
const native = /\.(?:mojo|🔥|rs|cs|csx|c|h|cc|cpp|cxx|hpp|m|mm)$/iu;
const forbidden = /\.(?:c|h|cc|cpp|cxx|hpp|m|mm)$/iu;

function git(...args) {
    return execFileSync("git", args, { encoding: "utf8" });
}

function table(text, columns) {
    const [head, ...rows] = text.trimEnd().split("\n");
    assert.equal(head.split("\t").length, columns);
    const entries = new Map();
    for (const row of rows) {
        const [path, ...fields] = row.split("\t");
        assert.ok(native.test(path) && !entries.has(path), path);
        assert.ok(fields.length === columns - 1 && fields.every(field => field.trim()), path);
        entries.set(path, fields);
    }
    return entries;
}

function fingerprint(bytes) {
    const lines = bytes.reduce((count, byte) => count + Number(byte === 10), 0);
    return [String(lines), createHash("sha256").update(bytes).digest("hex")];
}

function inspect(files, pending, approved, previous) {
    for (const [path, fields] of pending) {
        assert.ok(!approved.has(path), "Duplicate decision for " + path);
        if (previous) assert.deepEqual(fields, previous.get(path), "New or altered replacement entry " + path);
    }
    for (const path of approved.keys()) assert.ok(!forbidden.test(path), "C is forbidden " + path);
    for (const [path, bytes] of files) {
        if (approved.has(path)) continue;
        assert.deepEqual(fingerprint(bytes), pending.get(path), "No approval for " + path);
    }
    for (const path of [...pending.keys(), ...approved.keys()]) assert.ok(files.has(path), "Stale entry " + path);
}

test("only core can admit a handwritten native file, including test inputs", () => {
    const files = new Map();
    for (const path of git("ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0")) {
        if (native.test(path) && existsSync(path)) files.set(path, readFileSync(path));
    }
    const pending = table(readFileSync(held, "utf8"), 3);
    const approved = table(readFileSync(approval, "utf8"), 4);
    // Local changes must also be a subset of the checked-in list. Inspect the preceding revision on a clean checkout.
    const revisions = git("log", "-2", "--format=%H", "--", held).trim().split("\n").filter(Boolean);
    if (!revisions.length) inspect(files, pending, approved, null);
    for (const revision of revisions) {
        const previous = table(git("show", revision + ":" + held), 3);
        inspect(files, pending, approved, previous);
    }
});

test("new, altered, duplicated, removed and reintroduced native sources are refused", () => {
    const path = "test/example.mojo", bytes = Buffer.from("first\n");
    const file = new Map([[path, bytes]]), none = new Map();
    const pending = new Map([[path, fingerprint(bytes)]]);
    assert.throws(() => inspect(file, none, none, none), /No approval/);
    assert.throws(() => inspect(file, pending, pending, pending), /Duplicate/);
    assert.throws(() => inspect(none, pending, none, pending), /Stale/);
    assert.throws(() => inspect(file, pending, none, none), /New or altered/);
    assert.throws(() => inspect(none, none, new Map([["test/x.c", []]]), none), /forbidden/);
    file.set(path, Buffer.from("other\n"));
    assert.throws(() => inspect(file, pending, none, pending), /No approval/);
    inspect(file, none, new Map([[path, ["decision", "purpose", "why"]]]), pending);
});
