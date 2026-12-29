import { read } from "../src/verify.mjs";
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

test("preserve spacing and check signatures without overwriting edited prose or bodies", async () => {
    const { spawnSync } = await import("node:child_process");
    const scratch = join(import.meta.dirname, "../.temp");
    mkdirSync(scratch, { recursive: true });
    const dir = mkdtempSync(join(scratch, "dry-"));
    const src = join(dir, "src"),
        out = join(dir, "lld");
    mkdirSync(src);
    const code =
        "export class C {\n readonly x:int32;\n\n constructor(){this.x=0;}\n}\n\n" +
        "export function get():C{return new C();}";
    writeFileSync(join(src, "value.ts"), code);
    await generate(src, out);
    const file = join(out, "value.ts"),
        text = readFileSync(file, "utf8");
    assert.match(text, /design.js";\n\nexport class/);
    assert.match(text, /int32;\n\n    constructor/);
    assert.match(text, /}\n\nexport function/);
    const revised = "// [lld] description\n" + text.replace("design();", "log();");
    writeFileSync(file, revised);
    const dry = () =>
        spawnSync(
            process.execPath,
            [join(import.meta.dirname, "../src/design.mjs"), "generate", "--check", "--component", "tiny", src, out],
            { cwd: dir, encoding: "utf8", timeout: 15000 },
        );
    assert.equal(dry().status, 0);
    writeFileSync(join(src, "value.ts"), code.replace("int32", "int64"));
    const check = dry();
    assert.equal(check.status, 1);
    assert.match(check.stderr, /value.ts.*C.x/);
    assert.equal(readFileSync(file, "utf8"), revised);
});

test("design checks and generation reject Markdown anywhere in the skeleton before writing", async () => {
    const scratch = join(import.meta.dirname, "../.temp");
    mkdirSync(scratch, { recursive: true });
    const root = mkdtempSync(join(scratch, "markdown-"));
    const source = join(root, "src"),
        design = join(root, "design/lld");
    mkdirSync(source);
    mkdirSync(join(design, "nested"), { recursive: true });
    writeFileSync(join(source, "x.ts"), "export const value = 1;");
    const name = join(design, "nested", "notes.MD");
    writeFileSync(name, "Original text");
    assert.throws(() => read({ name: "tiny", source, design }), /notes.MD:1 .*rule 2/);
    await assert.rejects(generate(source, design), /notes.MD:1 .*rule 2/);
    assert.equal(readFileSync(name, "utf8"), "Original text");
    assert.throws(() => readFileSync(join(design, "design.ts")), { code: "ENOENT" });
});
