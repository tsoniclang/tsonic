import assert from "node:assert/strict";
import { test } from "node:test";
import { Rejected, type SourceCode, type Span } from "../reader/client.mjs";
import { check, good, root, wrongResult } from "../fixtures/consumer.ts";

function range(span: Span) {
    return [span.start(), span.end()];
}

type ExpectedIssue = [code: SourceCode, start: number, end: number, ...related: [number, number][]];

function rejection(text: string, ...expected: ExpectedIssue[]) {
    const outcome = check(text);
    assert.equal(outcome.kind(), Rejected, text);
    assert.throws(() => outcome.program(), /Expected left arm/);
    const issues = outcome.diagnostics();
    const actual = Array.from({ length: issues.count() }, (_, index) => {
        const issue = issues.at(index);
        assert.equal(issue.key().compare(root()), 0);
        assert.equal(issue.diagnosticPath(), "src/entry.ts");
        const related = issue.related();
        const spans = Array.from({ length: related.count() }, (_, position) => {
            const site = related.at(position);
            assert.equal(site.key().compare(root()), 0);
            assert.equal(site.diagnosticPath(), "src/entry.ts");
            return range(site.span());
        });
        return [issue.code(), ...range(issue.span()), ...spans];
    });
    assert.deepEqual(actual, expected, text);
    return issues;
}

test("a valid prefix or damaged body never supplies an empty executable entry", () => {
    const issue = rejection("//😃\r\nexport function main(: void {}", ["SYN03", 27, 28]).at(0);
    assert.deepEqual([issue.line(), issue.column(), issue.expected(), issue.actual()], [1, 21, "RParen", "Colon"]);
    rejection("export function main(): void;", ["SYN04", 28, 29, [16, 20]]);
    rejection("export function main(): void", ["SYN04", 28, 28, [16, 20]]);
    rejection("export function main(): void {", ["SYN03", 30, 30]);
    rejection(good + " /*", ["SYN01", 32, 34]);
    rejection(good + "\0", ["SYN02", 31, 32]);
    rejection("function a(): void; function b(): void; " + good,
        ["SYN04", 18, 19, [9, 10]], ["SYN04", 38, 39, [29, 30]]);
    rejection("export function boolean(): void {}", ["ENTRY01", 34, 34]);
    for (const word of ["var", "function", "export"]) {
        const name = rejection("export function " + word + "(): void {}", ["SYN05", 16, 16 + word.length]).at(0);
        assert.equal(name.spelling(), word);
    }
    assert.equal(rejection("export function main(): void { switch; }", ["SYN06", 31, 37]).at(0).production(), "Block");
    rejection("export function ma\\u{30}: void {}", ["SYN03", 24, 25]);
    rejection("export function main(x: boolean): void {}", ["ENTRY03", 21, 31]);
    const incomplete = rejection(good + "@", ["SYN03", 32, 32]).at(0);
    assert.deepEqual([incomplete.expected(), incomplete.actual()], ["BindingName", "End"]);
    rejection(good + "return;", ["SYN06", 31, 37]);
});

test("entry selection never infers a winner from visibility, silence or body validity", () => {
    rejection("", ["ENTRY01", 0, 0]);
    rejection("function main(): void {}", ["ENTRY01", 9, 13]);
    rejection("export function helper(): void {}", ["ENTRY01", 33, 33]);
    rejection("// @ts-ignore\nfunction main(): void {}", ["ENTRY01", 23, 27]);
    rejection(good + "\nfunction main(): void {}", ["BIND01", 41, 45, [16, 20]]);
    rejection("function main(): void {}\n" + good, ["BIND01", 41, 45, [9, 13]]);
    const issues = rejection(wrongResult, ["ENTRY02", 24, 31], ["BODY01", 33, 34, [24, 31]]);
    assert.deepEqual([issues.at(0).expected(), issues.at(0).actual()], ["Void", "Boolean"]);
    assert.deepEqual([issues.at(1).expected(), issues.at(1).actual()], ["Boolean", "Fallthrough"]);
    rejection("function helper(): boolean {}\n" + good, ["BODY01", 28, 29, [19, 26]]);
    const duplicates = rejection(good + "\nfunction main(): void {}\nfunction main(): boolean {}",
        ["BIND01", 41, 45, [16, 20]], ["BIND01", 66, 70, [16, 20]], ["BODY01", 83, 84, [74, 81]]);
    const related = duplicates.at(2).related().at(0);
    assert.deepEqual([related.line(), related.column()], [2, 17]);
});
