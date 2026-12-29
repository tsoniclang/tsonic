import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { generate } from "../src/generate.mjs";
import { changes } from "../src/history.mjs";
import { compareTrees } from "../src/compare.mjs";
import { compile } from "../src/compile.mjs";
import { policy, newTexts } from "../src/policy.mjs";
import { models, read, snapshot } from "../src/verify.mjs";
import { tree } from "../src/tree.mjs";

const root = resolve(import.meta.dirname, "../../..");
const scratch = join(root, "tools/design/.temp");
const source = name => join(root, "compilers", name, "src");
async function create(name, dir) {
    const paths = { name, source: source(name), design: join(dir, name, "lld") };
    const fresh = await generate(paths.source, paths.design);
    const input = read(paths);
    assert.equal(fresh.length, input.source.size + 1, name);
    return input;
}
function mutate(map, file, part, value) {
    const text = map.get(file);
    assert.ok(text.includes(part), file + " no longer contains " + part);
    return new Map(map).set(file, text.replace(part, value));
}
function report(errors, rule, file) {
    const error = errors.find(f => f.rule === rule && !f.hint && f.file === file);
    assert.ok(error?.declaration && error.problem && error.line > 0, JSON.stringify(errors.slice(0, 4)));
    console.log(rule, file + ":" + error.line, error.declaration, error.problem);
}
async function mistakes(input, base) {
    const main = "index.ts",
        id = "base/identity/id.ts",
        arena = "base/identity/arena.ts";
    const wrong = mutate(input.design, main, "design();", 'return "wrong";');
    report(await compile([{ ...base, design: tree(wrong) }]), 1, main);

    const code = mutate(input.source, main, "application: boolean", "application: int32");
    const broken = mutate(
        code,
        main,
        "export function nativeEnding",
        "/* [lld] leaked */\nexport function nativeEnding",
    );
    const missing = mutate(input.design, id, "this.position = position;", "/* kept */ this.position = position;");
    missing.delete(arena);
    const sourceTree = tree(broken);
    const differences = compareTrees(tree(missing), sourceTree);
    report(differences, 2, arena);
    report(differences, 3, main);
    report(differences, 4, id);
    report(differences, 5, main);

    const restrictions = mutate(
        input.design,
        id,
        "export class Id",
        "/** [lld] Row identity.\n * cites: absent\n * onlyFor: index.ts\n */\nexport class Id",
    );
    const hld = "| Folder | May use |\n| --- | --- |\n| . | base |\n| base | |";
    const restricted = { ...base, design: tree(restrictions), hld };
    const violations = policy([restricted]).get("shared").findings;
    const previous = tree(new Map());
    const added = newTexts(base, [{ source: previous, design: previous }]);
    report(
        added.filter(f => f.declaration === "createProject"),
        6,
        main,
    );
    report(violations, 7, id);
    report(violations, 8, arena);
    report(violations, 9, arena);
    report(changes([{ ...base, source: sourceTree }], [[base]]), 10, main);
}

test("fresh shared design compiles and compares cleanly, then all ten mutations are diagnosed", async () => {
    mkdirSync(scratch, { recursive: true });
    const dir = mkdtempSync(join(scratch, "shared-"));
    const input = await create("shared", dir);
    const [base] = models([input]);
    const result = await snapshot([base], true);
    assert.deepEqual(result.findings.filter(f => !f.hint).slice(0, 5), []);

    await mistakes(input, base);
});
test("the four writer generators preserve every public signature", async () => {
    mkdirSync(scratch, { recursive: true });
    const dir = mkdtempSync(join(scratch, "writers-"));
    for (const name of ["js", "csharp", "mojo", "rust"]) {
        const [component] = models([await create(name, dir)]);
        assert.deepEqual(compareTrees(component.design, component.source).slice(0, 5), [], name);
    }
});
test("check the checked-in shared skeleton when the design move lands", async () => {
    const design = resolve(source("shared"), "../design/lld");
    if (
        existsSync(join(design, "01-source-to-signatures.md")) &&
        !readdirSync(design, { recursive: true }).some(path => path.endsWith(".ts"))
    ) {
        return;
    }
    const [base] = models([read({ name: "shared", source: source("shared"), design })]);
    const result = await snapshot([base], true);
    assert.deepEqual(result.findings.filter(f => !f.hint).slice(0, 8), []);
    for (const f of result.findings) {
        console.log(f.file + ":" + f.line, f.declaration, f.problem);
    }
});
