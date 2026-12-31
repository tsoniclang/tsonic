// Compares the signatures in docs/scope.md with the exports in src, for each module and in both directions.
//   node test/architecture/api/scope.mjs
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const provider = resolve(process.env.TSONIC_PROVIDER ?? root);
const installed = JSON.parse(readFileSync(join(provider, "tsonic.json"), "utf8"));

function fieldOrder(members) {
    const fields = new Map();
    for (const line of members) {
        const field = line.match(/^(\w+): (?:static )?(?:readonly )?(\w+): /);
        if (field) {
            if (!fields.has(field[1])) {
                fields.set(field[1], []);
            }
            fields.get(field[1]).push(field[2]);
        }
    }
    return fields;
}

// The source and the inventory use a line per public declaration or member.
// Resolve named re-exports before comparing signatures, including every overload.
const plain = text =>
    text
        .trim()
        .replace(/\s+/g, " ")
        .replace(/\( /g, "(")
        .replace(/ \)/g, ")")
        .replace(/,\)/g, ")")
        .replace(/^(?:public )?(?:async )?/, "");
const modules = new Map();
const key = (file, start, slot) => `${file}:${start}:${slot}`;

function publicRows(path, source = provider) {
    return [...exportsOf(path, [], source).values()].flat();
}

function exportsOf(path, parents, sourceRoot) {
    const file = join(sourceRoot, "src", path + ".ts");
    if (modules.has(file)) {
        return modules.get(file);
    }
    assert(!parents.includes(path), "Cyclic re-export in " + path);
    const text = readFileSync(file, "utf8");
    const found = new Map();
    function add(name, signatures) {
        if (!found.has(name)) {
            found.set(name, []);
        }
        found.get(name).push(...signatures);
    }
    function declaration(name, text, start = null, slot = null) {
        const file = path + ".ts";
        const id = start === null ? null : key(file, start, slot);
        add(name, [{ text, file, id, signature: text }]);
    }
    for (const { index } of text.matchAll(/^export\s/gm)) {
        const source = text.slice(index + 7);
        const reexport = source.match(/^(?:type )?\{([^}]+)\}\s+from "([.][^"]+)";/);
        if (reexport) {
            const origin = exportsOf(posix.join(posix.dirname(path), reexport[2]), [...parents, path], sourceRoot);
            for (const name of reexport[1]
                .split(",")
                .map(item => item.trim())
                .filter(Boolean)) {
                const [before, after = before] = name.split(/\s+as\s+/);
                assert(origin.has(before), path + " forwards an unknown name " + before);
                add(
                    after,
                    origin.get(before).map(row => ({
                        ...row,
                        text: row.text.replace(
                            /^(function |class |interface |type )?\w+/,
                            (_, kind) => (kind ?? "") + after,
                        ),
                    })),
                );
            }
            continue;
        }
        const alias = source.match(/^type (\w+) =\s+[^;]+;/);
        if (alias) {
            declaration(alias[1], plain(alias[0].slice(0, -1)));
            continue;
        }
        const constant = source.match(/^const (\w+): [^;]+;/);
        if (constant) {
            declaration(constant[1], plain(constant[0].slice(0, -1)), index);
            continue;
        }
        const [, kind, name] =
            source.match(/^(?:async )?(function|class|interface) (\w+)/) ??
            assert.fail(path + " unrecognized export " + source.split("\n")[0]);
        const open = source.indexOf("{");
        assert(open > 0, path + " missing declaration body for " + name);
        declaration(name, plain(source.slice(0, open)), kind === "function" ? index : null);
        if (kind === "function") {
            continue;
        }
        memberRows(text, source, { name, kind, open, path }, declaration);
    }
    modules.set(file, found);
    return found;
}

function memberRows(text, source, header, declaration) {
    const { name, kind, open, path } = header;
    const end = source.indexOf("\n}", open);
    assert(end > open, path + " missing class end for " + name);
    const body = source.slice(open + 1, end);
    let slot = 0;
    const at = text.length - source.length + open + 1;
    for (const match of body.matchAll(/^ {4}(?:@drop\r?\n {4})?(?!\s|\}|\)|private |\/\/|@)([^{;]+)[{;]/gm)) {
        const header = name + ": " + plain(match[1]);
        if (kind === "interface") {
            declaration(name, header, text.length - source.length + "interface ".length, slot++);
        } else {
            const field = match[1].match(/^((?:(?:public|readonly) )*)\w+: /);
            declaration(name, header, at + match.index + 4 + (field?.[1].length ?? 0));
        }
    }
}

const folder = join(root, "docs/scope");
const pages = [
    join(root, "docs/scope.md"),
    ...readdirSync(folder)
        .filter(file => file.endsWith(".md"))
        .sort()
        .map(file => join(folder, file)),
];
const page = pages.map(file => readFileSync(file, "utf8")).join("\n");
const groups = new Map();
for (const section of page.split(/^## /m)) {
    const heading = section.match(/^([\w/]+)\.ts\n/);
    if (!heading) {
        continue;
    }
    const members = [];
    let owner;
    for (const line of section.split("\n").filter(line => line.startsWith("    "))) {
        const text = plain(line).replace(/;$/, "");
        if (owner && text === "}") {
            owner = undefined;
        } else if (owner) {
            members.push(owner + ": " + text);
        } else if (text.startsWith("export function ") || text.startsWith("export type ")) {
            members.push(text.slice(7));
        } else {
            const [, name] =
                text.match(/^export class (\w+)(?: implements [\w, ]+)? \{$/) ??
                assert.fail("Unexpected signature " + text);
            members.push(text.slice(7, -2));
            owner = name;
        }
    }
    assert(!owner, "Unclosed class " + owner);
    assert(!groups.has(heading[1]), "Duplicate section " + heading[1]);
    groups.set(heading[1], members);
}
const { internal = [] } = installed;
const files = readdirSync(join(provider, "src"), { recursive: true })
    .filter(path => path.endsWith(".ts") && !path.endsWith(".d.ts"))
    .map(path => path.replaceAll("\\", "/").slice(0, -3));
assert.deepEqual(files.sort(), [...internal, ...groups.keys()].sort(), "Public and private modules");
function compare(path, wanted) {
    const actual = publicRows(path).map(row => row.text);
    assert.equal(new Set(actual).size, actual.length, path + " duplicate signature");
    assert.deepEqual(fieldOrder(actual), fieldOrder(wanted), path + " public field order");
    assert.deepEqual(actual.sort(), wanted.map(plain).sort(), path + " exports and docs/scope.md");
}
for (const [path, wanted] of groups) {
    compare(path, wanted);
}
console.log([...groups.values()].flat().length + " public signatures and members");

// Multiple names for one declaration share its test.
export function checkUses(rows) {
    const declarations = new Map();
    for (const row of [...groups.keys()].flatMap(path => publicRows(path, root))) {
        if (row.id !== null) {
            declarations.set(row.id, row);
        }
    }
    const used = new Set(
        rows.filter(row => row.instance === installed.name).map(row => key(row.module, row.start, row.slot)),
    );
    const outstanding = new Map();
    let covered = 0;
    for (const { id, file, signature } of declarations.values()) {
        if (used.has(id)) {
            covered++;
            continue;
        }
        if (!outstanding.has(file)) {
            outstanding.set(file, []);
        }
        outstanding.get(file).push(signature);
    }
    const missing = [...outstanding.keys()].sort().map(file => [file, outstanding.get(file).sort()]);
    console.log(
        `${covered} of ${declarations.size} public declarations used, ${declarations.size - covered} outstanding`,
    );
    assert.deepEqual(missing, [], "Public declarations without successful clients");
}
