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
