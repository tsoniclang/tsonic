import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { exportHints } from "../src/exports.mjs";
import { tree } from "../src/tree.mjs";

test("local uses, references in public signatures, re-exports, and aliased test imports", () => {
    const scratch = join(import.meta.dirname, "../.temp");
    mkdirSync(scratch, { recursive: true });
    const dir = mkdtempSync(join(scratch, "consumers-"));
    const location = join(dir, "src");
    mkdirSync(join(dir, "test"));
    writeFileSync(join(dir, "test/import.ts"), 'import { tested as probe } from "../src/main.js"; probe();');
    const source = tree(
        new Map([
            [
                "main.ts",
                [
                    "export const tested=0;",
                    "export const referenced=1;",
                    "export class Id {}",
                    "export class Thing { entry(): Id {return new Id();} }",
                    "export function local(): void {}",
                    "export function unused(): void {}",
                    "function helper() {local();}",
                ].join("\n"),
            ],
            ["client.ts", 'export {Thing} from "./main.js"; import {referenced as r} from "./main.js";'],
            ["index.ts", "export function publish():void {}"],
        ]),
    );
    const hints = exportHints({ name: "tiny", source, location });
    assert.deepEqual(hints.map(h => h.declaration).sort(), ["local", "unused"]);
    assert.ok(hints.every(h => h.hint));
    assert.match(hints.find(h => h.declaration === "local").problem, /inside this file/);
    assert.match(hints.find(h => h.declaration === "unused").problem, /no observed use/);
});
