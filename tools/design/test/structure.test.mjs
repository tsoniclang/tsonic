import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { tree } from "../src/tree.mjs";
import { compare } from "../src/compare.mjs";
import { dependencies, policy } from "../src/policy.mjs";

const table = "| Folder | May use |\n| --- | --- |\n";

// Mirrors the corresponding assertions in compilers/shared/test/architecture.
test("seed 219 and modules 162-163: chapter rows and physical files agree in both directions", () => {
    const path = "core/storage/slot.ts";
    const additional = "core/storage/unlisted.ts";
    const code = new Map([[path, "export class Slot {}"]]);
    assert.deepEqual(compare(code, code), []);
    assert.deepEqual(
        compare(new Map(), code).map(f => [f.rule, f.file]),
        [[2, path]],
    );
    assert.deepEqual(
        compare(new Map([...code, [additional, ""]]), code).map(f => [f.rule, f.file]),
        [[2, additional]],
    );
});

test("structure 41: type, re-export and literal edges count, string contents do not", () => {
    const sample = [
        'import type { A } from "./a.js";',
        'export * from "../b.js";',
        'import("./c.js");',
        'const text = \`import "./d.js";\`;',
    ].join("\n");
    const model = tree(
        new Map([
            ["base/example.ts", sample],
            ["base/a.ts", "export class A {}"],
            ["b.ts", "export class B {}"],
            ["base/c.ts", ""],
            ["base/d.ts", ""],
        ]),
    );
    const rows = table + "| . | |\n| base | . |";
    assert.deepEqual(dependencies(model, rows), []);
    const across = sample.replaceAll('"./', '"../');
    const other = tree(
        new Map([
            ["base/example.ts", across],
            ["a.ts", "export class A {}"],
            ["b.ts", "export class B {}"],
            ["c.ts", ""],
            ["d.ts", ""],
        ]),
    );
    assert.deepEqual(
        dependencies(other, table + "| . | |\n| base | |").map(f => f.declaration),
        ["../a.js", "../b.js", "../c.js"],
    );
});

test("structure 47, seed 331 and modules 165: forbidden cross-layer and same-layer imports", () => {
    const hld = readFileSync(new URL("../../../compilers/shared/design/hld/modules.md", import.meta.url), "utf8");
    for (const [source, target, relative] of [
        ["syntax/tree/tree.ts", "types/rows/type-rows.ts", "../../types/rows/type-rows.js"],
        ["syntax/tree/tree.ts", "names/resolution/scopes.ts", "../../names/resolution/scopes.js"],
        ["names/resolution/scopes.ts", "types/formation/formation.ts", "../../types/formation/formation.js"],
        ["types/formation/formation.ts", "program/rows/program.ts", "../../program/rows/program.js"],
        ["core/bodies/body.ts", "project/input.ts", "../../project/input.js"],
        ["typing/calls/application.ts", "typing/choices/operands.ts", "../choices/operands.js"],
    ]) {
        const code = tree(
            new Map([
                [source, 'import type { T } from "' + relative + '";'],
                [target, "export class T {}"],
            ]),
        );
        const from = source.slice(0, source.lastIndexOf("/")),
            to = target.slice(0, target.lastIndexOf("/"));
        const rows = grants => table + "| " + from + " | " + grants + " |\n| " + to + " | |";
        assert.deepEqual(dependencies(code, rows(to)), []);
        // Other HLD rows are deliberately empty in this two-file probe.
        assert.deepEqual(
            dependencies(code, hld)
                .filter(f => f.file === source)
                .map(f => [f.rule, f.declaration]),
            [[8, relative]],
        );
        assert.deepEqual(
            dependencies(code, rows("")).map(f => [f.rule, f.file]),
            [[8, source]],
        );
    }
});

test("modules 164: an export restricted to typing/calls cannot be used by typing/choices", () => {
    const def = "typing/calls/candidates.ts",
        owner = "export function only():void{}";
    const client = 'import { only as pick } from "../calls/candidates.js"; function use(){pick();}';
    const probe = path => {
        const code = new Map([
            [def, owner],
            [path, client],
        ]);
        const design = new Map(code).set(def, "// [lld] onlyFor: typing/calls\n" + owner);
        return policy([{ name: "shared", source: tree(code), design: tree(design) }], true).get("shared").findings;
    };
    assert.deepEqual(probe("typing/calls/application.ts"), []);
    assert.deepEqual(
        probe("typing/choices/operands.ts").map(f => f.rule),
        [9],
    );
});
