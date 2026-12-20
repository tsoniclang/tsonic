import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ModuleKey, ProjectLimits } from "../../dist/model/project.js";
import { FileFailure, FileInput, readProject } from "../../dist/project/node.js";

test("reads files in supplied order and preserves metadata and bytes", () => {
    mkdirSync(".temp", { recursive: true });
    const directory = mkdtempSync(join(".temp", "file-adapter-"));
    const invalidPath = join(directory, "invalid.bin");
    const bomPath = join(directory, "bom.bin");
    try {
        writeFileSync(invalidPath, new Uint8Array([0xed, 0xa0, 0x80]));
        writeFileSync(bomPath, new Uint8Array([0xef, 0xbb, 0xbf, 0x61]));

        const root = new ModuleKey("app", "root");
        const limits = new ProjectLimits(2, 100, 10, 1);
        const invalidKey = new ModuleKey("pkg", "invalid");
        const bomKey = new ModuleKey("pkg", "bom");
        const files = [
            new FileInput(invalidKey, "invalid.ts", "src/invalid.ts", invalidPath),
            new FileInput(bomKey, "bom.ts", "src/bom.ts", bomPath)
        ];

        const outcome = readProject(root, files, limits);
        assert.equal(outcome.isLeft(), true);
        const project = outcome.left();
        assert.equal(project.root(), root);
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
        const limits = new ProjectLimits(3, 100, 10, 1);
        const files = [
            new FileInput(new ModuleKey("pkg", "present"), "present.ts", "src/present.ts", presentPath),
            new FileInput(new ModuleKey("pkg", "missing"), "missing.ts", "src/missing.ts", missingPath),
            new FileInput(new ModuleKey("pkg", "after"), "after.ts", "src/after.ts", join(directory, "after.txt"))
        ];

        const outcome = readProject(root, files, limits);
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
