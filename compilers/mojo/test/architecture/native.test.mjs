import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const reader = new URL("../test/architecture/native-files.mjs", import.meta.resolve("@tsonic/host/build"));
const { checkNativeFiles } = await import(reader);
const held = "test/architecture/replacement.tsv";
const approval = "test/architecture/approved.tsv";

function table(text) {
    return text
        .trimEnd()
        .split("\n")
        .slice(1)
        .map(row => {
            const [path, lines, ...fields] = row.split("\t");
            return [path, Number(lines), ...fields];
        });
}

function subset(remaining, previous) {
    const known = new Map(previous.map(([path, , digest]) => [path, digest]));
    for (const [path, , digest] of remaining) {
        assert.equal(digest, known.get(path), "New or altered replacement entry " + path);
    }
}

test("only core can admit a handwritten native file, including test inputs", () => {
    const remaining = table(readFileSync(held, "utf8"));
    const approved = table(readFileSync(approval, "utf8"));
    checkNativeFiles(process.cwd(), approved, remaining);
    if (!existsSync("../../.git")) {
        return;
    }
    // Check uncommitted changes as well as the last change to the list.
    const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
    const revisions = git("log", "-2", "--format=%H", "--", held).trim().split("\n").filter(Boolean);
    for (const revision of revisions) {
        const prior = table(git("show", revision + ":./" + held));
        // The move preserved each frozen file and digest. Only its name in the old table differs.
        const rows = prior.map(([path, lines, digest]) => [
            path.replace(/^src\/runtime\//, "runtime/").replace(/^(test\/)?libraries\//, "$1reader/"),
            lines,
            digest,
        ]);
        subset(remaining, rows);
    }
});

test("a replacement entry can disappear but cannot change or come back", () => {
    const previous = [["test/example.mojo", 1, "first"]];
    subset([], previous);
    assert.throws(() => subset(previous, []), /New or altered/);
    assert.throws(() => subset([["test/example.mojo", 1, "other"]], previous), /New or altered/);
});
