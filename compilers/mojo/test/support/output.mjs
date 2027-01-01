import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { runMojo, scratch } from "./build.mjs";

export function runOutput(files, label, program, roots = [], check) {
    const dir = scratch(label);
    for (const file of files) {
        const path = join(dir, file.path);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, file.text);
    }
    const main = join(dir, program === undefined ? "start.mojo" : "main.mojo");
    if (program !== undefined) {
        writeFileSync(main, program);
    }
    const result = runMojo(
        main,
        [...new Set(["dist/mojo", "../../libs/platform/mojo/src", ...roots].map(root => resolve(root)))].flatMap(
            root => ["-I", root],
        ),
        check,
    );
    assert.equal(result.code, 0, result.errors);
    return result.out;
}
