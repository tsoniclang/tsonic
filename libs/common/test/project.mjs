import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const compiler = process.env.TSONIC_COMPILER;
const entry = compiler
    ? pathToFileURL(resolve(compiler, "dist/index.js"))
    : new URL("../../../compilers/shared/dist/index.js", import.meta.url);
const api = await import(entry);

// Use the portable modules during evaluation. Only the requested platform
// descriptions can supply platform: imports. Never synthesize declarations.
export function check(modules, roots, platform = "csharp", ambient = [], expected = null) {
    const p = api.createProject(false);
    api.limitSource(p, 256, 67108864, 4000000, 1000);
    api.limitAnalysis(p, 512, 500000000, 100000);
    api.limitEvaluation(p, 500000000, 256, 536870912);
    api.nativeEnding(p, platform === "rust" ? ".rs" : ".cs");
    const loaded = new Set();
    function load(owner, file) {
        const key = owner + "/" + file;
        if (loaded.has(key)) {
            return true;
        }
        const path = new URL("../../" + owner.replace(/^platform-/, "platform/") + "/src/" + file, import.meta.url);
        const text = owner === "common" ? modules.get(file) : undefined;
        if (text === undefined && !existsSync(path)) {
            return false;
        }
        api.addModule(p, owner, file, text === undefined ? readFileSync(path) : Buffer.from(text));
        loaded.add(key);
        return true;
    }
    for (const spec of ambient) {
        if (spec === ambient[0]) {
            api.beginAutoImports(p, "common", "settings.json", 0, 1024);
        }
        api.useAmbient(p, "common", spec, "settings.json", 0, spec.length);
    }
    for (const file of roots) {
        assert.ok(load("common", file), file);
        api.addRoot(p, "common", file);
    }
    for (;;) {
        const wanted = api.wantedModules(p);
        if (wanted.state !== "open" || wanted.rows.length === 0) {
            break;
        }
        for (const { instance, specifier, path } of wanted.rows) {
            if (path !== null) {
                if (!load(instance, path)) {
                    api.answerMissing(p, instance, path);
                }
                continue;
            }
            const owner = specifier.startsWith("platform:") ? "platform-" + platform : "common";
            const file = specifier.slice(specifier.indexOf(":") + 1) + ".ts";
            if (/^(platform|common):/u.test(specifier) && load(owner, file)) {
                api.mapModule(p, instance, specifier, owner, file);
            } else {
                api.answerUnknown(p, instance, specifier, "No native reader in the source-only probe");
            }
        }
    }
    const { program, issue, limit, diagnostics } = api.checkSource(p);
    const details = JSON.stringify(
        [
            issue,
            limit,
            diagnostics
                .map(d => [d.code, d.site.path, d.site.line + 1, d.site.column + 1, d.site.text?.slice(0, 48), d.hint])
                .slice(0, 50),
        ],
        (_, value) => (typeof value === "bigint" ? value.toString() : value),
    );
    assert.equal(program !== null, expected === null, details);
    if (expected !== null) {
        assert.ok(
            diagnostics.some(d => d.code === expected),
            details,
        );
    }
}
