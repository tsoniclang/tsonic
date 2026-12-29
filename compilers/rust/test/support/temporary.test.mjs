import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { temporaryDirectory } from "./temporary.mjs";

test("a child removes its own directory and leaves its parent's work intact", async context => {
    const parent = temporaryDirectory("rust lifetime ");
    let child;
    await context.test("owns a nested fixture", () => {
        child = temporaryDirectory("rust lifetime ");
        assert.notEqual(child, parent);
        writeFileSync(join(child, "output"), "artifact");
    });
    assert.ok(child);
    assert.ok(!existsSync(child));
    assert.ok(existsSync(parent));
});

test("a failed test releases its artifacts before its process exits", () => {
    const root = temporaryDirectory("rust failure ");
    writeFileSync(join(root, "other"), "unrelated");
    const module = new URL("./temporary.mjs", import.meta.url).href;
    const source = `import test from "node:test";
        import { temporaryDirectory } from ${JSON.stringify(module)};
        import { writeFileSync } from "node:fs";
        import { join } from "node:path";
        test("failed build", () => {
            writeFileSync(join(temporaryDirectory("fixture-"), "artifact"), "test");
            throw new Error("deliberate fixture failure");
        });`;
    const env = { ...process.env, TMPDIR: root };
    delete env.NODE_TEST_CONTEXT;
    const child = spawnSync(process.execPath, ["--input-type=module", "-e", source], {
        env,
        encoding: "utf8",
        timeout: 10000,
    });
    assert.ifError(child.error);
    assert.equal(child.status, 1);
    assert.match(child.stdout + child.stderr, /deliberate fixture failure/);
    assert.deepEqual(readdirSync(root), ["other"]);
});
