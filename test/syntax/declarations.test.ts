import { formBlock, formIf, formInterface, formRequirement, formTrueLiteral, formVoidType } from "../../dist/syntax/forms.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseModule } from "../../dist/syntax/declarations.js";
import { reportsFor, syntaxFor, unitOf } from "../fixtures/unit.ts";

function parsed(text: string, nodes = 0xffffffff, diagnostics = 0xffffffff) {
    const unit = unitOf(text);
    const reports = reportsFor(unit, nodes, diagnostics);
    const parsedFile = parseModule(unit, reports);
    if (parsedFile === null) assert.fail("expected syntax");
    const syntax = syntaxFor(parsedFile);
    return { reports, syntax };
}

function refused(text: string, nodes: number, diagnostics = 0xffffffff) {
    const unit = unitOf(text);
    const reports = reportsFor(unit, nodes, diagnostics);
    assert.equal(parseModule(unit, reports) === null, true);
    return reports;
}

function only(reports: ReturnType<typeof reportsFor>, syntax: ReturnType<typeof syntaxFor>) {
    const diagnostics = reports.rejection(syntax);
    assert.equal(diagnostics.count(), 1);
    return diagnostics.at(0);
}

function sameSpan(span: { start(): number; end(): number }, start: number, end: number) {
    assert.equal(span.start(), start);
    assert.equal(span.end(), end);
}

function single(text: string, code: string, start: number, end: number, nodes = 0xffffffff, diagnostics = 0xffffffff) {
    const { reports, syntax } = parsed(text, nodes, diagnostics);
    const diagnostic = only(reports, syntax);
    assert.equal(diagnostic.code(), code);
    sameSpan(diagnostic.span(), start, end);
    assert.equal(syntax.file(0).parsed.complete(), false);
    return { diagnostic, reports, syntax };
}

test("reports malformed signature delimiters", () => {
    const { diagnostic: colon } = single("//😃\r\n" + "export function main(: void {}", "SYN03", 27, 28);
    assert.deepEqual([colon.expected(), colon.actual(), colon.line(), colon.column()], ["RParen", "Colon", 1, 21]);
    const { diagnostic: semicolon } = single("export function main(): void;", "SYN04", 28, 29);
    assert.equal(semicolon.related().count(), 1);
    sameSpan(semicolon.related().at(0).span(), 16, 20);
    const { diagnostic: atEnd } = single("export function main(): void", "SYN04", 28, 28);
    assert.equal(atEnd.related().count(), 1);
    sameSpan(atEnd.related().at(0).span(), 16, 20);
    const { diagnostic: brace, syntax: incomplete } = single("export function main(): void {", "SYN03", 30, 30);
    assert.equal(brace.expected(), "RBrace");
    assert.equal(incomplete.childCount(incomplete.file(0).root()), 0);
    single("export function main(): void {} /*", "SYN01", 32, 34);
    single("export function main(): void {}\0", "SYN02", 31, 32);
});

test("reports reserved names and statement bodies", () => {
    const { diagnostic: reserved } = single("export function var(): void {}", "SYN05", 16, 19);
    assert.equal(reserved.spelling(), "var");
    const { syntax: body } = single("export function main(): void { switch; }", "SYN06", 31, 37);
    assert.equal(body.childCount(body.file(0).root()), 0);
});

test("recovers missing bodies and keeps the last function", () => {
    const { reports, syntax } = parsed("function a(): void; function b(): void; export function main(): void {}");
    const diagnostics = reports.rejection(syntax);
    assert.equal(diagnostics.count(), 2);
    assert.equal(diagnostics.at(0).code(), "SYN04");
    sameSpan(diagnostics.at(0).span(), 18, 19);
    assert.equal(diagnostics.at(0).related().count(), 1);
    sameSpan(diagnostics.at(0).related().at(0).span(), 9, 10);
    assert.equal(diagnostics.at(1).code(), "SYN04");
    sameSpan(diagnostics.at(1).span(), 38, 39);
    assert.equal(diagnostics.at(1).related().count(), 1);
    sameSpan(diagnostics.at(1).related().at(0).span(), 29, 30);
    assert.equal(syntax.file(0).parsed.complete(), false);
    assert.equal(syntax.childCount(syntax.file(0).root()), 1);
    sameSpan(syntax.span(syntax.child(syntax.file(0).root(), 0)), 40, 71);
});

test("rejects unsupported suffixes and parameter forms", () => {
    single("export function main(): void {}@", "SYN03", 32, 32);
    single("export function ma\\u0069n<T(): void {}", "SYN03", 27, 28);
    single("export function main(x?: boolean): void {}", "SYN03", 22, 23);
    single("export function main(): void {}return;", "SYN06", 31, 37);
});

test("refuses every node budget below the module and function group", () => {
    const zero = refused("export function main(): void {}", 0, 0);
    assert.deepEqual([zero.nodeCount(), zero.errorCount(), zero.stopped()], [0, 0, true]);
    for (const nodes of [1, 2, 3, 4]) {
        const reports = refused("export function main(): void {}", nodes, 0);
        assert.equal(reports.nodeCount(), 1);
        assert.equal(reports.stopped(), true);
    }
    const exact = parsed("export function main(): void {}", 5, 0);
    assert.equal(exact.syntax.file(0).parsed.complete(), true);
    assert.equal(exact.syntax.count(), 5);
});

