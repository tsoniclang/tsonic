import { checkDependencies } from "../../../../../test/architecture/js-dependencies.mjs";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire, isBuiltin } from "node:module";
import { mojo } from "../support/mojo.mjs";
import { checkRetention } from "./retention.mjs";

const own = fileURLToPath(new URL("../../", import.meta.url));
const root = process.argv[2] ?? own;
const host = process.env.TSONIC_ROOT ?? join(own, "../../../../compilers/shared");
const ts = createRequire(join(host, "package.json"))("typescript");
const text = file => readFileSync(join(root, file), "utf8");
const files = folder =>
    readdirSync(join(root, folder), { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(entry => posix.join(folder, entry.parentPath.slice(join(root, folder).length), entry.name));
const sorted = items => [...items].sort();
const same = (actual, wanted, message) => assert.deepEqual(sorted(actual), sorted(wanted), message);
const paths = cell => [...cell.matchAll(/`([^`]+)`/g)].map(match => match[1]);
const links = cell => (cell === "—" ? [] : cell.split(", "));
const manifest = JSON.parse(text("tsonic.json"));
const native = manifest.targets.includes("mojo");
const modules = new Map();
const layers = new Set();
const design = text("design/LLD.md");
const inventory = design.split("## 2. Module map\n")[1].split("### Structure check")[0];
for (const line of inventory
    .split("\n")
    .filter(row => row.startsWith("| "))
    .slice(2)) {
    const row = line.slice(2, -2).split(" | ");
    assert.equal(row.length, 8, line);
    const [layer, name, purpose, allowed, folders, entries, part, tests] = row;
    assert(layer && name && purpose && !modules.has(name), line);
    layers.add(layer);
    modules.set(name, {
        layer,
        allowed: links(allowed),
        folders: paths(folders),
        entries: paths(entries),
        part: paths(part)[0],
        tests: paths(tests)[0],
        files: [],
    });
}
const visited = new Set();
function validate(name, stack = []) {
    assert(!stack.includes(name), "Module cycle " + [...stack, name].join(" → "));
    if (visited.has(name)) {
        return;
    }
    const current = modules.get(name);
    assert(current, "Unknown module " + name);
    for (const imported of current.allowed) {
        validate(imported, [...stack, name]);
        assert(
            [...layers].indexOf(modules.get(imported).layer) <= [...layers].indexOf(current.layer),
            name + " imports a higher layer " + imported,
        );
    }
    visited.add(name);
}
for (const name of modules.keys()) {
    validate(name);
}

const owners = new Map();
const content = new Map();
const groups = new Map();
const named = [...files("src"), ...files(native ? "scripts" : "../test/cases"), ...files("test")];
const documents = [...files("docs"), ...files("design")].filter(file => file.endsWith(".md"));
for (const file of [...named, ...documents]) {
    const folder = posix.dirname(file);
    for (const part of folder.split("/")) {
        assert(!["internal", "misc", "common", "helpers"].includes(part), "Folder without a subject " + folder);
        if (part === "support") {
            assert.equal(folder, "test/support");
        }
    }
    assert.notEqual(folder, "test", "Ungrouped test " + file);
    const source = text(file);
    content.set(file, source);
    const lines = source.split("\n").length - Number(source.endsWith("\n"));
    assert(lines <= 1050, file + " has " + lines + " lines, limit 1050");
    if (posix.basename(file) === "__init__.mojo") {
        continue;
    }
    if (!groups.has(folder)) {
        groups.set(folder, new Set());
    }
    groups.get(folder).add(posix.basename(file).replace(/\.(d\.ts|ts|js|mjs|mojo|json|md|out|err|warnings)$/, ""));
    if (!file.endsWith(".md")) {
        continue;
    }
    for (const match of source.matchAll(/^### Files of ([a-z0-9_-]+)\n\n((?:- .+\n)+)/gm)) {
        const name = match[1];
        const mod = modules.get(name);
        assert(mod, "Unmapped module " + name);
        assert.equal(file, mod.part, name + " is listed outside its part");
        assert(!mod.files.length, "Repeated file list for " + name);
        for (const path of paths(match[2])) {
            assert(!owners.has(path), "Repeated file " + path);
            owners.set(path, name);
            mod.files.push(path);
        }
    }
}
for (const [folder, units] of groups) {
    const limit = manifest.name === "node:" && folder === "src" ? 28 : 20;
    assert(units.size <= limit, folder + " has " + units.size + " units, limit " + limit);
    const prefixes = new Map();
    for (const unit of units) {
        const [word] = unit.split(/[-_]/);
        prefixes.set(word, (prefixes.get(word) ?? 0) + 1);
    }
    for (const [word, count] of prefixes) {
        assert(count < 3, folder + " has " + count + " units starting with " + word);
    }
}
same(owners.keys(), named, "Files in the package and the module parts");
function filesFromReference(folder) {
    return readdirSync(join(own, folder), { recursive: true }).some(name => name.endsWith(".ts"));
}
const entryPoints = [];
const subjects = new Set();
for (const [name, mod] of modules) {
    const cases = mod.files.filter(file => file.startsWith("../test/cases/") || file.startsWith("test/"));
    if (!native || cases.length) {
        assert(cases.length && cases.every(file => file.startsWith(mod.tests + "/")), name + " test folder");
    } else if (mod.tests.startsWith("../test/cases/")) {
        assert(filesFromReference(mod.tests), name + " common test folder");
    } else {
        assert(
            named.some(file => file.startsWith(mod.tests + "/")),
            name + " test folder",
        );
    }
    if (!native && mod.layer !== "tests") {
        assert.equal(mod.tests, "../test/cases/" + name);
    }
    const folders = new Set(mod.files.filter(file => !file.startsWith("../test/cases/")).map(dirname));
    same(folders, mod.folders, name + " folders");
    for (const folder of folders) {
        if (folder === "src") {
            continue;
        }
        assert(!subjects.has(folder), "Multiple owners for " + folder);
        subjects.add(folder);
    }
    for (const path of mod.entries) {
        assert.equal(owners.get(path), name, "Public entry " + path);
        entryPoints.push(path);
    }
}
const { internal } = manifest;
same(
    named.filter(file => file.startsWith("src/") && file.endsWith(".ts") && !file.endsWith(".d.ts")),
    [...entryPoints, ...internal.map(module => "src/" + module + ".ts")],
    "Private modules and public entries",
);

const exceptions = new Set();
const fixed = design.split("### Fixed inputs\n")[1]?.trim().split("\n\n")[0] ?? "";
for (const row of fixed.split("\n").slice(2)) {
    const [file, name, inputs, reason] = row.slice(2, -2).split(" | ");
    const key = [paths(file)[0], paths(name)[0], inputs].join(":");
    assert(Number(inputs) > 5 && reason?.trim() && !exceptions.has(key), row);
    exceptions.add(key);
}

const hostModules = new Map();

function types(file, source, check) {
    const kind = file.endsWith(".ts") ? ts.ScriptKind.TS : ts.ScriptKind.JS;
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
    assert.equal(tree.parseDiagnostics.length, 0, "Cannot inspect " + file);
    const line = at => tree.getLineAndCharacterOfPosition(at).line + 1;
    const links = new Set();
    function visit(node) {
        if (ts.isFunctionLike(node) && node.body) {
            const first = line(node.getStart(tree));
            const name = ts.isConstructorDeclaration(node) ? "constructor" : node.name?.getText(tree);
            const owner = ts.isClassLike(node.parent) ? node.parent.name?.text : null;
            const inputs = node.parameters.filter(p => p.name.getText(tree) !== "this");
            check(owner ? owner + "." + name : name, first, line(node.end) - first + 1, inputs.length);
        }
        const path =
            ts.isImportDeclaration(node) || ts.isExportDeclaration(node)
                ? node.moduleSpecifier
                : ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword
                  ? node.arguments[0]
                  : null;
        if (
            path &&
            ts.isStringLiteralLike(path) &&
            file.startsWith("src/") &&
            file.endsWith(".ts") &&
            !path.text.startsWith("node:") &&
            isBuiltin(path.text)
        ) {
            const names = hostModules.get(path.text) ?? new Set();
            for (const item of node.importClause?.namedBindings?.elements ?? []) {
                names.add((item.propertyName ?? item.name).text);
            }
            hostModules.set(path.text, names);
        }
        if (path && ts.isStringLiteralLike(path) && path.text.startsWith(".")) {
            const target = posix.join(posix.dirname(file), path.text);
            if (file.endsWith(".d.ts") && target.startsWith("node-types/") && target.endsWith(".js")) {
                assert(ts.isImportDeclaration(node) && node.importClause?.isTypeOnly, file + " needs a type import");
                const name = target.slice("node-types/".length, -3);
                assert(isBuiltin(name), target + " is not a Node module");
                const names = hostModules.get(name) ?? new Set();
                for (const item of node.importClause.namedBindings.elements) {
                    names.add((item.propertyName ?? item.name).text);
                }
                hostModules.set(name, names);
            } else {
                links.add(/\.(js|mjs|ts)$/.test(target) ? target : target + ".ts");
            }
        }
        ts.forEachChild(node, visit);
    }
    visit(tree);
    return links;
}

for (const [file, name] of owners) {
    if (file.startsWith("src/") && /\.(js|d\.ts)$/.test(file)) {
        const other = file.endsWith(".js") ? file.slice(0, -3) + ".d.ts" : file.slice(0, -5) + ".js";
        assert.equal(owners.get(other), name, "Missing or misplaced source pair for " + file);
    }
    if (!/\.(ts|js|mjs|mojo)$/.test(file)) {
        continue;
    }
    const check = (functionName, line, span, count) => {
        const where = file + ":" + line + " " + functionName;
        assert(span <= 120, where + " spans " + span + " lines");
        assert(
            count <= 5 || exceptions.delete([file, functionName, count].join(":")),
            where + " has " + count + " inputs",
        );
    };
    const source = content.get(file);
    const links = file.endsWith(".mojo") ? mojo(file, source, content, check) : types(file, source, check);
    for (const path of links) {
        if (file === "test/architecture/structure.mjs" && path === "../../../test/architecture/js-dependencies.mjs") {
            continue;
        }
        const target = owners.get(path);
        assert(target, file + " imports unknown path " + path);
        assert(target === name || modules.get(name).allowed.includes(target), file + " imports " + target);
    }
    if (file.startsWith("src/")) {
        const owner = owners.get(file.replace(/(?:\/__init__)?\.(?:mjs|mojo)$/, ".ts"));
        assert(!owner || owner === name, "Native companion belongs to " + owner + ": " + file);
    }
}
assert.deepEqual([...exceptions], [], "Unused input exceptions");
if (manifest.targets.includes("js")) {
    const info = JSON.parse(text("package.json")),
        lock = JSON.parse(text("package-lock.json"));
    assert(info.files.includes("node-types"));
    checkDependencies(info, lock);
    const declarations = files("node-types");
    same(
        declarations,
        [...hostModules.keys()].map(name => "node-types/" + name + ".d.ts"),
        "Node declarations",
    );
    const program = ts.createProgram(
        [...declarations, ...named.filter(file => file.startsWith("src/") && file.endsWith(".d.ts"))].map(name =>
            join(root, name),
        ),
        {
            strict: true,
            noEmit: true,
            types: [],
            target: ts.ScriptTarget.ESNext,
            module: ts.ModuleKind.NodeNext,
            lib: ["lib.esnext.d.ts"],
        },
    );
    const errors = ts.getPreEmitDiagnostics(program);
    assert.deepEqual(
        errors.map(error => ts.flattenDiagnosticMessageText(error.messageText, "\n")),
        [],
    );
    const checker = program.getTypeChecker();
    for (const [name, uses] of hostModules) {
        const source = program.getSourceFile(join(root, "node-types", name + ".d.ts"));
        const provided = checker.getExportsOfModule(checker.getSymbolAtLocation(source)).map(row => row.name);
        for (const item of uses) {
            // The reader names the object view of an input record with the _Object suffix.
            assert(provided.includes(item) || provided.includes(item.replace(/_Object$/, "")), name + "." + item);
        }
    }
}
if (!native) {
    checkRetention(join(root, "src"), new Map());
}
console.log(modules.size + " modules, " + owners.size + " files checked");
