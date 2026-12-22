import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Invalid, Limited, Rejected, ModuleKey, ProjectRoot, SourceInput, SourceProject,
    ProjectLimits, checkSource, type InputCode, type Outcome } from "../reader/client.mjs";
import { evaluation, check, generous, good, root, source } from "../fixtures/consumer.ts";

function problem(outcome: Outcome, code: InputCode, field: string) {
    assert.equal(outcome.kind(), Invalid);
    assert.throws(() => outcome.program(), /Expected left arm/);
    const list = outcome.inputIssues();
    assert.equal(list.count(), 1);
    assert.throws(() => list.at(1), RangeError);
    const issue = list.at(0);
    assert.equal(issue.code(), code);
    assert.equal(issue.field(), field);
    return issue;
}

test("canonical composite keys identify the only root, independently of path and input order", () => {
    const pairs: [ModuleKey, ModuleKey][] = [
        [new ModuleKey("vendor", "entry"), root()],
        [new ModuleKey("ab", "c"), new ModuleKey("a", "bc")],
    ];
    for (const [foreign, selected] of pairs) {
        const first = source("function main(): void {}", foreign);
        const second = source(good, selected);
        for (const rows of [[first, second], [second, first]]) {
            const copy = new ModuleKey(selected.packageInstance(), selected.module());
            const program = checkSource(new SourceProject(ProjectRoot.application(copy), rows, [], generous)).program();
            assert.equal(program.modules().count(), 1);
            const unit = program.source(program.root().module()).value();
            assert.equal(unit.key().compare(copy), 0);
            assert.equal(unit.text(), good);
            assert.equal(unit.logicalPath(), "entry.ts");
            assert.equal(unit.diagnosticPath(), "src/entry.ts");
            const rejection = checkSource(new SourceProject(ProjectRoot.application(foreign), rows, [], generous));
            assert.equal(rejection.kind(), Rejected);
            const issues = rejection.diagnostics();
            assert.equal(issues.count(), 1);
            assert.equal(issues.at(0).key().compare(foreign), 0);
            assert.equal(issues.at(0).code(), "ENTRY01");
        }
        const syntaxError = source("/*", foreign);
        const rows = [second, syntaxError];
        assert.equal(checkSource(new SourceProject(ProjectRoot.application(selected), rows, [], generous)).kind(), Accepted);
        const rejected = checkSource(new SourceProject(ProjectRoot.application(foreign), rows, [], generous));
        assert.equal(rejected.diagnostics().at(0).code(), "SYN01");
    }
});

test("inventory denial precedes decoding, which precedes root lookup and syntax", () => {
    const malformed = new SourceInput(root(), "bad", "bad.ts", Uint8Array.of(0xed, 0xa0, 0x80));
    for (const second of [source(good), source("different"), malformed]) {
        const project = new SourceProject(ProjectRoot.application(root()), [source(good), second], [], generous);
        assert.equal(problem(checkSource(project), "IN04", "key").key()?.compare(root()), 0);
    }
    const other = new ModuleKey("pkg", "entry");
    for (const rows of [[], [source("/*", other)]]) {
        const issue = problem(checkSource(new SourceProject(ProjectRoot.application(root()), rows, [], generous)), "IN06", "root");
        assert.equal(issue.key()?.compare(root()), 0);
    }
    for (const selected of [root(), other]) {
        const project = new SourceProject(ProjectRoot.application(selected), [source(good, other), malformed], [], generous);
        const issue = problem(checkSource(project), "IN05", "utf8");
        assert.equal(issue.diagnosticPath(), "bad.ts");
        assert.equal(issue.key()?.compare(root()), 0);
    }
    const text = "//\ufffd\n" + good;
    const program = check(text).program();
    assert.equal(program.source(program.root().module()).value().text(), text);
});

test("rechecking mutated buffers and inventory does not rewrite a previous source", () => {
    const text = "// 🪶\r\n" + good;
    const contents = new TextEncoder().encode(text);
    const rows = [new SourceInput(root(), "a", "a.ts", contents)];
    const project = new SourceProject(ProjectRoot.application(root()), rows, [], generous);
    const program = checkSource(project).program();
    const unit = program.source(program.root().module()).value();
    contents.fill(0xff);
    problem(checkSource(project), "IN05", "utf8");
    rows.length = 0;
    problem(checkSource(project), "IN06", "root");
    assert.equal(unit.text(), text);
    assert.equal(unit.lineAt(7), 1);
    assert.equal(unit.columnAt(7), 0);
    assert.equal(unit.columnAt(38), 31);
    for (const offset of [39, -1, 0.25, NaN, Infinity]) {
        assert.equal(unit.lineAt(offset), null);
        assert.equal(unit.columnAt(offset), null);
    }
    assert.equal(unit.node(unit.nodes().at(2)).value().name(), "main");
});

test("outcomes do not expose partial programs or other failure channels", () => {
    const outcomes = [check(good), check(""), checkSource(new SourceProject(ProjectRoot.application(root()), [], [], generous)),
        check(good, new ProjectLimits(0, 0, 0, 0, 128, 0xffff_ffff, 0xffff_ffff, evaluation))];
    assert.deepEqual(outcomes.map(result => result.kind()), [Accepted, Rejected, Invalid, Limited]);
    for (const result of outcomes) {
        if (result.kind() !== Accepted) assert.throws(() => result.program(), /Expected left arm/);
        if (result.kind() !== Rejected) assert.throws(() => result.diagnostics(), /Expected (left|right) arm/);
        if (result.kind() !== Invalid) assert.throws(() => result.inputIssues(), /Expected (left|right) arm/);
        if (result.kind() !== Limited) assert.throws(() => result.limit(), /Expected right arm/);
    }
});
