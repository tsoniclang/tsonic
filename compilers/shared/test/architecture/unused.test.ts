import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { unused } from "./unused.ts";

test("the source has no import, local or private member without a use", () => {
    const files = new Map<string, string>();
    for (const path of readdirSync("src", { encoding: "utf8", recursive: true })) {
        if (path.endsWith(".ts")) {
            files.set(path, readFileSync("src/" + path, "utf8"));
        }
    }
    assert.ok(files.size > 0);
    assert.deepEqual(unused(files), []);
});

test("the check finds each kind of name that nothing uses", () => {
    const found = unused(
        new Map([
            [
                "a.ts",
                [
                    'import { used, spare } from "./b.js";',
                    "export class A { private kept: uint32; private lost(): void {} f(input: uint32): uint32 { return this.kept; } }",
                    "export function f(): uint32 { const idle = used(); return used(); }",
                ].join("\n"),
            ],
        ]),
    );
    assert.deepEqual(found.map(row => /'(\w+)'/.exec(row)?.[1]).sort(), ["idle", "lost", "spare"]);
});
