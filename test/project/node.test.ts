import { isLeft, leftValue, rightValue } from "../../dist/platform/choice.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluation } from "../fixtures/consumer.ts";
import { existsSync, mkdirSync, mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Accepted, checkSource, ModuleKey, ModuleMapping, ProjectLimits, Rejected, ProjectRoot, SourceInput, SourceProject } from "@tsonic/host";
import { FileFailure, FileInput, readProject } from "../../dist/project/node.js";

test("file and memory clients see the same byte subview, coordinates and encoding refusal", () => {
    mkdirSync(".temp", { recursive: true });
    const directory = mkdtempSync(join(".temp", "file-client-"));
    const path = join(directory, "entry.ts");
    const root = new ModuleKey("app", "entry");
    const limits = new ProjectLimits(1, 39, 5, 0, 128, 0xffff_ffff, 0xffff_ffff, evaluation);
    const file = new FileInput(root, "source", "display", path);
    const text = "//😃\r\nexport function main(): void {}";
    const buffer = Uint8Array.of(0xff, ...new TextEncoder().encode(text), 0xff);
    try {
        for (const bytes of [buffer.subarray(1, 40), buffer.subarray(0, 1)]) {
            writeFileSync(path, bytes);
            const input = new SourceInput(root, "source", "display", bytes);
            const memory = new SourceProject(ProjectRoot.application(root), [input], [], limits);
            const disk = leftValue(readProject(ProjectRoot.application(root), [file], [], limits));
            for (const project of [memory, disk]) {
                const outcome = checkSource(project);
                if (bytes.length === 1) {
                    assert.equal(outcome.inputIssues().at(0).code(), "IN05");
                    continue;
                }
                const program = outcome.program();
                const unit = program.source(program.root().module()).value();
                assert.equal(unit.text(), text);
                assert.equal(unit.logicalPath(), "source");
                assert.equal(unit.diagnosticPath(), "display");
                const name = unit.node(unit.nodes().at(2)).value().span();
                assert.deepEqual([name.start(), name.end()], [22, 26]);
                assert.deepEqual([unit.lineAt(22), unit.columnAt(22)], [1, 16]);
                const block = unit.node(unit.nodes().at(4)).value().span();
                assert.deepEqual([block.start(), block.end()], [35, 37]);
            }
        }
    } finally {
        if (existsSync(path)) unlinkSync(path);
        rmdirSync(directory);
    }
});

test("reads files in supplied order and preserves metadata and bytes", () => {
    mkdirSync(".temp", { recursive: true });
    const directory = mkdtempSync(join(".temp", "file-adapter-"));
    const invalidPath = join(directory, "invalid.bin");
    const bomPath = join(directory, "bom.bin");
    try {
        writeFileSync(invalidPath, new Uint8Array([0xed, 0xa0, 0x80]));
        writeFileSync(bomPath, new Uint8Array([0xef, 0xbb, 0xbf, 0x61]));

        const root = new ModuleKey("app", "root");
        const limits = new ProjectLimits(2, 100, 10, 1, 128, 0xffff_ffff, 0xffff_ffff, evaluation);
        const invalidKey = new ModuleKey("pkg", "invalid");
        const bomKey = new ModuleKey("pkg", "bom");
        const files = [
            new FileInput(invalidKey, "invalid.ts", "src/invalid.ts", invalidPath),
            new FileInput(bomKey, "bom.ts", "src/bom.ts", bomPath)
        ];

        const outcome = readProject(ProjectRoot.application(root), files, [], limits);
        assert.equal(isLeft(outcome), true);
        const project = leftValue(outcome);
        assert.equal(project.root().isApplication(), true);
        assert.equal(project.root().keys()[0], root);
        assert.equal(project.limits(), limits);
        const inputs = project.inputs();
        assert.equal(inputs.length, 2);

        const firstInput = inputs[0];
        assert.ok(firstInput);
        assert.equal(firstInput.key(), invalidKey);
        assert.equal(firstInput.logicalPath(), "invalid.ts");
        assert.equal(firstInput.diagnosticPath(), "src/invalid.ts");
        assert.deepEqual(Array.from(firstInput.utf8()), [0xed, 0xa0, 0x80]);

        const secondInput = inputs[1];
        assert.ok(secondInput);
        assert.equal(secondInput.key(), bomKey);
        assert.equal(secondInput.logicalPath(), "bom.ts");
        assert.equal(secondInput.diagnosticPath(), "src/bom.ts");
        assert.deepEqual(Array.from(secondInput.utf8()), [0xef, 0xbb, 0xbf, 0x61]);
    } finally {
        if (existsSync(invalidPath)) unlinkSync(invalidPath);
        if (existsSync(bomPath)) unlinkSync(bomPath);
        rmdirSync(directory);
    }
});

