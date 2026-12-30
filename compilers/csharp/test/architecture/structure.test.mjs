import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { listing, rules } from "./rules.ts";

// The rules are those of the frontend. The installed `@tsonic/host` is a link to its checkout.
const shared = name => import(new URL("../test/architecture/" + name, import.meta.resolve("@tsonic/host/build")));
const [{ checkStructure, checkFunctions, inspect }, { unused }] = await Promise.all(
    ["rules.ts", "unused.ts"].map(shared),
);

const { checkTargetReads } = await shared("target-reads.mjs");
const { targetSources } = await import(new URL("./target-sources.mjs", import.meta.resolve("@tsonic/host/build")));

const folders = ["src", "runtime", "reader", "build", "host", "providers", "command", "test"];

async function filesOf(folder) {
    if (!existsSync(folder)) {
        return [];
    }
    const rows = await readdir(folder, { recursive: true, withFileTypes: true });
    return rows.filter(row => row.isFile()).map(row => (row.parentPath + "/" + row.name).replaceAll("\\", "/"));
}

// The name that a section has in a link.
function anchor(title) {
    return title
        .trim()
        .toLowerCase()
        .replace(/[^\w\- ]/g, "")
        .replaceAll(" ", "-");
}

function countLines(text) {
    if (text === "") {
        return 0;
    }
    const breaks = text.split("\n").length - 1;
    return breaks + (text.endsWith("\n") ? 0 : 1);
}

test("a folder imports only from earlier ones, and nothing is declared without a use", async () => {
    const files = new Map();
    for (const path of await filesOf("src")) {
        if (path.endsWith(".ts")) {
            files.set(path.slice(4), await readFile(path, "utf8"));
        }
    }
    checkStructure(rules, files);
    jumpOwners(files);
    assert.deepEqual(unused(files), []);
});

// Generated code reads the runtime without a namespace. A class of the program named Fault gets another name.
test("the reserved names are the types of the runtime files", async () => {
    const declared = new Set();
    for (const path of await filesOf("runtime")) {
        const text = path.endsWith(".cs") ? await readFile(path, "utf8") : "";
        const types =
            /^(?:(?:public|internal|sealed|static|readonly|ref|partial|abstract|unsafe) )*(?:class|struct|interface|enum|record struct|record|delegate [\w<>?.[\]]+) (\w+)/gm;
        for (const [, name] of text.matchAll(types)) {
            declared.add(name);
        }
    }
    const source = await readFile("src/tree/names.ts", "utf8");
    const listed = [...source.slice(0, source.indexOf(";")).matchAll(/"([^"]*)"/g)].flatMap(row => row[1].split(" "));
    const written = listed.filter(name => name !== "");
    assert.deepEqual(written, [...new Set(written)].sort());
    // The compiler writes V0 to V9 itself, and T is a parameter.
    assert.deepEqual([...declared].filter(name => !/^(V\d+|T)$/.test(name)).sort(), written);
});

test("the rules refuse a later folder and a stage of the frontend that a program does not refer to", () => {
    const from = path => `import type { A } from "${path}";`;
    inspect(rules, "emit/a.ts", from("../selection/links.js") + from("@core/bodies/body"));
    inspect(rules, "printer/a.ts", from("../tree/type.js") + from("./words.js"));
    inspect(rules, "runtime/catalog.ts", from("../tree/type.js"));
    inspect(rules, "selection/a.ts", from("@source/facts") + from("lang:storage"));
    for (const [file, path] of [
        ["selection/a.ts", "../emit/body.js"],
        ["printer/a.ts", "../emit/slots/operand.js"],
        ["printer/a.ts", "../layout/layout.js"],
        ["printer/a.ts", "../runtime/catalog.js"],
        ["printer/a.ts", "@platform/list"],
        ["tree/a.ts", "@core/bodies/body"],
        ["tree/a.ts", "@source/facts"],
        ["runtime/a.ts", "lang:storage"],
        ["printer/a.ts", "lang:storage"],
        ["selection/a.ts", "@source/facts/internal"],
        ["emit/a.ts", "@source/facts-extra"],
        ["project/a.ts", "lang:storage/extra"],
        ["project/a.ts", "lang:storage2"],
        ["emit/a.ts", "@typing/check"],
        ["emit/a.ts", "@names/resolution/scopes"],
    ]) {
        assert.throws(() => inspect(rules, file, from(path)), /imports/);
    }
});

