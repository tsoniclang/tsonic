import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkSource, ModuleKey, ProjectLimits, ProjectRoot, SourceInput, SourceProject } from "@tsonic/host";
import { FileFailure, FileInput, readProject } from "../../dist/project/node.js";

test("file and memory clients see the same byte subview, coordinates and encoding refusal", () => {
    mkdirSync(".temp", { recursive: true });
    const directory = mkdtempSync(join(".temp", "file-client-"));
    const path = join(directory, "entry.ts");
    const root = new ModuleKey("app", "entry");
    const limits = new ProjectLimits(1, 39, 5, 0, 128, 0xffff_ffff);
    const file = new FileInput(root, "source", "display", path);
    const text = "//😃\r\nexport function main(): void {}";
    const buffer = Uint8Array.of(0xff, ...new TextEncoder().encode(text), 0xff);
    try {
        for (const bytes of [buffer.subarray(1, 40), buffer.subarray(0, 1)]) {
            writeFileSync(path, bytes);
            const input = new SourceInput(root, "source", "display", bytes);
            const memory = new SourceProject(ProjectRoot.application(root), [input], limits);
            const disk = readProject(ProjectRoot.application(root), [file], limits).left();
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
        const limits = new ProjectLimits(2, 100, 10, 1, 128, 0xffff_ffff);
        const invalidKey = new ModuleKey("pkg", "invalid");
        const bomKey = new ModuleKey("pkg", "bom");
        const files = [
            new FileInput(invalidKey, "invalid.ts", "src/invalid.ts", invalidPath),
            new FileInput(bomKey, "bom.ts", "src/bom.ts", bomPath)
        ];

        const outcome = readProject(ProjectRoot.application(root), files, limits);
        assert.equal(outcome.isLeft(), true);
        const project = outcome.left();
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
        const limits = new ProjectLimits(3, 100, 10, 1, 128, 0xffff_ffff);
        const files = [
            new FileInput(new ModuleKey("pkg", "present"), "present.ts", "src/present.ts", presentPath),
            new FileInput(new ModuleKey("pkg", "missing"), "missing.ts", "src/missing.ts", missingPath),
            new FileInput(new ModuleKey("pkg", "after"), "after.ts", "src/after.ts", join(directory, "after.txt"))
        ];

        const outcome = readProject(ProjectRoot.application(root), files, limits);
        assert.equal(outcome.isLeft(), false);
        const failure = outcome.right();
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
