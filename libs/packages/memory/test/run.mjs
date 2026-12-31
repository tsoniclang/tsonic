import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const library = process.argv[2] ?? "memory";
assert.ok(["memory", "pointers"].includes(library));
const root = resolve(import.meta.dirname, "../..", library);
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const tests = join(root, "test");
const driver = process.env.TSONIC_DRIVER;
const native = driver && (await import(pathToFileURL(resolve(driver))));
mkdirSync(join(root, ".temp"), { recursive: true });
const work = mkdtempSync(join(root, ".temp/client-"));
const refusals =
    library === "memory"
        ? {
              cleanup: ["BOUND01"],
              missing: ["UNSAFE01", "UNSAFE01"],
          }
        : {
              address: Array(3).fill("UNSAFE01"),
              missing: Array(4).fill("UNSAFE01"),
              borrow: ["LOAN02"],
              contact: ["UNSAFE01"],
              readonly: ["ACCESS01"],
              threads: ["BOUND01", "BOUND01"],
          };

function install(cwd, directory) {
    const source = resolve(root, "..", directory);
    const manifest = JSON.parse(readFileSync(join(source, "package.json"), "utf8"));
    const target = join(cwd, "node_modules", manifest.name);
    mkdirSync(target, { recursive: true });
    for (const name of ["package.json", ...manifest.files]) {
        cpSync(join(source, name), join(target, name), { recursive: true });
    }
}

function javascript(cwd) {
    install(cwd, library);
    install(cwd, "../common");
    install(cwd, "../platform/js");
    const data = { private: true, type: "module", dependencies: { [pkg.name]: pkg.version } };
    writeFileSync(join(cwd, "package.json"), JSON.stringify(data));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["js"] }));
    const run = (app, args) => {
        const result = spawnSync(app, args, { cwd, encoding: "utf8", timeout: 60000 });
        assert.ifError(result.error);
        assert.equal(result.signal, null);
        return result;
    };
    const cli = process.env.TSONIC_JS;
    const build = cli ? run(process.execPath, [cli, "build"]) : run("tsonic", ["build", "js"]);
    if (build.status !== 0) {
        return { ok: false, buildCode: build.status, output: build.stdout, errors: build.stderr };
    }
    const result = run(process.execPath, ["out/js/start.mjs"]);
    return { ok: true, code: result.status, output: result.stdout, errors: result.stderr };
}

function sources(group) {
    return readdirSync(join(tests, group))
        .filter(s => s.endsWith(".ts"))
        .sort()
        .map(name => name.slice(0, -3));
}

async function run(group, name, expected, check) {
    const cwd = join(work, check?.name ?? group, name);
    const src = join(cwd, "src");
    const file = join(tests, group, name + ".ts");
    mkdirSync(src, { recursive: true });
    copyFileSync(file, join(src, "main.ts"));
    if (readFileSync(file, "utf8").includes('"./arena"')) {
        copyFileSync(join(tests, "arena.ts"), join(src, "arena.ts"));
    }
    const result = native ? await native.runClient(cwd, root, check ?? ["-O3"]) : javascript(cwd);
    const text = result.output + result.errors;
    if (expected) {
        assert.equal(result.ok, false, text);
        assert.equal(result.buildCode, 1, text);
        assert.deepEqual(text.match(/\b[A-Z]+\d{2}\b/g), expected, text);
        if (expected[0] === "LINK09") {
            assert.match(text, /@tsonic\/pointers.*unavailable on a required target/);
        }
    } else {
        assert.ok(result.ok && result.code === 0, text);
        assert.equal(text, "");
    }
    console.log("PASS", native ? (check?.name ?? "native") : "js", name);
}

if (library === "pointers" && !native) {
    await run("cases", "raw", ["LINK09"]);
} else {
    assert.deepEqual(sources("refused"), Object.keys(refusals).sort());
    const clients = sources("cases");
    assert.ok(clients.length);
    for (const name of clients) {
        await run("cases", name);
        if (native) {
            await run("cases", name, null, native.memoryCheck());
        }
    }
    for (const name of Object.keys(refusals)) {
        await run("refused", name, refusals[name]);
    }
}
