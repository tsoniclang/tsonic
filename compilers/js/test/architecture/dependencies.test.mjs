import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const internal = new Map([["../shared", "@tsonic/host"]]);
for (const name of [
    "node-js",
    "common",
    "platform-js",
    "platform-rust",
    "platform-csharp",
    "platform-mojo",
    "service",
]) {
    const folder = name === "node-js" ? "modules/node/js" : name.replace(/^platform-/, "platform/");
    internal.set("../../libs/" + folder, "@tsonic/" + name);
}
const registry = new Set(["typescript"]);
const fields = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];
const read = async name => JSON.parse(await readFile(new URL("../../" + name, import.meta.url), "utf8"));

function inventory(manifest, lock) {
    assert.equal(lock.lockfileVersion, 3);
    const packages = lock.packages;
    assert.equal(packages[""].name, manifest.name);
    const names = new Set();
    const errors = new Set();
    function record(name) {
        names.add(name);
        const packageRow = packages["node_modules/" + name];
        if (
            registry.has(name) &&
            packageRow?.integrity &&
            !packageRow.hasInstallScript &&
            packageRow.resolved ===
                "https://registry.npmjs.org/" +
                    name +
                    "/-/" +
                    name.split("/").at(-1) +
                    "-" +
                    packageRow.version +
                    ".tgz"
        ) {
            return;
        }
        if (
            !packageRow?.link ||
            internal.get(packageRow.resolved) !== name ||
            packages[packageRow.resolved]?.name !== name
        ) {
            errors.add(name);
        }
    }
    for (const field of fields) {
        assert.deepEqual(packages[""][field], manifest[field], field);
    }
    for (const [path, row] of Object.entries(packages)) {
        if (path.includes("node_modules/")) {
            const name = path.split("node_modules/").at(-1);
            record(name);
            if (path !== "node_modules/" + name || (!row.link && !registry.has(name))) {
                errors.add(name);
            }
        } else if (path && internal.get(path) !== row.name) {
            errors.add(path);
        }
        if (path && row.name) {
            record(row.name);
        }
        for (const field of fields) {
            for (const [name, spec] of Object.entries(row[field] ?? {})) {
                record(name);
                if (spec.startsWith("npm:")) {
                    errors.add(spec);
                }
            }
        }
        for (const name of row.bundleDependencies ?? row.bundledDependencies ?? []) {
            record(name);
        }
    }
    return { names: [...names].sort(), errors: [...errors].sort() };
}

test("all direct and transitive packages meet the JavaScript dependency rules", async t => {
    const { names, errors } = inventory(await read("package.json"), await read("package-lock.json"));
    t.diagnostic(names.join(", "));
    assert.deepEqual(errors, []);
});

test("the package inventory includes nested packages and aliases", () => {
    const packages = {
        "": { name: "example" },
        "../shared": { name: "@tsonic/host", dependencies: { alias: "npm:other@1" } },
        "node_modules/@tsonic/host": { link: true, resolved: "../shared" },
        "node_modules/@tsonic/host/node_modules/alias": { name: "other" },
    };
    const result = inventory(packages[""], { lockfileVersion: 3, packages });
    assert.deepEqual(result.errors, ["alias", "npm:other@1", "other"]);
});
