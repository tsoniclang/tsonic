import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { mojo } from "./mojo.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const compiler = process.env.TSONIC_ROOT ?? join(root, "../../../compilers/shared");
const ts = createRequire(join(compiler, "package.json"))("typescript");
const text = path => readFileSync(join(root, path), "utf8");
const same = (got, expected, why) => assert.deepEqual([...got].sort(), [...expected].sort(), why);
const paths = source => [...source.matchAll(/`([^`]+)`/g)].map(match => match[1]);
const stem = path => path.replace(/\.((?:d\.|js\.|mojo\.)?ts|m?js|mojo)$/, "");
function moduleName(path) {
    const name = stem(path);
    // A separately imported native file may share a basename with a public module.
    return path.endsWith(".mojo") && files.has("src/" + name + ".ts") ? path : name;
}
const files = new Map();
const documents = ["design/LLD.md", "docs/kernel.md"];
const owners = new Map();
const modules = new Map();

function inventory(folder) {
    const units = new Set();
    for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
        const file = posix.join(folder, entry.name);
        if (entry.isDirectory()) {
            inventory(file);
        } else {
            assert(entry.isFile(), "Unexpected entry " + file);
            const source = text(file);
            const lines = source.split("\n").length - Number(source.endsWith("\n"));
            assert(lines <= 1050, file + " has " + lines + " lines");
            files.set(file, source);
            if (entry.name === "__init__.mojo" && !source.trim()) {
                continue;
            }
        }
        units.add(stem(entry.name));
    }
    assert(units.size <= 20, folder + " has " + units.size + " units");
}

function claim(file, owner) {
    assert(!owners.has(file), "Duplicate inventory entry " + file);
    owners.set(file, owner);
}

function describe(page) {
    const source = files.get(page);
    const table = source.split("| Files | Owner | Imports within the package |\n");
    assert.equal(table.length, 2, "Expected one module table in " + page);
    for (const line of table[1].split("\n\n")[0].split("\n").slice(1)) {
        const [names, owner, links] = line.slice(2, -2).split(" | ");
        const list = paths(names);
        assert(owner && links && list.length, line);
        const key = moduleName(list[0]);
        assert(!modules.has(key), "Duplicate module " + key);
        const imports = links === "none" ? [] : links.split(", ");
        modules.set(key, { imports, actual: new Set() });
        for (const name of list) {
            assert.equal(moduleName(name), key, "Wrong module in " + line);
            claim("src/" + name, key);
        }
    }
    for (const path of paths(source).filter(item => item.startsWith("test/"))) {
        if (/\.(mojo|ts|mjs)$/.test(path)) {
            claim(path, page);
        }
    }
}

function checkManifest() {
    const manifest = JSON.parse(text("tsonic.json"));
    assert.equal(manifest.name, "gpu:");
    assert.deepEqual(manifest.targets, ["js", "mojo"]);
    const entries = [];
    for (const name of files.keys()) {
        if (!name.startsWith("src/") || !name.endsWith(".ts")) {
            continue;
        }
        if (name.endsWith(".d.ts")) {
            assert(files.has(stem(name) + ".js"), "Missing JavaScript source for " + name);
        } else if (/\.(js|mojo)\.ts$/.test(name)) {
            assert(files.has(stem(name) + ".ts"), "Missing shared form for " + name);
        } else {
            entries.push(name);
        }
    }
    const roots = ["core", "math", "algorithms"];
    same(
        entries,
        [...roots, ...manifest.internal].map(name => "src/" + name + ".ts"),
        "Public and internal modules",
    );
    const pkg = JSON.parse(text("package.json"));
    assert.equal(pkg.name, "@tsonic/gpu");
    same(pkg.files, ["src", "tsonic.json", "pixi.toml"], "Installed files");
    // globals-js bb6d1ed1ab62a55a49206adb3c63e8127a4526aa, test/contract/mojo.mjs
    const pin = "fb849beaafcec895fd46476e79c68c16db7404cd28e118e7c0e670ea43b5b016";
    assert.equal(createHash("sha256").update(files.get("test/support/mojo.mjs")).digest("hex"), pin);
}

function types(file, source, check) {
    const kind = file.endsWith(".ts") ? ts.ScriptKind.TS : ts.ScriptKind.JS;
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
    assert.equal(tree.parseDiagnostics.length, 0, "Cannot parse " + file);
    const line = at => tree.getLineAndCharacterOfPosition(at).line + 1;
    const links = new Set();
    function visit(node) {
        if (ts.isFunctionLike(node)) {
            const first = line(node.getStart(tree));
            const inputs = node.parameters.filter(item => item.name.getText(tree) !== "this");
            const name = ts.isFunctionDeclaration(node) ? node.name?.text : node.name?.getText(tree);
            check(name, first, line(node.end) - first + 1, inputs.length);
        }
        const path =
            ts.isImportDeclaration(node) || ts.isExportDeclaration(node)
                ? node.moduleSpecifier
                : ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword
                  ? node.arguments[0]
                  : null;
        if (path && ts.isStringLiteralLike(path) && path.text.startsWith(".")) {
            const target = posix.join(posix.dirname(file), path.text);
            links.add(/\.(m?js|mojo|ts)$/.test(target) ? target : target + ".ts");
        }
        ts.forEachChild(node, visit);
    }
    visit(tree);
    return links;
}

function inspect(file, source) {
    const check = (name, line, length, inputs) => {
        const where = file + ":" + line + " " + (name ?? "function");
        const space = stem(file) === "src/shape" && name === "space";
        assert(length <= 120, where + " spans " + length + " lines");
        assert(space ? inputs === 6 : inputs <= 5, where + " has " + inputs + " inputs");
    };
    // Normalize Mojo keyword escapes before the shared scanner reads a name.
    const plain = source.replace(/^(\s*def )`(\w+)`/gm, "$1$2");
    const links = file.endsWith(".mojo") ? mojo(file, plain, files, check) : types(file, source, check);
    for (const link of links) {
        assert(files.has(link), file + " imports an unknown file " + link);
        if (!file.startsWith("src/")) {
            continue;
        }
        assert(link.startsWith("src/"), file + " imports " + link);
        modules.get(owners.get(file)).actual.add(owners.get(link));
    }
}

const checked = new Set();
function validate(name, stack = []) {
    assert(!stack.includes(name), "Cycle " + [...stack, name].join(" → "));
    if (checked.has(name)) {
        return;
    }
    const row = modules.get(name);
    assert(row, "Unknown module " + name);
    same(row.actual, row.imports, name + " imports");
    for (const other of row.imports) {
        validate(other, [...stack, name]);
    }
    checked.add(name);
}

for (const folder of ["docs", "src", "test"]) {
    inventory(folder);
}
for (const page of documents) {
    claim(page, page);
    describe(page);
}
claim("src/__init__.mojo", "package");
same(owners.keys(), files.keys(), "Documented package inventory");
checkManifest();
for (const [file, source] of files) {
    if (/\.(ts|m?js|mojo)$/.test(file)) {
        inspect(file, source);
    }
}
for (const name of modules.keys()) {
    validate(name);
}
console.log(modules.size + " GPU modules, " + files.size + " files checked");
