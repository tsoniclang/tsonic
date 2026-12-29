import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { separateProject } from "./inventory.ts";
import { checkNativeFiles, nativeFiles } from "./native-files.mjs";

const approved = [];
const remaining = [];

test("the shared compiler and its tools have no native sources", () => {
    checkNativeFiles(join(import.meta.dirname, "../../../.."), approved, remaining, separateProject);
});

function snapshot() {
    mkdirSync(".temp", { recursive: true });
    return mkdtempSync(".temp/native-files-");
}

test("shared and independent native inventories keep the same boundary with and without Git", () => {
    const root = snapshot();
    const shared = ["compilers/jsx", "compilers/new", "src/libs", "test/compilers/rust"];
    const separate = ["libs/common", "compilers/csharp", "compilers/js", "compilers/mojo", "compilers/rust"];
    for (const folder of [...shared, ...separate]) {
        mkdirSync(join(root, folder), { recursive: true });
        writeFileSync(join(root, folder, "file.rs"), "");
    }
    function check() {
        assert.deepEqual(
            nativeFiles(root, separateProject).map(row => row[0]),
            shared.map(folder => folder + "/file.rs"),
        );
        assert.equal(nativeFiles(root).length, shared.length + separate.length);
        assert.throws(() => checkNativeFiles(root, [], [], separateProject), /Unlisted native file compilers\/jsx/);
        assert.throws(() => checkNativeFiles(join(root, "compilers/js"), [], []), /Unlisted native file file.rs/);
    }
    check();
    execFileSync("git", ["init", "--quiet"], { cwd: root });
    check();
});

test("source snapshots count empty and unterminated files and check the exact contents", () => {
    const root = snapshot();
    mkdirSync(join(root, "test"));
    writeFileSync(join(root, "test/empty.mojo"), "");
    writeFileSync(join(root, "sample.rs"), "abc");
    writeFileSync(join(root, "sample.cs"), "\n\n");
    const rows = [
        ["sample.cs", 2, "75a11da44c802486bc6f65640aa48a730f0f684c5c07a42ba3cd1735eb3fb070"],
        ["sample.rs", 1, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"],
        ["test/empty.mojo", 0, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
    ];
    assert.deepEqual(nativeFiles(root), rows);
    const [first, ...rest] = rows;
    const decided = [...first, "fixture decision"];
    checkNativeFiles(root, [decided], rest);
    assert.throws(() => checkNativeFiles(root, [], rest), /Unlisted native file sample.cs/);
    assert.throws(() => checkNativeFiles(root, [decided], rows), /Duplicate native file/);
    assert.throws(() => checkNativeFiles(root, [[...first, " "]], rest), /needs a core decision/);
    assert.throws(() => checkNativeFiles(root, [], [...rows, ["absent.rs", 1, first[2]]]), /Missing native files/);
    writeFileSync(join(root, "sample.rs"), "abd");
    assert.throws(() => checkNativeFiles(root, [decided], rest), /Changed native file sample.rs/);
});

test("platform JavaScript is counted in source snapshots and Git checkouts", () => {
    const root = snapshot();
    mkdirSync(join(root, "platform/js/src/native"), { recursive: true });
    const paths = ["platform/js/src/native/body.js", "platform/js/src/other.js"];
    for (const path of [...paths, "tool.js"]) {
        writeFileSync(join(root, path), "export {};");
    }
    assert.deepEqual(
        nativeFiles(root).map(row => row[0]),
        paths,
    );
    assert.throws(() => checkNativeFiles(root, [], []), /Unlisted native file/);
    execFileSync("git", ["init", "--quiet"], { cwd: root });
    assert.deepEqual(
        nativeFiles(root).map(row => row[0]),
        paths,
    );
});

test("C cannot be approved and a link cannot stand in for a source", () => {
    const root = snapshot();
    writeFileSync(join(root, "sample.c"), "");
    assert.throws(() => checkNativeFiles(root, [["sample.c", 0, "", "fixture"]], []), /cannot be approved/);
    symlinkSync("sample.c", join(root, "link.rs"));
    assert.throws(() => nativeFiles(root), /link.rs must be a regular file/);
});
