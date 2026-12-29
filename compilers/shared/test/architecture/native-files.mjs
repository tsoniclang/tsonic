import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const source = /\.(?:cs|csx|rs|mojo|🔥|c|h)$/i;
const forbidden = /\.(?:c|h)$/i;

function nativeSource(path) {
    return source.test(path) || (path.startsWith("platform/js/src/") && path.endsWith(".js"));
}

// A release source snapshot can arrive without Git metadata.
function snapshot(root, separate, prefix = "") {
    const files = [];
    for (const entry of readdirSync(join(root, prefix), { withFileTypes: true })) {
        const path = prefix + entry.name;
        if (entry.isDirectory()) {
            if (separate(path)) {
                continue;
            }
            if (entry.name === "node_modules" || entry.name === ".pixi") {
                continue;
            }
            if (!prefix && [".analysis", ".temp", "dist", "target"].includes(path)) {
                continue;
            }
            files.push(...snapshot(root, separate, path + "/"));
        } else if (nativeSource(path)) {
            files.push(path);
        }
    }
    return files;
}

function paths(root, separate) {
    const repository = resolve(import.meta.dirname, "../../../..");
    const local = relative(repository, root).replaceAll("\\", "/");
    const component = /^(?:libs(?:\/modules\/(?:js|node)\/(?:js|native))?|compilers\/(?:js|csharp|mojo|rust))$/.test(
        local,
    );
    if (!existsSync(join(component ? repository : root, ".git"))) {
        return snapshot(root, separate);
    }
    // Include new files before git add. A tracked file remains visible even if ignored later.
    const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
        cwd: root,
        encoding: "utf8",
        maxBuffer: 16 * 1024 * 1024,
    });
    return files.split("\0").filter(path => nativeSource(path) && !separate(path));
}

export function nativeFiles(root, separate = () => false) {
    return paths(root, separate)
        .sort()
        .map(path => {
            const file = join(root, path);
            assert.ok(lstatSync(file).isFile(), path + " must be a regular file");
            const bytes = readFileSync(file);
            let lines = bytes.length > 0 && bytes.at(-1) !== 10 ? 1 : 0;
            for (const byte of bytes) {
                if (byte === 10) {
                    lines += 1;
                }
            }
            return [path, lines, createHash("sha256").update(bytes).digest("hex")];
        });
}

// The owning project supplies both lists independently of this scan.
export function checkNativeFiles(root, approved, remaining, separate) {
    const expected = new Map();
    for (const row of approved) {
        const [path, lines, digest, decision] = row;
        assert.equal(row.length, 4, path);
        assert.ok(typeof decision === "string" && decision.trim(), path + " needs a core decision");
        assert.ok(!forbidden.test(path), path + " cannot be approved");
        assert.ok(!expected.has(path), "Duplicate native file " + path);
        expected.set(path, [path, lines, digest]);
    }
    for (const row of remaining) {
        const [path] = row;
        assert.equal(row.length, 3, path);
        assert.ok(!expected.has(path), "Duplicate native file " + path);
        expected.set(path, row);
    }
    for (const row of nativeFiles(root, separate)) {
        const [path] = row;
        assert.ok(expected.has(path), "Unlisted native file " + path);
        assert.deepEqual(row, expected.get(path), "Changed native file " + path);
        expected.delete(path);
    }
    assert.deepEqual([...expected.keys()], [], "Missing native files");
}
