import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { sources } from "../../bootstrap/sources.mjs";
import { targetGrants } from "./target-reads.mjs";
import { auditReaders, bodyReads, proofGrants } from "./body-boundary.mjs";

const root = fileURLToPath(new URL("../../../../", import.meta.url));
const targets = ["js", "csharp", "rust", "mojo"];

function production(folder) {
    const directory = resolve(root, folder);
    const files = readdirSync(directory, { recursive: true }).filter(path => /\.[cm]?[jt]sx?$/.test(path));
    assert.ok(files.length > 0, "No production sources under " + folder);
    return files.map(path => folder + "/" + path);
}

function readers() {
    const files = [
        "compilers/shared/src/index.ts",
        ...production("cli/command/src"),
        ...production("cli/launcher/src"),
    ];
    for (const target of targets) {
        const base = "compilers/" + target + "/";
        files.push(...production(base + "src"));
        for (const folder of ["reader", "command", "host"]) {
            if (existsSync(resolve(root, base + folder))) {
                files.push(...production(base + folder));
            }
        }
    }
    return auditReaders(files, root);
}

function report(issues) {
    return issues.length + " violations\n" + issues.slice(0, 15).join("\n");
}

test("every production writer uses the selected body interface and the CLI cannot read proofs", async t => {
    const results = readers();
    for (const name of [...targets, "cli", "shared"]) {
        await t.test(name, () => {
            const group = results.get(name);
            assert.ok(group?.files > 0, name + " has no inspected source files");
            const issues = group.issues.slice();
            if (targets.includes(name)) {
                for (const key of bodyReads) {
                    if (!group.reads.has(key)) {
                        issues.push("Missing typed call to " + key);
                    }
                }
            }
            assert.equal(issues.length, 0, report(issues));
        });
    }
});

test("shared does not grant proof reads or ship the former reader", () => {
    const issues = proofGrants(targetGrants());
    for (const path of sources) {
        if (path.startsWith("program/reads/")) {
            issues.push("bootstrap " + path);
        }
    }
    const folder = resolve(root, "compilers/shared/src/program/reads");
    if (existsSync(folder)) {
        issues.push(...readdirSync(folder, { recursive: true }).map(path => "program/reads/" + path));
    }
    assert.equal(issues.length, 0, report(issues));
});

function sample(text, other = []) {
    const files = new Map([["compilers/js/src/sample.ts", text], ...other]);
    return auditReaders(files, root).get("js");
}

test("aliases, exports, import types and literal dependencies cannot bring back proof inputs", () => {
    const illegal = [
        'import type { OperandSources } from "@core/bodies/operands";',
        'export type { LoopId } from "@core/storage/marks";',
        'import type { SlotId as Position } from "@core/storage/slot";',
        'export type { BlockId as Loop } from "../../shared/src/core/bodies/ways.js";',
        'type Handle=import("@core/operations/operation").OperationId;',
        'import { Verified as V } from "@core/bodies/verified";',
        'export * from "@program/reads/chain";',
        'const order = require("@program/rows/order");',
        'const steps = import("@program/reads/new-path");',
        'import type { SlotId } from "@program/rows/program";',
        'import type { Checked } from "@program/rows/leak";',
    ];
    const other = [
        [
            "compilers/shared/src/program/rows/leak.ts",
            'export type { Verified as Checked } from "../../core/bodies/verified.js";',
        ],
    ];
    for (const text of illegal) {
        assert.ok(sample(text, other).issues.length, text);
    }
    assert.deepEqual(
        proofGrants([
            ["core/operations/machine", ["MachineTarget"]],
            ["program/reads/lost", ["chain"]],
        ]),
        ["program/reads/lost"],
    );
});

test("the installed entry cannot export a private input under another name", () => {
    const files = new Map([
        ["compilers/shared/src/index.ts", 'export type { Verified as Result } from "./core/bodies/verified.js";'],
    ]);
    const result = auditReaders(files, root).get("shared");
    assert.match(result.issues.join("\n"), /public export Result/);
});

test("a typed receiver distinguishes an inferred proof read from a target-owned field", () => {
    const types = 'import type { Instance } from "@core/bodies/function";';
    for (const text of [
        "function f(row: Instance){const alias=row; return alias.code;}",
        'function f(row: Instance){return row["code"];}',
        "function f(row: Instance){const {code: saved}=row; return saved;}",
        "function f(row: Instance,key: string){return row[key];}",
    ]) {
        assert.match(sample(types + text).issues.join("\n"), /private proof access Instance/);
    }
    const local = sample("class BlockId {code=1; body() {return this.code;}} new BlockId().body();");
    assert.deepEqual(local.issues, []);
    assert.equal(local.reads.size, 0);
});