test("returns the first missing file as a read failure", () => {
    mkdirSync(".temp", { recursive: true });
    const directory = mkdtempSync(join(".temp", "file-adapter-"));
    const presentPath = join(directory, "present.txt");
    const missingPath = join(directory, "missing.txt");
    try {
        writeFileSync(presentPath, new Uint8Array([0x61]));
        const root = new ModuleKey("app", "root");
        const limits = new ProjectLimits(3, 100, 10, 1, 128, 0xffff_ffff, 0xffff_ffff, evaluation);
        const files = [
            new FileInput(new ModuleKey("pkg", "present"), "present.ts", "src/present.ts", presentPath),
            new FileInput(new ModuleKey("pkg", "missing"), "missing.ts", "src/missing.ts", missingPath),
            new FileInput(new ModuleKey("pkg", "after"), "after.ts", "src/after.ts", join(directory, "after.txt"))
        ];

        const outcome = readProject(ProjectRoot.application(root), files, [], limits);
        assert.equal(isLeft(outcome), false);
        const failure = rightValue(outcome);
        assert.ok(failure instanceof FileFailure);
        assert.equal(failure.index(), 1);
        assert.equal(failure.path(), missingPath);
        assert.equal(failure.operation(), "read");
        assert.equal(failure.code(), "ENOENT");
    } finally {
        if (existsSync(presentPath)) unlinkSync(presentPath);
        rmdirSync(directory);
    }
});

test("file locations cannot supply, prefer or override a logical dependency", () => {
    mkdirSync(".temp", { recursive: true });
    const folder = mkdtempSync(join(".temp", "file-modules-"));
    const application = new ModuleKey("app", "start");
    const dependency = new ModuleKey("app", "forward");
    const selected = new ModuleKey("lib", "actual");
    const peer = new ModuleKey("app", "ambiguous");
    const items: [ModuleKey, string, string, string][] = [
        [application, "src/main.ts", "start.ts", 'export { main } from "./next.js";'],
        [dependency, "src/next.ts", "different.bin", 'export { run as main } from "runtime";'],
        [selected, "lib.ts", "other.bin", "export function run(): void {}"],
        [peer, "src/next.ts", "next.ts", "export function main(): boolean { return true; }"],
    ];
    const files: FileInput[] = [];
    const entries: SourceInput[] = [];
    const root = ProjectRoot.application(application);
    const mappings = [new ModuleMapping("app", "runtime", selected)];
    const caps = new ProjectLimits(4, 2048, 2048, 20, 128, 2048, 0xffff_ffff, evaluation);
    try {
        for (const [key, logical, physical, text] of items) {
            const path = join(folder, physical);
            writeFileSync(path, text);
            files.push(new FileInput(key, logical, physical, path));
            entries.push(new SourceInput(key, logical, physical, new TextEncoder().encode(text)));
        }
        for (const count of [1, 3, 4]) {
            const routes = count === 1 ? [] : mappings;
            const disk = leftValue(readProject(root, files.slice(0, count), routes, caps));
            const memory = new SourceProject(root, entries.slice(0, count), routes, caps);
            for (const project of [disk, memory]) {
                const result = checkSource(project);
                if (count !== 3) {
                    assert.equal(result.kind(), Rejected);
                    assert.equal(result.diagnostics().at(0).code(), count === 1 ? "LINK01" : "LINK02");
                    assert.equal(result.diagnostics().at(0).diagnosticPath(), "start.ts");
                    continue;
                }
                assert.equal(result.kind(), Accepted);
                const program = result.program();
                const entry = program.entry(program.root().entry()).value();
                const definition = program.declaration(entry.declaration()).value();
                assert.equal(program.source(definition.module()).value().key().compare(selected), 0);
            }
        }
    } finally {
        for (const file of files) unlinkSync(file.physicalPath());
        rmdirSync(folder);
    }
});

