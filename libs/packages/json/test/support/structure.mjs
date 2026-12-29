import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";

export function checkStructure(root) {
    const read = file => readFileSync(join(root, file), "utf8");
    const design = read("design/LLD.md");
    const names = text => [...text.matchAll(/`([^`]+)`/g)].map(match => match[1]);
    const table = heading => design.split(heading)[1].split("\n\n")[0].split("\n").slice(2);
    const modules = table("| Module folder |").map(line => line.split(" | ").map(names));
    const files = ["src", "test"].flatMap(folder =>
        readdirSync(join(root, folder), { recursive: true, withFileTypes: true })
            .filter(row => row.isFile())
            .map(row =>
                posix.join(folder, row.parentPath.slice(join(root, folder).length), row.name).replaceAll("\\", "/"),
            ),
    );
    const listed = [...design.matchAll(/^\| ((?:src|test)\/[^ ]+) \|/gm)].map(match => match[1]);
    for (const line of table("| Test folder |")) {
        const [folder, ...cases] = names(line);
        for (const file of cases) {
            assert.equal(posix.dirname(file), folder);
            listed.push(file);
        }
    }
    assert.deepEqual(files.sort(), listed.sort(), "File inventory in design/LLD.md");
    const { folders, edges } = inventory(files, read);
    assert.equal(modules.length, 1);
    const [[folder], , imports, published, , tests] = modules[0];
    assert.equal(folder, "src");
    assert.deepEqual(imports, []);
    assert.deepEqual(
        tests.toSorted(),
        [...folders.keys()].filter(name => name.startsWith("test/") && name !== "test/support").sort(),
    );
    const manifest = JSON.parse(read("tsonic.json"));
    assert.deepEqual(
        [...edges.keys()].sort(),
        [...published, ...manifest.internal.map(name => name + ".ts")].map(name => folder + "/" + name).sort(),
    );
    checkEdges(edges);
}

function inventory(files, read) {
    const folders = new Map(),
        edges = new Map();
    for (const file of files) {
        const folder = posix.dirname(file);
        assert.notEqual(folder, "test", file + " needs a subject");
        for (const part of folder.split("/")) {
            assert.ok(!["internal", "misc", "common", "helpers"].includes(part), folder);
            if (part === "support") {
                assert.equal(folder, "test/support");
            }
        }
        if (!folders.has(folder)) {
            folders.set(folder, new Set());
        }
        folders.get(folder).add(posix.basename(file).replace(/(?:\.(?:rules|test|d))?\.[^.]+$/, ""));
        const text = read(file),
            lines = text.split("\n").length - Number(text.endsWith("\n"));
        assert.ok(lines <= 1050, file + " has " + lines + " lines, limit 1050");
        if (file.startsWith("src/") && /\.(mjs|mojo)$/.test(file)) {
            assert.doesNotMatch(text, /^\s*(?:import|from)\b/m, file + " must read text without other modules");
        }
        if (file.startsWith("src/") && file.endsWith(".ts")) {
            const imports = [...text.matchAll(/^import\b[^;]*?\bfrom\s+"([^"]+)";/gm)].map(([, name]) => {
                assert.ok(name.startsWith("./"), file + " imports " + name);
                return posix.join(folder, name + ".ts");
            });
            edges.set(file, imports);
        }
    }
    for (const [folder, units] of folders) {
        assert.ok(units.size <= 20, folder + " has " + units.size + " units, limit 20");
        const counts = new Map();
        for (const unit of units) {
            const word = unit.split("-")[0];
            counts.set(word, 1 + (counts.get(word) ?? 0));
            assert.ok(counts.get(word) < 3, folder + " needs a folder for " + word);
        }
    }
    return { folders, edges };
}

function checkEdges(edges) {
    const visiting = new Set(),
        done = new Set();
    function visit(path) {
        assert.ok(edges.has(path), "Missing module " + path);
        if (done.has(path)) {
            return;
        }
        assert.ok(!visiting.has(path), "Import cycle through " + path);
        visiting.add(path);
        for (const next of edges.get(path)) {
            visit(next);
        }
        visiting.delete(path);
        done.add(path);
    }
    for (const file of edges.keys()) {
        visit(file);
    }
}