test("refuses nodes before scanning the trailing comment", () => {
    const text = "export function main(): void {} /*";
    const blocked = refused(text, 4, 0);
    assert.deepEqual([blocked.nodeCount(), blocked.errorCount()], [1, 0]);
    const issue = blocked.limit();
    assert.equal(issue.dimension(), "nodes");
    assert.equal(issue.site().operation(), "function");
    const denied = refused(text, 5, 0);
    assert.deepEqual([denied.nodeCount(), denied.errorCount()], [5, 0]);
    assert.equal(denied.limit().site().operation(), "SYN01");
    const { reports } = single(text, "SYN01", 32, 34, 5, 1);
    assert.equal(reports.nodeCount(), 5);
});

test("cuts the second sibling when the node budget is one short", () => {
    const text = "function helper(): void {}\nexport function main(): void {}";
    const blocked = refused(text, 8);
    assert.deepEqual([blocked.nodeCount(), blocked.errorCount()], [5, 0]);
    const { syntax } = parsed(text, 9);
    assert.equal(syntax.file(0).parsed.complete(), true);
    assert.equal(syntax.count(), 9);
    assert.equal(syntax.childCount(syntax.file(0).root()), 2);
    sameSpan(syntax.span(syntax.child(syntax.file(0).root(), 0)), 0, 26);
    sameSpan(syntax.span(syntax.child(syntax.file(0).root(), 1)), 27, 58);
});

test("a statement selection preserves the real condition, consequent extent and else-if boundary", () => {
    const text = "function run():void{if (true) { return; } else if (false) return; return;}";
    const { syntax, reports } = parsed(text);
    assert.equal(reports.errorCount(), 0);
    const body = syntax.body(syntax.definition(0));
    assert.equal(syntax.childCount(body), 2);
    const branch = syntax.child(body, 0);
    const then = syntax.child(branch, 1);
    const alternative = syntax.child(branch, 2);
    assert.equal(syntax.kind(branch), formIf);
    assert.equal(syntax.kind(syntax.child(branch, 0)), formTrueLiteral);
    assert.equal(syntax.kind(then), formBlock);
    assert.equal(syntax.kind(alternative), formIf);
    assert.equal(syntax.childCount(alternative), 2);
    assert.equal(syntax.subtreeEnd(then), alternative.index());
    assert.equal(syntax.subtreeEnd(branch), syntax.child(body, 1).index());
    sameSpan(syntax.span(branch), text.indexOf("if ("), text.lastIndexOf(" return;"));
    sameSpan(syntax.span(alternative), text.lastIndexOf("if ("), text.lastIndexOf(" return;"));
    assert.equal(refused(text, syntax.count() - 1).limit().dimension(), "nodes");
    assert.equal(parsed(text, syntax.count()).syntax.count(), syntax.count());
});

test("a missing conditional arm reports a missing statement and recovery reaches the next declaration", () => {
    const prefix = "function f():void{if(true)return;else";
    const text = prefix + "} function next():void{}";
    const { syntax, diagnostic } = single(text, "SYN03", prefix.length, prefix.length + 1);
    assert.equal(diagnostic.expected(), "Statement");
    assert.equal(diagnostic.actual(), "RBrace");
    assert.equal(diagnostic.production(), null);
    assert.equal(syntax.definitionCount(), 1);
    assert.equal(syntax.spelling(syntax.definitionName(syntax.definition(0))), "next");
});

test("interface requirements stop at the result, not a fabricated method body", () => {
    const text = "export interface Scale<T>{step(this:mut<this>,input:T):T;\nreset():void}";
    const { syntax, reports } = parsed(text);
    assert.equal(reports.errorCount(), 0);
    assert.equal(syntax.definitionCount(), 3);
    const contract = syntax.definition(0);
    const step = syntax.definition(1);
    const reset = syntax.definition(2);
    assert.equal(syntax.kind(contract), formInterface);
    assert.equal(syntax.isExported(contract), true);
    assert.equal(syntax.kind(step), formRequirement);
    assert.equal(syntax.definitionEnd(0), step.index());
    assert.equal(syntax.containingDeclaration(2), 0);
    assert.equal(syntax.definitionEnd(1), reset.index());
    assert.equal(syntax.receiver(step)?.index(), syntax.child(step, 1).index());
    assert.equal(syntax.parameterCount(step), 1);
    assert.equal(syntax.receiver(reset), null);
    assert.equal(syntax.parameterCount(reset), 0);
    assert.equal(syntax.kind(syntax.result(reset)), formVoidType);
    assert.throws(() => syntax.body(step));
    sameSpan(syntax.span(step), text.indexOf("step"), text.indexOf(";") + 1);
    sameSpan(syntax.span(reset), text.indexOf("reset"), text.lastIndexOf("}"));
    const count = syntax.count();
    assert.equal(parsed(text, count).syntax.count(), count);
    for (let nodes = 0; nodes < count; nodes += 1) assert.equal(refused(text, nodes).stopped(), true);
});

test("a malformed requirement cannot swallow the next module declaration", () => {
    for (const invalid of ["read():void {}", "size:int32;", "static read():void;", "read():void second():void;"]) {
        const text = "interface Invalid{" + invalid + "}interface Valid{}";
        const { syntax, reports } = parsed(text);
        assert.equal(reports.errorCount(), 1, text);
        assert.equal(syntax.file(0).parsed.complete(), false);
        assert.equal(syntax.definitionCount(), 1);
        assert.equal(syntax.spelling(syntax.definitionName(syntax.definition(0))), "Valid");
    }
});
