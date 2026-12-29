// LLD 16. Core team approval applies to our multi-target libraries only.
import assert from "node:assert/strict";
import { globSync, readdirSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";

function targetFiles(root, source, settings) {
    const { targets, files: pattern = "{path}.{target}" } = settings;
    const names = Array.isArray(targets) ? targets : Object.keys(targets);
    if (names.length < 2) {
        return [];
    }
    // Match the nonempty module path in command/package/files.ts original().
    const parts = posix.normalize(pattern).replace(/\/$/, "").split("{path}");
    assert.equal(parts.length, 2, "Expected one {path} in the files setting");
    const atRoot = posix.join(settings.source ?? "src", ".") === ".";
    const forms = names.map(target => {
        const [before, after] = parts.map(part => part.replace("{target}", target));
        const output = targets[target]?.output ?? settings.output ?? "out/{target}";
        const folder = posix.join(output.replace("{target}", target), "/");
        return { before, after: after + ".ts", folder };
    });
    const files = sourceFiles(join(root, source));
    return files.filter(file => {
        const form = forms.find(
            ({ before, after }) =>
                file.startsWith(before) && file.endsWith(after) && file.length > before.length + after.length,
        );
        return form && (!atRoot || !file.startsWith(form.folder));
    });
}

function sourceFiles(source, folder = "") {
    const files = [];
    for (const entry of readdirSync(join(source, folder), { withFileTypes: true })) {
        const path = posix.join(folder, entry.name);
        if (!entry.isDirectory()) {
            files.push(path);
        } else if (entry.name !== "node_modules" && !entry.name.startsWith(".")) {
            files.push(...sourceFiles(source, path));
        }
    }
    return files;
}

function packageFiles(root, manifest) {
    const settings = JSON.parse(readFileSync(join(root, manifest), "utf8"));
    const source = posix.join(posix.dirname(manifest), settings.source ?? "src");
    return targetFiles(root, source, settings).map(file => posix.join(source, file));
}

function checkApprovals(files, approvals) {
    const remaining = new Set(files);
    for (const { path, decision, measurements, tests } of approvals) {
        assert(remaining.delete(path), "Stale or duplicate target file approval for " + path);
        for (const [key, value] of Object.entries({ decision, measurements, tests })) {
            assert(typeof value === "string" && value.trim(), "Missing " + key + " for " + path);
        }
    }
    assert.deepEqual([...remaining].sort(), [], "Target files without core team approval");
}

export function checkTargetFiles(root, approvals) {
    const packages = globSync(
        ["*/tsonic.json", "modules/*/*/tsonic.json", "platform/*/tsonic.json", "packages/*/tsonic.json"],
        { cwd: root },
    ).map(path => path.replaceAll("\\", "/"));
    checkApprovals(
        packages.flatMap(manifest => packageFiles(root, manifest)),
        approvals,
    );
}
