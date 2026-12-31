import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { fingerprint } from "../../../compilers/shared/bootstrap/integrity.mjs";

// A package whose build is an empty module. The tool gets past the check of the build, or it does not.
async function start(change) {
    const parent = resolve(import.meta.dirname, "../../../.temp");
    mkdirSync(parent, { recursive: true });
    const host = mkdtempSync(join(parent, "design-host-"));
    try {
        for (const folder of ["src", "bootstrap", "dist"]) {
            mkdirSync(join(host, folder));
        }
        writeFileSync(join(host, "package.json"), '{"exports":{".":{"import":"./dist/index.js"}}}');
        writeFileSync(join(host, "src/index.ts"), "export const before = 1;\n");
        writeFileSync(join(host, "bootstrap/build.mjs"), "\n");
        writeFileSync(join(host, "dist/index.js"), 'console.log("loaded");\nexport {};\n');
        const sources = await fingerprint([join(host, "src"), join(host, "bootstrap")]);
        writeFileSync(join(host, "dist/build.json"), JSON.stringify({ sources }));
        change(host);
        const file = resolve(import.meta.dirname, "../src/compiler.mjs");
        const env = { ...process.env, TSONIC_DESIGN_HOST: host };
        return spawnSync(process.execPath, [file], { encoding: "utf8", env, timeout: 30_000 });
    } finally {
        rmSync(host, { recursive: true });
    }
}

test("a build of the present sources is loaded", async () => {
    const result = await start(() => {});
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "loaded\n");
});

for (const [name, file] of [
    ["a changed source", "src/index.ts"],
    ["a new source", "src/added.ts"],
    ["a changed bootstrap", "bootstrap/build.mjs"],
]) {
    test(name + " refuses the older build before it is loaded", async () => {
        const result = await start(host => writeFileSync(join(host, file), "export const after = 2;\n"));
        assert.notEqual(result.status, 0);
        assert.equal(result.stdout, "");
        assert.match(result.stderr, /is older than its sources\. Build the shared compiler first with npm/);
    });
}