test("the file adapter preserves explicit prelude choice and uses the same compiler declarations", () => {
    mkdirSync(".temp", { recursive: true });
    const directory = mkdtempSync(join(".temp", "prelude-"));
    const path = join(directory, "app.src");
    const root = new ModuleKey("app", "entry");
    const limits = new ProjectLimits(1, 512, 256, 16, 128, 2000, 0xffff_ffff, evaluation);
    const file = new FileInput(root, "index.ts", "entry.ts", path);
    const text = "function id(x:int32):int32 {return x;} export function main():void {}";
    try {
        writeFileSync(path, text);
        const stored = (enabled: boolean) => leftValue(readProject(ProjectRoot.application(root), [file], [], limits, enabled));
        assert.equal(checkSource(stored(true)).kind(), Accepted);
        assert.equal(checkSource(stored(false)).diagnostics().at(0).code(), "BIND02");
        writeFileSync(path, 'import { int32 } from "tsonic/core";' + text);
        assert.equal(checkSource(stored(false)).kind(), Accepted);
    } finally {
        if (existsSync(path)) unlinkSync(path);
        rmdirSync(directory);
    }
});

test("disk and memory agree on normalized paths and package-local bindings in both input orders", () => {
    mkdirSync(".temp", { recursive: true });
    const folder = mkdtempSync(join(".temp", "inventory-"));
    const root = new ModuleKey("app", "root");
    const point = new ModuleKey("app", "point");
    const plugin = new ModuleKey("plugin", "entry");
    const first = new ModuleKey("first", "item");
    const second = new ModuleKey("second", "item");
    const rows: [ModuleKey, string, string][] = [
        [root, "main.ts", `import { f } from "./point.js";
import { f as again } from "./geometry/../point.js";
import { Item } from "data";
import { type Value } from "plugin";
function convert(x: Item): Value { return true; }
export function main(): void { f(); again(); }`],
        [point, "point.ts", "export function f(): void {}"],
        [plugin, "index.ts", 'export type { Item as Value } from "data";'],
        [first, "item.ts", "export type Item = string;"],
        [second, "item.ts", "export type Item = boolean;"],
    ];
    const routes = [new ModuleMapping("app", "plugin", plugin), new ModuleMapping("app", "data", first),
        new ModuleMapping("plugin", "data", second)];
    const files: FileInput[] = [];
    const inputs: SourceInput[] = [];
    for (const [key, logical, text] of rows) {
        const display = key.packageInstance() + "/" + logical;
        const path = join(folder, key.packageInstance() + "-" + key.module() + ".ts");
        writeFileSync(path, text);
        files.push(new FileInput(key, logical, display, path));
        inputs.push(new SourceInput(key, logical, display, new TextEncoder().encode(text)));
    }
    const caps = new ProjectLimits(5, 4096, 2048, 20, 128, 100000, 100, evaluation);
    const app = ProjectRoot.application(root);
    for (const reverse of [false, true]) {
        if (reverse) {
            routes.reverse();
            files.reverse();
            inputs.reverse();
        }
        const disk = leftValue(readProject(app, files, routes, caps));
        const memory = new SourceProject(app, inputs, routes, caps);
        for (const project of [disk, memory]) {
            const program = checkSource(project).program();
            const unit = program.source(program.root().module()).value();
            const imports = unit.node(unit.root()).value().children();
            const link = (index: number) => program.link(unit.node(imports.at(index)).value().children().at(0)).value();
            assert.equal(link(1).valueAt(0).same(link(0).valueAt(0)), true);
            const local = link(2).typeDeclaration();
            const foreign = link(3).typeDeclaration();
            if (local === null || foreign === null) assert.fail("Missing import");
            assert.equal(local.same(foreign), false);
            const owner = (ref: typeof local) => program.source(program.declaration(ref).value().module()).value().key();
            assert.equal(owner(foreign).compare(second), 0);
            assert.equal(owner(local).compare(first), 0);
        }
    }
});
