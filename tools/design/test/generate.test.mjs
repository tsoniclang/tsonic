import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { generate } from "../src/generate.mjs";

test("missing files retain evaluated constructors, ownership, dependencies and existing design prose", async () => {
    const scratch = join(import.meta.dirname, "../.temp");
    mkdirSync(scratch, { recursive: true });
    const root = mkdtempSync(join(scratch, "create-"));
    const src = join(root, "src"),
        out = join(root, "out");
    mkdirSync(join(src, "part"), { recursive: true });
    writeFileSync(
        join(src, "thing.ts"),
        `export class Item {
      private readonly value: int32;
      constructor(value: int32) { this.value=value; }
      private extra(): void {}
      take(): int32 { return this.value; }
    }`,
    );
    writeFileSync(
        join(src, "part/entry.ts"),
        `
    import {Item as Value} from "../thing.js";
    export const first = new Value(1);
    export class Key { private constructor() {} }
    export class View { private readonly item: borrow<Value, v>; constructor(v: Value) { this.item = v; } }
    export function select(v: Value): origins<View,v> { return new View(v); }`,
    );
    assert.equal((await generate(src, out)).length, 3);
    const item = readFileSync(join(out, "thing.ts"), "utf8");
    assert.match(item, /this.value = value;/);
    assert.doesNotMatch(item, /extra|return this.value/);
    const view = readFileSync(join(out, "part/entry.ts"), "utf8");
    assert.match(view, /private constructor/);
    assert.match(view, /private readonly item: borrow<Value, v>/);
    assert.match(view, /from "..\/design.js"/);
    writeFileSync(join(out, "thing.ts"), "// [lld] Keep this text.\n" + item);
    assert.deepEqual(await generate(src, out), []);
    assert.equal(readFileSync(join(out, "thing.ts"), "utf8"), "// [lld] Keep this text.\n" + item);
});
