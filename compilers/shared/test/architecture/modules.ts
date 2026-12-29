// The skeleton owns file membership. The HLD names the files exposed to other modules.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { posix } from "node:path";
import { frontend } from "./structure.ts";

function readMap(): Map<string, Set<string>> {
    const map = new Map<string, Set<string>>();
    const text = readFileSync("design/hld/modules.md", "utf8");
    const start = text.indexOf("| Module | Responsibility | Public files | Tests |");
    assert.ok(start >= 0, "Missing compiler module map");
    for (const row of text.slice(start).split("\n\n")[0]!.split("\n").slice(2)) {
        const [folder, owns, exposed, tests] = row.slice(2, -2).split(" | ");
        assert.ok(folder && owns && exposed && tests, row);
        assert.ok(!map.has(folder), "Duplicate module " + folder);
        assert.ok(statSync("test/" + tests).isDirectory(), tests);
        const names = exposed === "—" ? [] : exposed.split(" ");
        const paths = new Set(names.map(name => posix.join(folder, name + ".ts")));
        assert.equal(paths.size, names.length, folder + " has duplicate files");
        map.set(folder, paths);
    }
    return map;
}

const modules = readMap();

export function checkModuleOrder(graph: ReadonlyMap<string, ReadonlySet<string>>): void {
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

// Only files directly in the same folder count.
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
        subject(folder, files);
    }
    subject("tests/programs/comparisons/libraries", new Set(["one.json", "one.LICENSE"]), 1);
    assert.throws(() => subject("test", new Set(["a.test.mjs"])), /needs a subject/);
}

// Every file is counted, even when no entry imports it.
export function checkMap(files: readonly string[]): void {
    const directories = new Set<string>();
    const byModule = new Map<string, Set<string>>();
    for (const file of files) {
        const folder = posix.dirname(file);
        const group = byModule.get(folder) ?? new Set<string>();
        group.add(file);
        byModule.set(folder, group);
    }
    assert.deepEqual(new Set(byModule.keys()), new Set(modules.keys()), "skeleton and module map");
    const hld = readFileSync("design/HLD.md", "utf8");
    const start = hld.indexOf("## 2. Folders");
    const end = hld.indexOf("\n## 3. Data", start);
    assert.ok(start >= 0 && end > start, "HLD section 2 and its following heading");
    const order = hld.slice(start, end);
    assert.deepEqual(
        [...order.matchAll(/^\| ([a-z]+) \|/gm)].map(row => row[1]),
        frontend.folders,
    );
    for (const [folder, exposed] of modules) {
        const group = byModule.get(folder)!;
        subject(folder, group);
        for (const file of exposed) {
            assert.ok(group.has(file), "Missing public file " + file);
        }
        for (let parent = folder; parent !== "."; parent = posix.dirname(parent)) {
            directories.add(parent);
        }
    }
    const actual = readdirSync("src", { recursive: true, withFileTypes: true })
        .filter(row => row.isDirectory())
        .map(row => posix.join(row.parentPath.replaceAll("\\", "/"), row.name).slice(4));
    assert.deepEqual(new Set(actual), directories);
}

export function checkImport(source: string, target: string): void {
    const from = posix.dirname(source),
        to = posix.dirname(target);
    if (from === to) {
        return;
    }
    const destination = modules.get(to);
    assert.ok(modules.has(from) && destination, source + " imports an unknown module " + target);
    assert.ok(destination.has(target), source + " imports private " + target);
}

export function checkBoundaries(): void {
    assert.throws(() => checkImport("typing/choices/operands.ts", "typing/calls/candidates.ts"), /private/);
    assert.throws(
        () =>
            checkModuleOrder(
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
