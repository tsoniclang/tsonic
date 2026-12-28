import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";

// Outstanding unsafe syntax, then raw pointer spellings. A drop removes
// the corresponding count in this list in the same change.
const remaining = {
    "runtime/async/poller.rs": [15, 1],
    "runtime/async/sequence.rs": [21, 1],
    "runtime/async/start.rs": [1, 1],
    "runtime/async/task.rs": [1, 0],
    "runtime/async/traversal.rs": [1, 0],
    "runtime/async/turns.rs": [0, 2],
    "runtime/collections/map.rs": [14, 15],
    "runtime/collections/slice.rs": [5, 34],
    "runtime/sharing/block.rs": [10, 3],
    "runtime/sharing/mutex.rs": [6, 3],
    "runtime/sharing/releases.rs": [3, 0],
    "runtime/sharing/shared.rs": [19, 2],
    "runtime/sharing/steps.rs": [45, 27],
    "runtime/storage/function.rs": [35, 21],
    "runtime/storage/guard.rs": [3, 0],
    "runtime/storage/place.rs": [10, 16],
    "runtime/storage/space.rs": [19, 5],
    "runtime/text/pattern_matches.rs": [1, 0],
    "runtime/text/text.rs": [16, 0],
    "src/emit/adapters/conversion.ts": [0, 2],
    "src/emit/routine.ts": [0, 1],
    "src/emit/types/typing.ts": [0, 3],
    "src/printer/attributes.ts": [1, 0],
    "src/printer/code.ts": [12, 10],
    "src/printer/frame.ts": [2, 0],
    "src/printer/module.ts": [11, 0],
    "src/printer/names.ts": [0, 1],
    "src/printer/parts.ts": [4, 2],
    "src/printer/statement.ts": [7, 1],
    "src/printer/step.ts": [4, 1],
    "src/printer/struct.ts": [6, 2],
    "src/printer/types.ts": [1, 3],
};

function forms(file, text) {
    const code = text.replace(/^\s*\/\/.*$/gm, "");
    // Outside the printer, unsafe() queries a provider contract.
    const syntax = file.startsWith("src/") && !file.startsWith("src/printer/")
        ? /\bunsafe\s*(?:\{|fn\b|impl\b|trait\b|extern\b|\(export_name)/g
        : /\bunsafe\b/g;
    return [code.match(syntax)?.length ?? 0, code.match(/&raw\b|\*(?:const|mut)\b/g)?.length ?? 0];
}

test("remaining Rust unsafe syntax and raw pointer forms by file", async t => {
    const actual = {};
    for (const folder of ["runtime", "src"]) {
        const suffix = folder === "runtime" ? ".rs" : ".ts";
        const files = await readdir(folder, { recursive: true });
        for (const path of files.sort()) {
            if (!path.endsWith(suffix) || path.startsWith("target/")) continue;
            const file = folder + "/" + path;
            const text = await readFile(file, "utf8");
            const counts = forms(file, text);
            if (counts.some(Boolean)) actual[file] = counts;
            else if (folder === "runtime" && path !== "lib.rs") {
                assert.match(text, /^#!\[forbid\(unsafe_code\)\]$/m, file);
            }
        }
    }
    t.diagnostic(JSON.stringify(actual));
    assert.deepEqual(actual, remaining);
});

test("a descendant cannot relax the safe tree or execute an unsafe block", () => {
    const input = `#![forbid(unsafe_code)]
mod child {
    #![allow(unsafe_code)]
    pub fn read(p: *const i32) -> i32 { unsafe { *p } }
}`;
    const result = spawnSync("rustc", ["--edition=2024", "--crate-type=lib", "--emit=metadata", "-o", "-", "-"],
        { input, encoding: "utf8", timeout: 30000, maxBuffer: 1024 * 1024 });
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /E0453/);
    assert.match(result.stderr, /usage of an .unsafe. block/);
});
