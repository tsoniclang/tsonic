import { parseModule } from "../owners/client.mjs";
import { nodeKinds } from "../owners/kinds.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { reportsFor, syntaxFor, unitOf } from "../fixtures/unit.ts";

// The section "Syntax boundary" of the specification says that it has every form of the language.
const page = readFileSync(join(import.meta.dirname, "../../../../docs/language/LANGUAGE.md"), "utf8");
const section = (name: string) => page.split(/^###? /m).find(part => part.startsWith(name + "\n")) ?? assert.fail(name);
const blocks = (text: string) => [...text.matchAll(/^```ts.*\n([^]*?)^```/gm)].map(found => found[1] ?? "");

const later = (line: string) => line.endsWith("// not built");

function kindsOf(text: string): string[] | null {
    const unit = unitOf(text),
        reports = reportsFor(unit),
        file = parseModule(unit, reports);
    if (file === null || reports.errorCount() !== 0) {
        return null;
    }
    const tree = syntaxFor(file),
        root = tree.file(0).root(),
        found = [tree.kind(root)],
        open = [root];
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
    assert.deepEqual(
        forms.flat().filter(line => later(line) && kindsOf(line) !== null),
        [],
        "a mark of a form that is built",
    );
    const files = forms.map(lines => lines.filter(line => !later(line)).join("\n"));
    assert.deepEqual(
        files.filter(text => kindsOf(text) === null),
        [],
    );
    const seen = new Set(files.flatMap(text => kindsOf(text) ?? [])),
        kinds = nodeKinds.flatMap(row => row.kinds);
    // Only a text of `code` has this one, and never a file.
    kinds.splice(kinds.indexOf("ComputedFunction"), 1);
    assert.ok(kinds.length > 100);
    assert.deepEqual(
        kinds.filter(kind => !seen.has(kind)),
        [],
    );
});

test("the reader refuses every form that the specification leaves out", () => {
    const lines = blocks(section("Forms that are not here")).flatMap(text => text.trimEnd().split("\n"));
    assert.ok(lines.length > 40);
    assert.deepEqual(
        lines.filter(line => kindsOf(line) !== null),
        [],
    );
});

const read = (file: string) => readFileSync(join(import.meta.dirname, "../..", file), "utf8");
const index = read("../../docs/handbook/README.md");
const chapters = new Set([...index.matchAll(/^- \[[^\]]+\]\(([^)]+\.md)\)$/gm)].map(match => match[1]));
type Entries = [string, string][];
const coverage: { forms: Entries; refused: Entries; names: Entries; diagnostics: Entries } = JSON.parse(
    read("../../tests/handbook/coverage.json"),
);

function checkPages(entries: Entries, expected: string[], check: (text: string, key: string) => boolean): void {
    assert.deepEqual(
        entries.map(([key]) => key),
        expected,
    );
    const pages = new Map<string, string>();
    for (const [key, path] of entries) {
        assert.ok(chapters.has(path), key + " needs a chapter in the handbook contents");
        const text = pages.get(path) ?? read("../../docs/handbook/" + path);
        pages.set(path, text);
        assert.ok(check(text, key), key + " in " + path);
    }
}

test("each syntax inventory line has a chapter with a checked example", () => {
    const lines = blocks(section("Every form"))
        .flatMap(text => text.split("\n"))
        .map(line => line.trim());
    const forms = lines.filter(line => line && line !== "}" && !line.startsWith("//"));
    checkPages(coverage.forms, forms, text => /^```ts \{/m.test(text));
});

test("the handbook lists every refused form with its code and alternative", () => {
    const forms = blocks(section("Forms that are not here")).flatMap(text => text.trimEnd().split("\n"));
    checkPages(coverage.refused, forms, (text, form) => {
        const fence = form.includes("`") ? "``" : "`";
        const row = "| " + fence + form.replaceAll("|", "\\|") + fence + " | ";
        return text
            .split("\n")
            .some(
                line =>
                    line.startsWith(row) && /^`[A-Z]+\d+` \| .+ \| \[.+\]\(.+\.md\) \|$/.test(line.slice(row.length)),
            );
    });
});

test("every name of the language appears in a checked example", () => {
    const rows = section("Names of the language")
        .split("\n")
        .filter(line => /^\| (?!Kind|---)/.test(line));
    const names = rows.flatMap(row => {
        const [ordinary, members] = (row.split(" | ")[1] ?? "").split(" with the members ");
        const words = (text: string) => [...text.matchAll(/`(\w+)`/g)].map(match => match[1] ?? "");
        const listed = words(ordinary ?? "");
        return [...listed, ...words(members ?? "").map(name => listed.at(-1) + "." + name)];
    });
    checkPages(coverage.names, names, (text, name) => {
        const word = new RegExp("\\b" + name.replace(".", "\\.") + "\\b");
        return [...text.matchAll(/^```ts \{.*\}\n([^]*?)^```/gm)].some(match => word.test(match[1] ?? ""));
    });
});

test("the coverage list points each compiler code to an explanation", () => {
    const codes = [...read("src/diagnostics/codes.ts").matchAll(/^export const issue([A-Z]+\d+) = /gm)];
    const inputs = [...read("src/diagnostics/input.ts").matchAll(/new InputIssue\("([A-Z]+\d+)",/g)];
    const all = new Set([...codes, ...inputs].map(match => match[1] ?? ""));
    checkPages(coverage.diagnostics, [...all].sort(), (text, code) =>
        text
            .split("\n")
            .some(line => line.startsWith("| `" + code + "` | ") && line.slice(0, -1).split(" | ")[1]?.trim()),
    );
});
