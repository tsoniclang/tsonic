import assert from "node:assert/strict";
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { checkTargetFiles } from "./target-files.mjs";

function library(root, settings, files) {
    for (const path of ["tsonic.json", ...files]) {
        const file = join(root, "sample", path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, path === "tsonic.json" ? JSON.stringify(settings) : "");
    }
}

function approval(path) {
    return { path, decision: "Core team decision 7", measurements: "cost.md", tests: "test/both.ts" };
}

test("Only configured targets inside the multi-target package's sources require approval", () => {
    using folder = mkdtempDisposableSync(join(tmpdir(), "tsonic-target-"));
    const root = folder.path;
    const files = [
        "src/dir/item.js.ts",
        "src/dir/item.ts",
        "src/item.csharp.ts",
        "src/node_modules/x/item.js.ts",
        "src/.cache/item.rust.ts",
        "test/item.js.ts",
        "src/item.js.mjs",
    ];
    library(root, { targets: ["js"] }, files);
    checkTargetFiles(root, []);
    library(root, { targets: ["js", "rust"] }, files);
    assert.throws(() => checkTargetFiles(root, []), /without core team approval/);
    const row = approval("sample/src/dir/item.js.ts");
    checkTargetFiles(root, [row]);
    assert.throws(() => checkTargetFiles(root, [row, row]), /duplicate/);
    for (const key of ["decision", "measurements", "tests"]) {
        assert.throws(() => checkTargetFiles(root, [{ ...row, [key]: " " }]), new RegExp("Missing " + key));
    }
    library(root, { targets: ["mojo", "rust"] }, files);
    assert.throws(() => checkTargetFiles(root, [row]), /Stale/);
});

test("Object targets and a custom pattern select a nonempty path relative to source", () => {
    using folder = mkdtempDisposableSync(join(tmpdir(), "tsonic-target-"));
    library(
        folder.path,
        {
            source: "./code",
            targets: { rust: {}, mojo: {} },
            files: "./{target}//{path}.impl",
        },
        [
            "src/rust/a.impl.ts",
            "code/rust/nested/a.impl.ts",
            "code/mojo/.impl.ts",
            "code/js/a.impl.ts",
            "code/a.mojo.ts",
            "code/rust/aXimpl.ts",
        ],
    );
    checkTargetFiles(folder.path, [approval("sample/code/rust/nested/a.impl.ts")]);
});

test("A package with sources at its root excludes the selected output folder", () => {
    using folder = mkdtempDisposableSync(join(tmpdir(), "tsonic-target-"));
    library(folder.path, { source: "./", targets: { js: { output: "gen" }, rust: {} } }, [
        "gen/a.js.ts",
        "out/rust/b.rust.ts",
        "generated/a.js.ts",
    ]);
    checkTargetFiles(folder.path, [approval("sample/generated/a.js.ts")]);
});
