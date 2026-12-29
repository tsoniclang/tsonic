import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { build, moduleSource, project } from "../support/project.mjs";

test("fixed enum members, scalar widths and written parameter markers", () => {
    const cwd = project({ main: "src/main.ts", targets: ["csharp"], autoImport: ["lang:defaults", "lang:attributes"] });
    execFileSync("dotnet", ["restore", "--disable-build-servers"], { cwd, timeout: 60000 });
    build(
        cwd,
        String.raw`import { attr } from "lang:attributes";
import { FileMode } from "System.IO";
import { Description } from "System.ComponentModel";

attr({ constructor: { n: Description("initial") }, save: [Description("method"), { n: Description("argument") }] });
class Cell {
    value: int32;
    constructor(n: int32) { this.value = n; }
    save(this: mut<Cell>, n: int32): void { this.value = n; }
}

function scalar(c: char): uint32 {
    switch (c) {
        case char("A"): return uint32(c.code8);
        case char("é"): return uint32(c.code16);
        default: return c.code;
    }
}

function narrow(c: char): uint32 {
    let failures: uint32 = 0;
    try { const n = c.code8; if (n > 127) return 9; }
    catch (error) { failures += 1; }
    try { const n = c.code16; if (uint32(n) !== c.code) return 9; }
    catch (error) { failures += 1; }
    return failures;
}

export function main(): void {
    let cell = new Cell(3);
    cell.save(7);
    const mode = FileMode.Create;
    if (cell.value !== 7 || mode !== FileMode.Create || mode === FileMode.Open) throw new Error("member");
    const chars: char[3] = [char("A"), char("é"), char("😀")];
    let i: uint32 = 0;
    for (const c of "Aé😀") {
        if (c !== chars[i] || c < char("A") || scalar(c) !== c.code || narrow(c) !== i) throw new Error("scalar");
        i += 1;
    }
    if (i !== 3 || chars[2].code !== 128512) throw new Error("advance");
    if (narrow(char("\u007f")) !== 0 || narrow(char("\u0080")) !== 1 || narrow(char("\uffff")) !== 1) throw new Error("width");
}
`,
    );
    const code = moduleSource(cwd);
    assert.match(code, /DescriptionAttribute\("initial"\)\] int /);
    assert.match(code, /DescriptionAttribute\("argument"\)\] int /);
    assert.doesNotMatch(code, /FileMode\.Create\(/);
    execFileSync("dotnet", ["run", "-c", "Release", "--no-restore", "--disable-build-servers"], {
        cwd,
        timeout: 60000,
    });
    const issue = build(
        cwd,
        `import { FileMode } from "System.IO";
export function main(): void { const mode = FileMode.Create(); }`,
        1,
    );
    assert.match(issue, /BODY05/);
});
