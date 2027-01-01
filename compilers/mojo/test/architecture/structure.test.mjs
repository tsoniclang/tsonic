import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import test from "node:test";
import { targetSources } from "@tsonic/host/build";
import { checkMojo } from "./functions.mjs";
import { listing, rules } from "./rules.ts";

// The rules are those of the frontend. The installed `@tsonic/host` is a link to its checkout.
const shared = name => import(new URL("../test/architecture/" + name, import.meta.resolve("@tsonic/host/build")));
const [{ checkStructure, checkFunctions, directUnits, inspect, relativeImports }, { unused }] = await Promise.all(
    ["rules.ts", "unused.ts"].map(shared),
);

const folders = ["src", "runtime", "reader", "build", "host", "command", "test"];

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

// Include the generated format declarations and the same roots used by the command and its public API.
test("the Mojo writer uses only the shared readers of part 24", async () => {
    const { checkTargetReads } = await shared("target-reads.mjs");
    const roots = new Map();
    await targetSources(
        new URL("../../", import.meta.url),
        (path, bytes) => roots.set(path, bytes.toString()),
        () => {},
    );
    for (const folder of ["build", "reader", "command"]) {
        for (const path of await filesOf(folder)) {
            if (path.endsWith(".ts")) {
                roots.set(path, await readFile(path, "utf8"));
            }
        }
    }
    for (const file of ["src/index.ts", "src/platform/format.ts", "build/target.d.ts", "command/main.ts"]) {
        assert.ok(roots.has(file), file);
    }
    checkTargetReads(roots);
});

test("a folder imports only from earlier ones, and nothing is declared without a use", async () => {
    const files = new Map();
    for (const path of await filesOf("src")) {
        if (path.endsWith(".ts")) {
            files.set(path.slice(4), await readFile(path, "utf8"));
        }
    }
    checkStructure(rules, files);
    assert.deepEqual(unused(files), []);
});

test("the rules refuse a later folder and a stage of the frontend that a program does not refer to", () => {
    const from = path => `import type { A } from "${path}";`;
    inspect(rules, "emit/a.ts", from("../selection/links.js") + from("@core/bodies/body"));
    inspect(rules, "layout/release.ts", from("@source/facts"));
    for (const [file, path] of [
        ["layout/a.ts", "@source/facts"],
        ["selection/options.ts", "@source/facts"],
        ["emit/adapters/runtime.ts", "@source/facts/private"],
        ["layout/release.ts", "@source/facts/private"],
        ["selection/a.ts", "../emit/body.js"],
        ["printer/a.ts", "../emit/slots/operand.js"],
        ["printer/a.ts", "../layout/layout.js"],
        ["tree/a.ts", "@core/bodies/body"],
        ["emit/a.ts", "@typing/check"],
        ["emit/a.ts", "@names/resolution/scopes"],
    ]) {
        assert.throws(() => inspect(rules, file, from(path)), /imports/);
    }
});

function checkImports(file, source, entries) {
    const folder = posix.dirname(file);
    for (const name of relativeImports(file, source)) {
        const path = posix.join(folder, name);
        if (posix.dirname(path) === folder || path === "src/platform/format.js") {
            continue;
        }
        const paths = [path, path.replace(/\.js$/, ".ts"), path + ".ts"];
        assert.ok(
            paths.some(p => entries.has(p)),
            file + " imports private or missing " + name,
        );
    }
}

