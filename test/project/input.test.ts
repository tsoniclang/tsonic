import { isLeft, leftValue, rightValue } from "../../dist/platform/choice.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluation } from "../fixtures/consumer.ts";
import { admit } from "../../dist/project/input.js";
import { Problems } from "../../dist/model/admission.js";
import { ModuleKey, ProjectLimits } from "../../dist/model/project.js";
import { ProjectRoot, SourceInput, SourceProject } from "../../dist/project/input-data.js";
import { ModuleId } from "../../dist/model/ids.js";
const encoder = new TextEncoder();
const moduleKey = (packageInstance: string, module: string): ModuleKey => new ModuleKey(packageInstance, module);
const input = (key: ModuleKey, logicalPath: string, value: string | Uint8Array): SourceInput => new SourceInput(key, logicalPath, logicalPath, typeof value === "string" ? encoder.encode(value) : value, null);
const project = (root: ModuleKey, inputs: readonly SourceInput[], modules: number, byteCap: number): SourceProject => new SourceProject(ProjectRoot.application(root), inputs, [], new ProjectLimits(modules, byteCap, 0, 0, 128, 0xffff_ffff, 0xffff_ffff, evaluation), true);

function reject(source: SourceProject, problems: Problems): void {
    assert.equal(admit(source, problems) === null, true);
    assert.equal(problems.stopped(), true);
}

function accept(source: SourceProject) {
    const result = admit(source, new Problems());
    if (result === null) throw new Error("admission failed");
    return result;
}

function inputIssue(problems: Problems) {
    const choice = problems.issue();
    assert.equal(isLeft(choice), true);
    return leftValue(choice);
}

function duplicateRejected(source: SourceProject, byteCap: number, key: ModuleKey): void {
    const problems = new Problems();
    reject(source, problems);
    const issue = inputIssue(problems);
    assert.equal(issue.code(), "IN04");
    assert.equal(problems.remainingBytes(), byteCap);
    assert.equal(issue.key()?.compare(key), 0);
}

test("module cap rejects before reading rows", () => {
    const root = moduleKey("app", "root");
    class Unread extends Array<SourceInput> {
        get 0(): SourceInput { throw new Error("row read before admission"); }
    }
    const rows = new Unread(1);
    const problems = new Problems();
    reject(project(root, rows, 0, 10), problems);
    assert.equal(isLeft(problems.issue()), false);
});

test("duplicate keys precede byte decoding in canonical order", () => {
    const root = moduleKey("app", "root");
    const duplicate = moduleKey("app", "entry");
    duplicateRejected(project(root, [
        new SourceInput(duplicate, "a.ts", "a.ts", Uint8Array.of(0xff), null),
        input(duplicate, "b.ts", "ok")
    ], 2, 5), 5, duplicate);
    const mergeKey = moduleKey("app", "dup");
    const rows = [
        input(mergeKey, "first.ts", "x"), input(moduleKey("b", "one"), "b.ts", "x"),
        input(moduleKey("b", "one"), "c.ts", "x"), input(mergeKey, "last.ts", "x")
    ];
    for (const order of [rows, [...rows].reverse()]) duplicateRejected(project(root, order, 4, 20), 20, mergeKey);
});

test("malformed key is reported before malformed paths", () => {
    const root = moduleKey("app", "root");
    const keyProblems = new Problems();
    reject(project(root, [new SourceInput(new ModuleKey("", "entry"), "", "", encoder.encode("x"), null)], 1, 5), keyProblems);
    const keyIssue = inputIssue(keyProblems);
    assert.equal(keyIssue.code(), "IN03");
    assert.equal(keyIssue.field(), "key");
    const pathProblems = new Problems();
    reject(project(root, [new SourceInput(moduleKey("app", "entry"), "", "entry.ts", encoder.encode("x"), null)], 1, 5), pathProblems);
    assert.equal(inputIssue(pathProblems).field(), "logicalPath");
});

test("invalid UTF8 after ample bytes and after a byte cut", () => {
    const root = moduleKey("app", "b");
    const rows = [input(moduleKey("app", "a"), "a.ts", "ok"),
        new SourceInput(root, "b.ts", "b.ts", Uint8Array.of(0xff), null)];
    const ample = new Problems();
    reject(project(root, rows, 2, 10), ample);
    assert.equal(inputIssue(ample).code(), "IN05");
    assert.equal(ample.remainingBytes(), 7);
    const cut = new Problems();
    reject(project(root, rows, 2, 1), cut);
    assert.equal(cut.stopped(), true);
    assert.equal(cut.remainingBytes(), 1);
    reject(project(root, rows, 2, 10), cut);
    const refusal = cut.issue();
    assert.equal(isLeft(refusal), false);
    const first = rightValue(refusal);
    assert.equal(first.site().key()?.module(), "a");
    assert.equal(first.used(), 0);
    assert.equal(first.requested(), 2);
    assert.equal(cut.remainingBytes(), 1);
});

test("subview preserves exact text after buffer overwrite", () => {
    const root = moduleKey("app", "entry");
    const content = "α\r\n\0z";
    const encoded = encoder.encode(content);
    const backing = new Uint8Array(encoded.length + 4);
    backing.fill(0x7e);
    backing.set(encoded, 2);
    const admitted = accept(project(root, [new SourceInput(root, "src/entry.ts", "entry.ts", backing.subarray(2, 2 + encoded.length), null)], 1, 100));
    backing.fill(0x20);
    const stored = admitted.unit(new ModuleId(0));
    assert.equal(stored.key().compare(root), 0);
    assert.equal(stored.logicalPath(), "src/entry.ts");
    assert.equal(stored.text().content(), content);
});

test("colliding concatenations retain canonical key order", () => {
    const first = moduleKey("a", "bc");
    const second = moduleKey("ab", "c");
    const admitted = accept(project(first, [input(second, "second.ts", "x"), input(first, "first.ts", "x")], 2, 20));
    assert.equal(admitted.count(), 2);
    assert.equal(admitted.rootAt(0).compare(first), 0);
    const zero = admitted.keyAt(0), one = admitted.keyAt(1);
    assert.equal(zero.compare(first), 0);
    assert.equal(one.compare(second), 0);
});