// Goto and Label carry numbers allocated per routine. They are not a
// fixed vocabulary of string literals. The cases exercise their emitted targets.
const ts = createRequire(import.meta.resolve("@tsonic/host/build"))("typescript");
function jumpOwners(files) {
    const owner = "tree/statement.ts";
    const names = ["Goto", "Label"];
    const declared = new Set();
    const members = [];
    for (const [file, source] of files) {
        const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
        for (const node of tree.statements) {
            if (ts.isClassDeclaration(node) && node.name) {
                const name = node.name.text;
                assert.notEqual(name, "Jump", file + " declares obsolete Jump");
                if (names.includes(name)) {
                    assert.equal(file, owner, name + " belongs to " + owner);
                    assert.ok(!declared.has(name), "Duplicate " + name);
                    declared.add(name);
                }
            }
            if (file === owner && ts.isTypeAliasDeclaration(node) && node.name.text === "Statement") {
                assert.ok(ts.isUnionTypeNode(node.type));
                for (const member of node.type.types) {
                    const name = member.getText(tree);
                    if (names.includes(name)) {
                        members.push(name);
                    }
                }
            }
        }
    }
    assert.deepEqual([...declared].sort(), names, "Missing statement class");
    assert.deepEqual(members.sort(), names, "Statement members");
}

test("numeric jumps and labels each have one declaration and one statement alternative", () => {
    const types = "class Goto {} class Label {} ";
    const statement = "type Statement = Goto | Label;";
    const sample = (source, other = "") =>
        jumpOwners(
            new Map([
                ["tree/statement.ts", source],
                ["tree/other.ts", other],
            ]),
        );
    sample(types + statement);
    assert.throws(() => sample(types + statement, "class Label {}"), /Label belongs to tree\/statement/);
    assert.throws(() => sample(types + statement + "class Goto {}"), /Duplicate Goto/);
    assert.throws(() => sample("class Label {} " + statement), /Missing statement class/);
    assert.throws(() => sample(types + "type Statement = Goto | Label | Label;"), /Statement members/);
    assert.throws(() => sample(types + statement, "class Jump {}"), /obsolete Jump/);
});

test("the C# target reads only shared part 24 including its entry and generated modules", async () => {
    const sources = new Map();
    await targetSources(
        process.cwd(),
        (path, bytes) => sources.set(path, bytes.toString()),
        () => {},
    );
    for (const root of ["command", "host", "reader"]) {
        for (const path of await filesOf(root)) {
            if (path.endsWith(".ts")) {
                sources.set(path, await readFile(path, "utf8"));
            }
        }
    }
    checkTargetReads(sources);
});

test("C# readers cannot rebuild an answer from action lists or change shared evidence", () => {
    const check = body =>
        checkTargetReads(
            new Map([
                ["src/project/emission.ts", 'import { route } from "../emit/control/path.js";'],
                [
                    "src/emit/control/path.ts",
                    'import { SelectedBody as V } from "@program/targets/control/bodies"; ' +
                        'import type { Program } from "@program/rows/program"; ' +
                        "export function route(p: Program, v: V) { " +
                        body +
                        " }",
                ],
            ]),
        );
    assert.throws(() => check("return v.facts;"), /SelectedBody[.]facts/);
    assert.throws(() => check("return v.rows;"), /SelectedBody[.]rows/);
    assert.throws(() => check("const program = p; return program.rows;"), /Program.rows/);
    assert.throws(() => check("return new V();"), /construct.*SelectedBody/);
    assert.throws(() => check("p.main = null;"), /write/);
    assert.throws(() => check("return v.canSuspend ?? false;"), /required/);
    check("return v.canSuspend;");
});

