import { formLink, formTypeLink, type SyntaxForm } from "../../dist/syntax/forms.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { parsed } from "../fixtures/declarations.ts";

test("type and as are contextual names; only a modifier creates a type-only item", () => {
    const cases: [string, SyntaxForm, string, string | null][] = [
        ["type", formLink, "type", null],
        ["type as", formTypeLink, "as", null],
        ["type as name", formLink, "type", "name"],
        ["type as as", formLink, "type", "as"],
        ["type as as Name", formTypeLink, "as", "Name"],
        ["type type as name", formTypeLink, "type", "name"],
        ["type \\u0061s as label", formTypeLink, "as", "label"],
        ["\\u0074ype as current", formLink, "type", "current"],
    ];
    for (const prefix of ["import", "export"]) {
        for (const [clause, kind, name, alias] of cases) {
            const text = prefix + " { " + clause + ', } from "./domain.js";';
            const { syntax, reports } = parsed(text);
            assert.equal(reports.hasErrors(), false, text);
            const item = syntax.child(syntax.file(0).root(), 0);
            const entry = syntax.child(item, 0);
            assert.equal(syntax.kind(entry), kind, text);
            assert.equal(syntax.childCount(entry), alias === null ? 1 : 2);
            assert.equal(syntax.spelling(syntax.child(entry, 0)), name);
            if (alias !== null) assert.equal(syntax.spelling(syntax.child(entry, 1)), alias);
            const range = syntax.span(entry);
            assert.equal(text.slice(range.start(), range.end()), clause);
            assert.equal(syntax.file(0).parsed.pathCount(), 1);
            assert.equal(syntax.file(0).parsed.pathText(0), "./domain.js");
        }
    }
});

test("unsupported or malformed module entries cannot create a completed edge", () => {
    for (const clause of ['import "other";', 'import {} from "other";', 'import * as ns from "other";',
        'import { missing };', 'import { X as class } from "other";', 'import { X } from name;',
        'export * from "other";', 'export type { type Name } from "other";', 'export { name as default };',
        'import { default as Name } from "other";', 'export { X } from "other" more;',
        'import { X, , Y } from "other";']) {
        const { syntax, reports } = parsed(clause);
        assert.equal(reports.hasErrors(), true, clause);
        assert.equal(syntax.file(0).parsed.pathCount(), 0, clause);
    }
});