test("each source folder names its public entries and other folders use only those files", async () => {
    const page = await readFile("design/hld/01-output.md", "utf8");
    const table = page.split("| Module folder | Public files |\n")[1].split("\n\n")[0];
    const files = (await Promise.all(folders.filter(f => f !== "test").map(filesOf))).flat();
    const sources = new Set(files.filter(file => /\.(ts|js|mjs)$/.test(file)));
    const entries = new Set(),
        modules = new Set();
    for (const row of table.split("\n").slice(1)) {
        const [folder, ...names] = [...row.matchAll(/`([^`]+)`/g)].map(m => m[1]);
        assert.ok(!modules.has(folder), row);
        modules.add(folder);
        for (const name of names) {
            const path = folder + "/" + name;
            assert.ok(!name.includes("/") && sources.has(path) && !entries.has(path), row);
            entries.add(path);
        }
    }
    assert.deepEqual(modules, new Set([...sources].map(posix.dirname)));
    for (const file of sources) {
        checkImports(file, await readFile(file, "utf8"), entries);
    }
    const sample = 'export type { T } from "../b/value.js";';
    checkImports("a/main.ts", sample, new Set(["b/value.ts"]));
    assert.throws(() => checkImports("a/main.ts", sample, new Set()), /private/);
});

test("the files are the ones in the design", async () => {
    const { written, planned, open, fixtures } = listing(await readFile("design/hld/01-output.md", "utf8"));
    const files = (await Promise.all(folders.map(filesOf))).flat();
    const listed = new Set(written);
    const input = file => /\.(?:ts|mojo|txt|json)$/.test(file) && fixtures.some(folder => file.startsWith(folder));
    assert.deepEqual(
        files.filter(file => !listed.has(file) && !input(file) && !open.some(folder => file.startsWith(folder))),
        [],
        "not in the design, or still marked as not written",
    );
    assert.deepEqual(
        written.filter(file => !files.includes(file)),
        [],
        "in the design, but there is no such file",
    );
    assert.equal(new Set([...written, ...planned]).size, written.length + planned.length);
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

test("at most twenty direct units per folder and five inputs and 120 lines per function", async () => {
    const files = (await Promise.all(folders.map(filesOf))).flat();
    directUnits(files);
    const limit = Array.from({ length: 20 }, (_, i) => "src/f" + i + ".ts");
    directUnits([...limit, "src/f1.mojo", "src/f1.test.mjs", "src/a/f20.ts"]);
    assert.throws(() => directUnits([...limit, "src/f20.ts"]), /21 units/);
    for (const file of files) {
        if (/\.(mjs|ts|js)$/.test(file)) {
            checkFunctions(file, await readFile(file, "utf8"));
        }
        if (file.endsWith(".mojo")) {
            checkMojo(file, await readFile(file, "utf8"));
        }
    }
    const args = "mut self, a: Tuple[Int, Int], b: Int, c: Int, d: Int, e: Int";
    checkMojo("a", "def f[T: Movable, //](\n    " + args + "\n): pass");
    assert.throws(() => checkMojo("a", "def f(" + args + ", g: Int): pass"), /6 inputs/);
    assert.throws(() => checkMojo("a", "def f():\n" + "    pass\n".repeat(120)), /121 lines/);
});

test("no authored file is longer than 1050 lines", async () => {
    const over = [];
    for (const path of (await Promise.all(folders.map(filesOf))).flat()) {
        if (!/\.(ts|mjs|js|mojo|c)$/.test(path)) {
            continue;
        }
        const lines = countLines(await readFile(path, "utf8"));
        if (lines > 1050) {
            over.push(`${path}: ${lines}`);
        }
    }
    assert.deepEqual(over, [], "files over 1050 lines");
});

// The rules G1 and G7 of LLD 03, section 5.
test("only the owners of loans make them, and no output casts one", async () => {
    const lending = [];
    for (const path of (await filesOf("src/emit")).filter(path => path.endsWith(".ts"))) {
        if (/runtimeLend(mut|state)?\b/.test(await readFile(path, "utf8"))) {
            lending.push(path);
        }
    }
    assert.deepEqual(
        lending.sort(),
        ["adapters/apply", "frame/held"].map(name => `src/emit/${name}.ts`),
    );
    assert.doesNotMatch(await readFile("src/tree/intrinsic.ts", "utf8"), /cast/);
});

test("the empty mutable origin can name no place", async () => {
    const source = await readFile("runtime/storage/place.mojo", "utf8");
    assert.deepEqual(
        source.split("\n").filter(line => /\bEmptyChange\b/.test(line)),
        ["comptime EmptyChange = origin_of().unsafe_mut_cast[True]()"],
    );
});

function interiorHelper(line) {
    return /\bruntimeWithin(?:mut|text)?\b|["']within(?:mut|text)?["']/.test(line);
}

test("a second caller or direct runtime name cannot escape the interior loan inventory", () => {
    assert.ok(interiorHelper("return applied(link, runtimeWithinmut, other, field)"));
    assert.ok(interiorHelper('new RuntimeName(file, "withinmut", false)'));
    assert.ok(interiorHelper("return runtimeCall2(link, runtimeWithin, other, field)"));
    assert.ok(!interiorHelper("runtimeLendmut"));
});

test("only the one writer of named origins can request the interior loan helpers", async () => {
    const uses = [];
    for (const path of (await filesOf("src")).filter(file => file.endsWith(".ts")).sort()) {
        for (const line of (await readFile(path, "utf8")).split("\n")) {
            if (interiorHelper(line)) {
                uses.push([path, line.trim()]);
            }
        }
    }
    assert.deepEqual(uses, [
        [
            "src/emit/expressions/origins.ts",
            'import { runtimeLendany, runtimeWithin, runtimeWithinmut, runtimeWithintext } from "../../runtime/catalog.js";',
        ],
        ["src/emit/expressions/origins.ts", "const text = applied(link, runtimeWithintext, origin, span);"],
        [
            "src/emit/expressions/origins.ts",
            "return applied(link, held.same(heldChange) ? runtimeWithinmut : runtimeWithin, origin, value);",
        ],
        ["src/runtime/catalog.ts", 'export const runtimeWithinmut = new RuntimeName(placeFile, "withinmut", false);'],
        ["src/runtime/catalog.ts", 'export const runtimeWithintext = new RuntimeName(placeFile, "withintext", false);'],
        ["src/runtime/catalog.ts", 'export const runtimeWithin = new RuntimeName(placeFile, "within", false);'],
    ]);
});

test("only the present optional can widen a read in the native runtime", async () => {
    const uses = [];
    for (const path of (await filesOf("runtime")).filter(file => file.endsWith(".mojo"))) {
        for (const line of (await readFile(path, "utf8")).split("\n")) {
            if (/\bwithin(?:mut|text)?\b/.test(line)) {
                uses.push([path, line.trim()]);
            }
        }
    }
    assert.deepEqual(uses, [
        [
            "runtime/storage/place.mojo",
            "def within[O: ImmOrigin, T: AnyType, P: ImmOrigin](ref[P] place: T) -> Pointer[T, O]:",
        ],
        [
            "runtime/storage/place.mojo",
            "def withinmut[O: MutOrigin, T: AnyType, P: MutOrigin](ref[P] place: T) -> Pointer[T, O]:",
        ],
        ["runtime/storage/place.mojo", "def withintext[O: ImmOrigin](text: StringSpan) -> StringSpan[O]:"],
        ["runtime/storage/place.mojo", "return within[O](place.value())"],
    ]);
});

test("lowering §22.1 and §22.1.2 reserve untracked origins for raw pointers", async () => {
    const uses = [];
    for (const path of (await filesOf("src")).filter(file => file.endsWith(".ts")).sort()) {
        const source = await readFile(path, "utf8");
        for (const line of source.split("\n")) {
            if (line.includes("Untracked")) {
                uses.push([path, line.trim()]);
            }
        }
    }
    const runtime = "src/emit/adapters/runtime.ts";
    const typing = "src/emit/types/typing.ts";
    const names = "src/tree/intrinsic.ts";
    assert.deepEqual(uses, [
        [runtime, 'import { intrinsicInt, intrinsicUntracked } from "../../tree/intrinsic.js";'],
        [runtime, "origins.append(link.plain(intrinsicUntracked));"],
        [typing, "intrinsicUntracked,"],
        [typing, "intrinsicUntrackedRead,"],
        // The object of a function value is a block of its own. Its release is written.
        [typing, "const from = link.plain(intrinsicUntrackedRead);"],
        [typing, "const from = link.plain(intrinsicUntracked);"],
        // The type of a raw pointer in the signature that a native function has to have.
        [
            "src/selection/native.ts",
            'return element === "" ? "" : around("Pointer", concat(element, ", MutUntrackedOrigin"));',
        ],
        [names, 'export const intrinsicUntracked = new Intrinsic("MutUntrackedOrigin");'],
        [names, 'export const intrinsicUntrackedRead = new Intrinsic("ImmUntrackedOrigin");'],
        [names, 'name === "MutUntrackedOrigin" ||'],
        [names, 'name === "ImmUntrackedOrigin" ||'],
    ]);
    assert.match(
        await readFile(runtime, "utf8"),
        /function spanAddress\((?:(?!\n}).)*\n    origins\.append\(link\.plain\(intrinsicUntracked\)\);/s,
    );
    assert.match(
        await readFile(typing, "utf8"),
        /if \(rawPointer\(layout\)\) \{[^}]*link\.plain\(intrinsicUntracked\)/,
    );
});

test("the installed runtime contains every module imported by the catalog and runtime", async () => {
    const folder = "dist/mojo/tsonic_runtime";
    const names = new Set((await filesOf(folder)).map(path => path.slice(folder.length + 1)));
    const modules = await readFile("src/runtime/files.ts", "utf8");
    for (const [, name] of modules.matchAll(/"tsonic_runtime\.(\w+)"/g)) {
        assert.ok(names.has(name + ".mojo"), name);
    }
    for (const file of names) {
        const text = await readFile(folder + "/" + file, "utf8");
        for (const [, name] of text.matchAll(/^\s*from \.(\w+) import/gm)) {
            assert.ok(names.has(name + ".mojo"), file + " imports " + name);
        }
    }
});

test("native projections preserve the origin of their storage", async () => {
    for (const [module, names] of [
        ["collections/slice", ["viewlist", "viewarray"]],
        ["sharing/block", ["at", "lendmaybebox"]],
        ["storage/place", ["lend", "lendmut", "placeas", "lendmaybe", "_lendinterior", "_lendstate"]],
        ["storage/arm", ["unionarm"]],
        ["storage/object", ["objectof", "known", "viewobject", "knownview"]],
        ["storage/packed", ["packedat"]],
        ["storage/slots", ["readslot", "editslot", "inspectcell", "accesscell", "exclusivecell"]],
    ]) {
        const path = "runtime/" + module + ".mojo";
        const lines = (await readFile(path, "utf8")).split("\n");
        for (const name of names) {
            const [line] = lines.filter(row => row.trimStart().startsWith("def " + name + "["));
            assert.ok(line, path + " " + name);
            assert.match(line, /\bO: (?:Imm|Mut)?Origin\b/);
            assert.doesNotMatch(line, /AnyOrigin|UntrackedOrigin|\b(?:Around|Read|Change)\b/);
            const result = line.split(" -> ")[1];
            assert.match(result, /\bO\b|^type_of\(/);
        }
    }
});
