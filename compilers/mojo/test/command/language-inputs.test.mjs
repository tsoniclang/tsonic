import assert from "node:assert/strict";
import { copyFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { builtBy, placed, run } from "../support/command.mjs";

test("character defaults, order, cases, text steps, checked narrowing and finally", () => {
    const at = placed("characters", "test/command/hello", []);
    copyFileSync("test/command/characters.ts", join(at, "src/main.ts"));
    const result = builtBy(at);
    assert.equal(result.code, 0, result.errors);
});

test("the explicit language list replaces defaults, even when empty", () => {
    const at = placed("imports", "test/command/hello", []);
    writeFileSync(join(at, "src/main.ts"), 'export function main(): void { const x: char = char("a"); }\n');
    const check = autoImport => {
        writeFileSync(join(at, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["mojo"], autoImport }));
        return run(at, "check");
    };
    assert.notEqual(check([]).code, 0);
    const found = check(["lang:defaults"]);
    assert.equal(found.code, 0, found.errors);
});

test("a native file beside a declaration grants no link", () => {
    const at = placed("sibling", "test/command/hello", []);
    const path = join(at, "src");
    writeFileSync(
        join(path, "main.ts"),
        'import { marked } from "./marks";\nexport function main(): void { marked("a"); }\n',
    );
    writeFileSync(
        join(path, "marks.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }),
    { text: native({ escapes: "no" }) });
export declare function marked(text: string): string;
`,
    );
    copyFileSync("test/command/natives/src/marks.mojo", join(path, "marks.mojo"));
    const result = run(at, "check");
    assert.notEqual(result.code, 0);
    assert.match(result.errors, /MOJO_LINK.*No link for/);
});

test("an atomic word cannot contain a raw pointer", () => {
    const at = placed(
        "pointer-word",
        "test/command/hello",
        [{ tsonic: "../../libs/platform/mojo" }],
        "src/main.ts",
        () =>
            [
                'import { Word, init } from "lang:atomic";',
                'import { Pointer, freeBlock, heapAllocate } from "platform:pointers";',
                'import { unsafe } from "lang:unsafe";',
                "export function main(): void {",
                "    const at = heapAllocate<int32>(1);",
                "    const word: Word<Pointer<int32>> = init<Pointer<int32>>(at);",
                "    unsafe(() => freeBlock(at, 1));",
                "}",
            ].join("\n"),
    );
    const result = run(at, "build");
    assert.equal(result.code, 1);
    assert.match(result.errors, /MOJO_WORD .*no native atomic instruction for a raw pointer/);
});

test("a field that leaves a value living over a wait is refused before output", () => {
    const at = placed("frame-hole", "test/command/hello", [], "src/main.ts", () =>
        [
            "class Rows { rows: string[]; constructor(t: string) { this.rows = [t]; } }",
            "function size(b: owned<Rows>): uint32 { return b.rows.len(); }",
            "async function tick(): Task<void> {}",
            "class Holder {",
            "    b: Rows;",
            '    constructor() { this.b = new Rows("first"); }',
            "    async run(this: owned<Holder>, when: boolean): Task<uint32> {",
            "        let n: uint32 = 0;",
            "        if (when) { n = size(move(this.b)); }",
            '        this.b = new Rows("again");',
            "        await tick();",
            "        return n + this.b.rows.len();",
            "    }",
            "}",
            "export async function main(): Task<void> { const b = new Holder(); await move(b).run(true); }",
        ].join("\n"),
    );
    const result = run(at, "build");
    assert.equal(result.code, 1);
    assert.match(result.errors, /src\/main\.ts:9:\d+ MOJO_MOVE Mojo cannot follow a field/);
});