test("count only calls on the selected shared receivers", () => {
    const result = sample(
        `
        import type {Selection as Request} from "@program/targets/publication/select";
        function write(request:Request) {
            const value=request.body();
            value.statement(); value.expression(); value.binding(); value.cleanup();
        }
    `,
        [
            [
                "compilers/shared/src/program/targets/publication/select.ts",
                'import type { SelectedBody } from "../control/bodies.js"; export class Selection {body():SelectedBody {throw 1;}}',
            ],
            [
                "compilers/shared/src/program/targets/control/bodies.ts",
                "export class SelectedBody {statement(){} expression(){} binding(){} cleanup(){}}",
            ],
        ],
    );
    assert.deepEqual(result.issues, []);
    assert.deepEqual(result.reads, new Set(bodyReads));
});

const native = [
    [
        "compilers/js/src/tree/tree.ts",
        `import type {PairIndex as Addresses} from "@base/identity/pair-index";
         export class Tree {items:any; expressions:any; constants:Addresses;}
         export class Routine {statements:any;}`,
    ],
    [
        "compilers/js/src/printer/module.ts",
        `
        import type { Tree } from "../tree/tree.js";
        export function printModule(t: Tree) {
            for (const item of t.items) { write(item); }
            return "";
        }
        export function printItems(rows:any) {return rows.map(write);}
    `,
    ],
];
const nativeImports = `
    import type { Tree as Output, Routine } from "./tree/tree.js";
    import { printModule as render, printItems } from "./printer/module.js";
`;

test("only the printer can enumerate output rows", () => {
    for (const code of [
        "const alias = tree; for (const item of alias.items) visit(item);",
        "const {items: rows} = tree; visit(rows);",
        "const rows = tree.items; rows.map(visit);",
        "for(let i=0;i<tree.items.count();i++) collect(tree.items.row(i));",
        'tree["expressions"].forEach(visit);',
        "for (const row of method.statements) visit(row);",
        "inspect(tree.items);",
        "tree.items.lookup(1, 0);",
        "tree.items.insert(1, 0, 3);",
        "tree.items=[];",
        "for (let i=0; i<tree.expressions.len(); i++) inspect(tree.expressions[i]);",
        "tree.expressions[0] = replacement;",
        "tree.items = tree.items.filter(keep);",
        "tree.items = move(rows);",
    ]) {
        const source = nativeImports + "function f(tree:Output,method:Routine) {" + code + "}";
        assert.match(sample(source, native).issues.join("\n"), /output tree collection outside printer/, code);
    }
    const allowed =
        nativeImports +
        `
        function emit(t:Output, child:number) {
            const id = t.expressions.add(make(t.expressions.at(child)));
            t.items.add(make(id));
            inspect(t.expressions[child]);
            t.constants.insert(1, 0, 2);
            inspect(t.constants.lookup(1, 0));
            printItems(t.items);
            return render(t);
        }
        function other(t:{items:string[]}) {for(const s of t.items) write(s);}
    `;
    assert.deepEqual(sample(allowed, native).issues, []);
});

test("only a method of the tree itself takes complete rows", () => {
    const method = (name, body) => `export class ${name} {items:any; enter(rows:any) {${body}}}`;
    const inTree = body => sample("", [["compilers/js/src/tree/tree.ts", method("Tree", body)]]).issues;
    assert.deepEqual(inTree("this.items = move(rows);"), []);
    for (const body of [
        "this.items = move();",
        "this.items = move(rows, rows);",
        "this.items = move(rows.kept);",
        "this.items = rows;",
        "this.items = sort(rows);",
    ]) {
        assert.match(inTree(body).join("\n"), /output tree collection outside printer/, body);
    }
    for (const code of [
        "declare const tree: Output; tree.items = move(rows);",
        "function emit(this:Output, rows:any) {this.items = move(rows);}",
        "class Other {emit(this:Output, rows:any) {this.items = move(rows);}}",
    ]) {
        assert.match(
            sample(nativeImports + code, native).issues.join("\n"),
            /output tree collection outside printer/,
            code,
        );
    }
});

test("printing cannot append to the tree or patch the generated text", () => {
    const patch =
        nativeImports +
        `
        function f(t:Output) {
            const code=render(t);
            const alias=code;
            return alias.replaceAll("a","b")+render(t).replace("a","b");
        }
    `;
    const extra = [
        "compilers/js/src/printer/mutate.ts",
        `
        import type { Tree } from "../tree/tree.js";
        export function bad(t:Tree) {t.items.push(0);}
    `,
    ];
    const { issues } = sample(patch, [...native, extra]);
    assert.equal(issues.filter(s => s.includes("replacement in printed output")).length, 2);
    assert.equal(issues.filter(s => s.includes("printer mutates output tree")).length, 1);
});
