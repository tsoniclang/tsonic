import { isLeft, leftValue } from "../../dist/platform/choice.js";
import assert from "node:assert/strict";
import { evaluation } from "../fixtures/consumer.ts";
import { test } from "node:test";
import { selectRoots } from "../../dist/binding/modules.js";
import { Problems } from "../../dist/model/admission.js";
import { ModuleKey, ProjectLimits } from "../../dist/model/project.js";
import { ProjectRoot, SourceInput, SourceProject } from "../../dist/project/input-data.js";
import { admit } from "../../dist/project/input.js";

const encoder = new TextEncoder();
const validBytes = encoder.encode("export function main(): void {}");
const invalidBytes = encoder.encode("export function main( {");
const keys = [
    new ModuleKey("a", "bc"),
    new ModuleKey("ab", "c"),
    new ModuleKey("b", "entry"),
    new ModuleKey("b", "z"),
    new ModuleKey("c", "entry"),
];
const emptyInputs: SourceInput[] = [];
const inputs = keys.map((key, position) => new SourceInput(key, `module-${position}.ts`, "module.ts",
    position === 2 ? invalidBytes : validBytes, null)).reverse();
const limits = new ProjectLimits(5, 4096, 100, 16, 128, 0xffff_ffff, 0xffff_ffff, evaluation);

function admitProject(root: ModuleKey, entries: SourceInput[], problems: Problems) {
    const admitted = admit(new SourceProject(ProjectRoot.application(root), entries, [], limits, true), problems);
    if (admitted === null) assert.fail("expected admitted project");
    return admitted;
}

test("selectRoots selects equal keys at first, middle and last", () => {
    const selections = [
        { request: new ModuleKey("a", "bc"), expected: 0 },
        { request: new ModuleKey("b", "entry"), expected: 2 },
        { request: new ModuleKey("c", "entry"), expected: 4 },
    ];
    for (const selection of selections) {
        const problems = new Problems();
        const admitted = admitProject(selection.request, inputs, problems);
        const selected = selectRoots(admitted, problems);
        if (selected === null) assert.fail("expected selected module");
        assert.equal(selected.count(), admitted.count());
        for (let position = 0; position < selected.count(); position += 1) {
            assert.equal(selected.at(position), position === selection.expected ? 1 : 0);
        }
        assert.equal(admitted.keyAt(selection.expected).compare(selection.request), 0);
    }
});

test("selectRoots reports missing roots as IN06", () => {
    const missingCases = [
        { request: new ModuleKey("b", "entry"), entries: emptyInputs },
        { request: new ModuleKey("a", "z"), entries: inputs },
        { request: new ModuleKey("a", "aa"), entries: inputs },
        { request: new ModuleKey("d", "entry"), entries: inputs },
    ];
    for (const missing of missingCases) {
        const problems = new Problems();
        const admitted = admitProject(missing.request, missing.entries, problems);
        assert.equal(selectRoots(admitted, problems), null);
        const choice = problems.issue();
        assert.equal(isLeft(choice), true);
        const issue = leftValue(choice);
        assert.equal(issue.code(), "IN06");
        assert.equal(issue.key()?.compare(missing.request), 0);
    }
});

test("selectRoots preserves stopped issue on reuse", () => {
    const valid = admitProject(new ModuleKey("b", "entry"), inputs, new Problems());
    const stoppedProblems = new Problems();
    const missing = admitProject(new ModuleKey("a", "z"), inputs, stoppedProblems);
    assert.equal(selectRoots(missing, stoppedProblems), null);
    assert.equal(stoppedProblems.stopped(), true);
    assert.equal(selectRoots(valid, stoppedProblems), null);
    const failure = stoppedProblems.issue();
    assert.equal(isLeft(failure), true);
    const issue = leftValue(failure);
    assert.equal(issue.code(), "IN06");
    assert.equal(issue.key()?.compare(new ModuleKey("a", "z")), 0);
});
