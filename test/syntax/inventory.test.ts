import { parseModule } from "../owners/client.mjs";
import { nodeKinds } from "../owners/kinds.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { reportsFor, syntaxFor, unitOf } from "../fixtures/unit.ts";

// The section "Syntax boundary" of the specification says that it has every form of the language.
const page = readFileSync(join(import.meta.dirname, "../../spec/current/LANGUAGE.md"), "utf8");
const section = (name: string) => page.split(/^###? /m).find(part => part.startsWith(name + "\n")) ?? assert.fail(name);
const blocks = (text: string) => [...text.matchAll(/^```ts.*\n([^]*?)^```/gm)].map(found => found[1] ?? "");

const later = (line: string) => line.endsWith("// not built");

function kindsOf(text: string): string[] | null {
    const unit = unitOf(text), reports = reportsFor(unit), file = parseModule(unit, reports);
    if (file === null || reports.errorCount() !== 0) return null;
    const tree = syntaxFor(file), root = tree.file(0).root(), found = [tree.kind(root)], open = [root];
    for (let node = open.pop(); node !== undefined; node = open.pop()) {
        for (let slot = 0; slot < tree.childCount(node); slot += 1) {
            const child = tree.child(node, slot);
            found.push(tree.kind(child));
            open.push(child);
        }
    }
    return found;
}

test("the specification shows every kind of node, and the reader accepts all of it", () => {
    const forms = blocks(section("Every form")).map(text => text.split("\n"));
    assert.deepEqual(forms.flat().filter(line => later(line) && kindsOf(line) !== null), [], "a mark of a form that is built");
    const files = forms.map(lines => lines.filter(line => !later(line)).join("\n"));
    assert.deepEqual(files.filter(text => kindsOf(text) === null), []);
    const seen = new Set(files.flatMap(text => kindsOf(text) ?? [])), kinds = nodeKinds.flatMap(row => row.kinds);
    // Only a text of `code` has this one, and never a file.
    kinds.splice(kinds.indexOf("ComputedFunction"), 1);
    assert.ok(kinds.length > 100);
    assert.deepEqual(kinds.filter(kind => !seen.has(kind)), []);
});

test("the reader refuses every form that the specification leaves out", () => {
    const lines = blocks(section("Forms that are not here")).flatMap(text => text.trimEnd().split("\n"));
    assert.ok(lines.length > 40);
    assert.deepEqual(lines.filter(line => kindsOf(line) !== null), []);
});
