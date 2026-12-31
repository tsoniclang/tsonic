import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { loadCompiler as loadSeed } from "@tsonic/host/build";
import { compilerIndex, loadCompiler } from "../../build/load-compiler.mjs";
import { startText } from "../../build/first-command.mjs";

const main = { module: "project/main.mjs", name: "main", parameters: [], result: "Direct" };
const helper = { ...main, name: "helper", parameters: ["Location", "Direct"] };

test("all four launchers require one zero-input Direct main and checked siblings", () => {
    for (const folder of [".", "./compiler", "./second"]) {
        assert.ok(startText([helper, main], folder).includes('await import("' + folder + '/project/main.mjs")'));
    }
    for (const entries of [
        [],
        [helper],
        [main, main],
        [main, helper, helper],
        [{ ...main, parameters: ["Direct"] }],
        [{ ...main, parameters: ["Location"] }],
        [{ ...main, result: "Location" }],
        [{ ...main, module: 'project/main.mjs");' }],
        [{ ...main, module: "../other.mjs" }],
        [{ ...main, module: ["project/main.mjs"] }],
        [main, { ...helper, name: "then" }],
        [main, { ...helper, name: "a.b" }],
        [main, { ...helper, parameters: ["Direct", "Location"] }],
    ]) {
        assert.throws(() => startText(entries, "."), /compiler|main/);
    }
    for (const folder of ["..", "./a/../b", './a");', "/tmp"]) {
        assert.throws(() => startText([main], folder), /folder/);
    }
});

test("the seed and new compiler validate every row before loading and check callable exports", async () => {
    await mkdir(".temp", { recursive: true });
    const dir = await mkdtemp(resolve(".temp/checked-entries-"));
    async function manifest(rows) {
        await writeFile(join(dir, "manifest.json"), JSON.stringify({ entries: rows, exports: rows }));
    }
    await manifest([main, main]);
    for (const load of [loadSeed, loadCompiler]) {
        await assert.rejects(load(dir), /Invalid compiler export/);
    }
    await manifest([main, helper]);
    await assert.rejects(loadSeed(dir), /convention/);
    await mkdir(join(dir, "project"));
    await writeFile(join(dir, main.module), "export const main = 1;");
    for (const name of ["main", "absent"]) {
        await manifest([{ ...main, name }]);
        for (const load of [loadSeed, loadCompiler]) {
            await assert.rejects(load(dir), /Invalid compiler export/);
        }
    }
    assert.throws(() => compilerIndex([main, { ...helper, name: "default" }]), /Invalid compiler export/);
});
