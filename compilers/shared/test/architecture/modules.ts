// The map decides the permitted edges between modules. The parts decide which module owns each file.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { posix } from "node:path";
import { frontend } from "./structure.ts";

interface Module {
    uses: Set<string>;
    publicFiles: Set<string>;
    files: Set<string>;
    parts: Set<string>;
}

function words(value: string): string[] {
    return value === "—" ? [] : value.split(" ");
}

function readMap(): Map<string, Module> {
    const map = new Map<string, Module>();
    const text = readFileSync("design/legacy/lld/README.md", "utf8");
    const start = text.indexOf("| Folder | Owns | May import | Public files | Private files | Parts | Tests |");
    assert.ok(start >= 0, "Missing compiler module map");
    for (const row of text.slice(start).split("\n\n")[0]!.split("\n").slice(2)) {
        const [folder, owns, imports, exposed, local, parts, tests] = row.slice(2, -2).split(" | ");
        assert.ok(folder && owns && imports && exposed && local && parts && tests, row);
        assert.ok(!map.has(folder), "Duplicate module " + folder);
        assert.ok(statSync("test/" + tests).isDirectory(), tests);
        const uses = new Set(words(imports).map(name => folder.split("/")[0] + "/" + name));
        const paths = (names: string) => words(names).map(name => posix.join(folder, name + ".ts"));
        const publicFiles = new Set(paths(exposed));
        const files = new Set([...publicFiles, ...paths(local)]);
        assert.equal(files.size, words(exposed).length + words(local).length, folder + " has duplicate files");
        map.set(folder, { uses, publicFiles, files, parts: new Set(words(parts)) });
    }
    return map;
}

const modules = readMap();

function ordered(graph: ReadonlyMap<string, ReadonlySet<string>>): void {
    const done = new Set<string>(),
        active = new Set<string>();
    function walk(name: string): void {
        if (done.has(name)) {
            return;
        }
        assert.ok(!active.has(name), "Module cycle " + [...active, name].join(" -> "));
        active.add(name);
        const next = graph.get(name);
        assert.ok(next, "Unknown module " + name);
        for (const other of next) {
            walk(other);
        }
        active.delete(name);
        done.add(name);
    }
    for (const name of graph.keys()) {
        walk(name);
    }
}

function subject(folder: string, files: Set<string>, limit = 20): void {
    const unit = (file: string) => posix.basename(file).split(".")[0]!;
    const units = new Set([...files].map(unit));
    const repeated = new Map<string, number>();
    assert.ok(units.size <= limit, folder + " has " + units.size + " units, limit " + limit);
    assert.notEqual(folder, "test", "A test needs a subject");
    for (const part of folder.split("/")) {
        assert.ok(!["internal", "misc", "common", "helpers"].includes(part), folder);
        if (part === "support") {
            assert.ok(folder.startsWith("test/"), folder);
        }
    }
    for (const name of units) {
        const first = name.split("-")[0]!;
        const count = (repeated.get(first) ?? 0) + 1;
        assert.ok(count < 3, folder + " needs a folder for " + first);
        repeated.set(first, count);
    }
}

// Only files directly in the same folder count. The numbered chapters are one document.
export function checkFolders(roots: string[]): void {
    const byFolder = new Map<string, Set<string>>();
    for (const root of roots) {
        for (const item of readdirSync(root, { recursive: true, withFileTypes: true })) {
            if (!item.isFile()) {
                continue;
            }
            const folder = item.parentPath.replaceAll("\\", "/");
            // The programs of one file of cases stand together, however many they are.
            if (folder.startsWith("test/cases/corpus/") && item.name.endsWith(".ts")) {
                continue;
            }
            const files = byFolder.get(folder) ?? new Set<string>();
            files.add(item.name);
            byFolder.set(folder, files);
        }
    }
    for (const [folder, files] of byFolder) {
        subject(folder, files, folder === "design/legacy/lld" ? 30 : 20);
    }
    subject("tests/programs/comparisons/libraries", new Set(["one.json", "one.LICENSE"]), 1);
    assert.throws(() => subject("test", new Set(["a.test.mjs"])), /needs a subject/);
}

// Every file is counted, even when no entry imports it.
export function checkMap(owners: ReadonlyMap<string, string>): void {
    const directories = new Set<string>();
    const listed = new Set<string>();
    const order = readFileSync("design/HLD.md", "utf8").split("## 2. Folders")[1]!.split("Beside")[0]!;
    assert.deepEqual(
        [...order.matchAll(/^\| ([a-z]+) \|/gm)].map(row => row[1]),
        frontend.folders,
    );
    for (const [folder, mod] of modules) {
        assert.ok(mod.files.size, "Empty module " + folder);
        subject(folder, mod.files);
        if (folder !== ".") {
            directories.add(folder);
        }
        if (folder.includes("/")) {
            directories.add(posix.dirname(folder));
        }
        const parts = new Set<string>();
        for (const file of mod.files) {
            assert.equal(posix.dirname(file), folder, file);
            const part = owners.get(file);
            assert.ok(part, "No part owns " + file);
            parts.add(part);
            listed.add(file);
        }
        assert.deepEqual(parts, mod.parts, "Wrong parts for " + folder);
    }
    const actual = readdirSync("src", { recursive: true, withFileTypes: true })
        .filter(row => row.isDirectory())
        .map(row => posix.join(row.parentPath.replaceAll("\\", "/"), row.name).slice(4));
    assert.deepEqual(new Set(actual), directories);
    assert.deepEqual(new Set(owners.keys()), listed);
    ordered(new Map([...modules].map(([name, mod]) => [name, mod.uses])));
}

export function checkImport(source: string, target: string): void {
    const from = posix.dirname(source),
        to = posix.dirname(target);
    if (from === to) {
        return;
    }
    const subject = modules.get(from),
        destination = modules.get(to);
    assert.ok(subject && destination, source + " imports an unknown module " + target);
    const sameLayer = from.split("/")[0] === to.split("/")[0];
    if (sameLayer) {
        assert.ok(subject.uses.has(to), from + " cannot import " + to);
    }
    assert.ok(destination.publicFiles.has(target), source + " imports private " + target);
}

export function checkBoundaries(owners: ReadonlyMap<string, string>): void {
    const omitted = new Map(owners);
    omitted.delete("core/storage/slot.ts");
    assert.throws(() => checkMap(omitted), /No part owns core\/storage\/slot.ts/);
    assert.throws(() => checkMap(new Map(owners).set("core/storage/unlisted.ts", "00")), assert.AssertionError);
    assert.throws(() => checkImport("typing/choices/operands.ts", "typing/calls/candidates.ts"), /private/);
    assert.throws(() => checkImport("typing/calls/application.ts", "typing/choices/operands.ts"), /cannot import/);
    assert.throws(
        () =>
            ordered(
                new Map([
                    ["one", new Set(["two"])],
                    ["two", new Set(["one"])],
                ]),
            ),
        /Module cycle/,
    );
    assert.throws(() => subject("base", new Set(["one-a.ts", "one-b.ts", "one-c.ts"])), /folder for one/);
    assert.throws(
        () => subject("base", new Set(Array.from({ length: 21 }, (_, i) => i + ".ts"))),
        /21 units, limit 20/,
    );
}
