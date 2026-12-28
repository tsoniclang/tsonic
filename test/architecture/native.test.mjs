import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const root = new URL("../../", import.meta.url);
const approved = new Set();
const remaining = new Map([
    ["command/reader.mojo", [126, ["program", "runtime", "interrupted", "launch", "__init__", "start", "__deinit__", "sendline", "exchange"]]],
    ["test/support/magnitude.c", [26, ["magnitude", "NAPI_MODULE_INIT"]]],
]);

test("native files require core approval and existing files can only shrink", async t => {
    const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
        cwd: root, encoding: "utf8",
    }).split("\0").filter(name => /\.(?:c|h|cc|cpp|cxx|hpp|cs|csx|rs|mojo|🔥)$/i.test(name));
    for (const name of files) {
        if (approved.has(name)) continue;
        assert.ok(remaining.has(name), "Missing approval for " + name);
        const [limit, names] = remaining.get(name);
        const code = await readFile(new URL(name, root), "utf8");
        const lines = code.trimEnd().split("\n").length;
        t.diagnostic(name + " unapproved, " + lines + " lines");
        assert.ok(lines <= limit, name + " grew");
        const definitions = name.endsWith(".mojo") ? /^\s*(?:def|fn)\s+(\w+)/gm
            : /^(?:static\s+)?(?:\w+\s+)*(\w+)\s*\([^;{}]*\)\s*\{/gm;
        const unused = new Set(names);
        for (const [, fn] of code.matchAll(definitions)) assert.ok(unused.delete(fn), name + " added " + fn);
    }
});
