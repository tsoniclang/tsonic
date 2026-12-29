import {
    mkdtempSync,
    mkdirSync,
    readdirSync,
    writeFileSync,
    readFileSync,
    copyFileSync,
    rmSync,
    symlinkSync,
} from "node:fs";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { checkStructure } from "./structure.mjs";
const root = resolve(import.meta.dirname, "../..");
checkStructure(root);
const cli = process.env.TSONIC_JS;
const filters = process.argv.slice(2);
mkdirSync(join(root, ".temp"), { recursive: true });
const dir = mkdtempSync(join(root, ".temp/json-probes-"));
const driver = process.env.TSONIC_DRIVER;
const native = driver && (await import(pathToFileURL(resolve(driver))));
const runClient = native ? native.runClient : runJavaScript;
const memory = native && native.memoryCheck();
const builds = native
    ? [
          ["mojo", []],
          [memory.name, memory],
      ]
    : [["js", []]];

function runJavaScript(cwd) {
    mkdirSync(join(cwd, "node_modules/@tsonic"), { recursive: true });
    symlinkSync(root, join(cwd, "node_modules/@tsonic/json"), "dir");
    // Test the scanner cursor defensively with ill-formed host input.
    // Direct callers normally have to supply well-formed strings.
    const syntax = basename(cwd) === "syntax.ts";
    const project = syntax
        ? { targets: { js: { exports: { "src/main.ts": ["main", "badEscape"] } } } }
        : { main: "src/main.ts", targets: ["js"] };
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify(project));
    writeFileSync(
        join(cwd, "package.json"),
        JSON.stringify({ private: true, type: "module", dependencies: { "@tsonic/json": "*" } }),
    );
    const opts = { cwd, encoding: "utf8", timeout: 60000 };
    const build = cli ? spawnSync(process.execPath, [cli, "build"], opts) : spawnSync("tsonic", ["build", "js"], opts);
    if (build.error) {
        throw build.error;
    }
    if (build.status !== 0) {
        return { ok: false, buildCode: build.status, errors: build.stderr, output: build.stdout };
    }
    const args = syntax
        ? [
              "--input-type=module",
              "--eval",
              `
        import manifest from "./out/js/manifest.json" with { type: "json" };
        const { main, badEscape } = await import("./out/js/" + manifest.exports[0].module);
        main();
        badEscape('"' + String.fromCharCode(0xd800), "2 — unexpected end");
    `,
          ]
        : ["out/js/start.mjs"];
    const result = spawnSync(process.execPath, args, opts);
    if (result.error) {
        throw result.error;
    }
    return { ok: true, code: result.status, output: result.stdout, errors: result.stderr };
}

function checkDiagnostic(source, name, diagnostic) {
    const text = readFileSync(join(source, name.slice(0, -3) + ".txt"), "utf8").trim();
    if (text.startsWith("JSON ")) {
        const generator = readFileSync(join(root, "src/generate.ts"), "utf8").split("\n");
        const line = generator.findIndex(s => s.includes('throw new Error("' + text + '")')) + 1;
        assert.ok(line > 0, text);
        const lines = readFileSync(join(source, name), "utf8").split("\n");
        const caller = lines.findIndex(row => row.includes("parse<"));
        assert.ok(caller >= 0, name);
        const at = "src/main.ts:" + (caller + 1) + ":" + (lines[caller].indexOf("parse<") + 1);
        const [first, ...related] = diagnostic.trim().split("\n");
        assert.ok(first.startsWith(at + " CONST04 found Throw ") && first.endsWith(text), diagnostic);
        assert.ok(
            related.some(
                row => row.trimStart().startsWith("related ") && row.includes("src/generate.ts:" + line + ":"),
            ),
            diagnostic,
        );
    } else {
        assert.ok(diagnostic.includes(text), diagnostic);
    }
}

async function check(folder, options) {
    const clients = [];
    let count = 0;
    let failed = 0;
    for (const group of ["cases", "refused"]) {
        const source = join(root, "test", group);
        for (const name of readdirSync(source)
            .filter(name => name.endsWith(".ts"))
            .sort()) {
            if (filters.length && !filters.some(f => name.startsWith(f))) {
                continue;
            }
            count++;
            const cwd = join(dir, folder, name);
            mkdirSync(join(cwd, "src"), { recursive: true });
            copyFileSync(join(source, name), join(cwd, "src/main.ts"));
            try {
                const result = await runClient(cwd, root, options);
                const text = result.errors + result.output;
                if (group === "refused") {
                    assert.equal(result.ok, false, text);
                    assert.equal(result.buildCode, 1, text);
                    checkDiagnostic(source, name, text);
                } else {
                    assert.equal(result.ok, true, text);
                    assert.equal(result.code, 0, text);
                    assert.equal(result.output, "");
                    assert.equal(result.errors, "");
                    clients.push(readFileSync(join(source, name), "utf8"));
                }
                console.log("PASS", folder, name);
            } catch (error) {
                console.error("FAIL", folder, name, error.message);
                failed++;
            }
        }
    }
    console.log(folder, count - failed, "of", count, "cases passed");
    if (failed || !count) {
        process.exitCode = 1;
    } else if (!filters.length) {
        await checkPublicCalls(clients);
    }
}

try {
    for (const [folder, options] of builds) {
        await check(folder, options);
    }
} finally {
    rmSync(dir, { force: true, recursive: true });
}

async function checkPublicCalls(clients) {
    process.env.TSONIC_ROOT ??= resolve(root, "../../../compilers/shared");
    const reader = process.env.TSONIC_USES ?? resolve(root, "../../../compilers/js/test/support/uses.mjs");
    const { collectUses } = await import(pathToFileURL(reader));
    const used = new Set(
        collectUses(root, clients)
            .filter(row => row.module === "index.ts")
            .map(row => row.start),
    );
    const read = path => readFileSync(join(root, path), "utf8");
    const { internal } = JSON.parse(read("tsonic.json"));
    const modules = readdirSync(join(root, "src"), { recursive: true }).filter(
        path => path.endsWith(".ts") && !internal.includes(path.slice(0, -3)),
    );
    assert.deepEqual(modules, ["index.ts"], "Check client calls for each public module");
    const design = read("design/LLD.md");
    const source = read("src/index.ts");
    const declarations = [...source.matchAll(/^export .+/gm)];
    assert.ok(declarations.length, "No public functions found");
    for (const item of declarations) {
        const signature = /^export function (.+?) \{/.exec(item[0])?.[1];
        assert.ok(signature, "Unexpected public declaration " + item[0]);
        assert.ok(design.includes("`" + signature + "`"), "Missing documented signature for " + signature);
        assert.ok(used.has(item.index), "Missing client call for " + signature);
    }
    const example = /```ts\n([^]*?)```/.exec(read("README.md"))?.[1];
    assert.equal(example, read("test/cases/basic.ts"), "The README must show the tested client");
    console.log(declarations.length, "public declarations documented and called");
}