test("the files are the ones in the design", async () => {
    const described = listing(await readFile("design/hld/01-output.md", "utf8"));
    const files = (await Promise.all(folders.map(filesOf))).flat();
    const design = (await filesOf("design/lld")).map(file => file.slice("design/lld/".length));
    const paired = file => /^(src|command|host|reader)\/.*\.ts$/.test(file);
    assert.deepEqual(design.sort(), ["design.ts", ...files.filter(paired)].sort(), "compiler skeleton");
    assert.deepEqual(described.sort(), files.filter(file => !paired(file)).sort(), "part 1 inventory");
});

test("every link of the designs leads somewhere", async () => {
    const pages = [
        "README.md",
        ...[...(await filesOf("docs")), ...(await filesOf("design"))].filter(path => path.endsWith(".md")),
    ];
    const titles = new Map();
    const headings = async page => {
        if (!titles.has(page)) {
            const text = await readFile(page, "utf8");
            titles.set(page, new Set([...text.matchAll(/^#+ (.*)$/gm)].map(([, title]) => anchor(title))));
        }
        return titles.get(page);
    };
    const wrong = [];
    for (const page of pages) {
        for (const [, link] of (await readFile(page, "utf8")).matchAll(/\]\(([^)\s]*(?:\.md|#)[^)\s]*)\)/g)) {
            if (link.startsWith("https:")) {
                continue;
            }
            const [path, title] = link.split("#"),
                target = path === "" ? page : join(dirname(page), path);
            if (!existsSync(target) || (title !== undefined && !(await headings(target)).has(title))) {
                wrong.push(`${page}: ${link}`);
            }
        }
    }
    assert.deepEqual(wrong, []);
    for (const page of pages) {
        assert.ok(countLines(await readFile(page, "utf8")) <= 1050, page);
    }
});

function unit(file) {
    return file.replace(/(?:\.expected\.json|\.d\.ts|\.[^.]+)$/, "");
}

const readerImport = /^(?:\.\/|@base\/|@platform\/|lang:(?:attributes|storage)$)/;

test("only the reader's two language modules have an import exception", () => {
    for (const path of ["lang:storage", "lang:attributes"]) {
        assert.match(path, readerImport);
    }
    for (const path of ["lang:storage/extra", "lang:attributes-extra", "lang:unsafe", "@core/storage"]) {
        assert.doesNotMatch(path, readerImport);
    }
});

test("folder units and file lengths include native implementations and tests", async () => {
    const units = new Map();
    for (const root of folders) {
        for (const file of await filesOf(root)) {
            const folder = dirname(file);
            if (!units.has(folder)) {
                units.set(folder, new Set());
            }
            units.get(folder).add(unit(file));
            const text = await readFile(file, "utf8");
            assert.ok(countLines(text) <= 1050, file);
            if (/\.(mjs|ts|js)$/.test(file)) {
                checkFunctions(file, text);
            }
            if (root === "test") {
                assert.notEqual(folder, "test", file);
            }
            if (root === "reader" && file.endsWith(".ts")) {
                for (const [, path] of text.matchAll(/ from "([^"]+)"/g)) {
                    assert.match(path, readerImport, file);
                }
            }
        }
    }
    for (const [folder, names] of units) {
        assert.ok(names.size <= 20, folder + " has " + names.size + " units");
    }
});

test("companion files share a unit", () => {
    assert.equal(unit("a/b.ts"), unit("a/b.cs"));
    assert.notEqual(unit("a/b.ts"), unit("a/b.test.mjs"));
});

test("runtime types keep safe context outside individual pointer operations", async () => {
    for (const file of await filesOf("runtime")) {
        if (!file.endsWith(".cs")) {
            continue;
        }
        assert.doesNotMatch(await readFile(file, "utf8"), /\bunsafe\s+(?:\w+\s+)*(?:class|struct|interface)\b/, file);
    }
});
