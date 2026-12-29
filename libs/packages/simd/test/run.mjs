// TSONIC_JS and TSONIC_DRIVER name the JavaScript command and the
// installed-client driver in the Mojo backend. Use --cost for measurements.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { pathToFileURL } from "node:url";

const root = dirname(import.meta.dirname),
    env = process.env;
const args = process.argv.slice(2);
const cost = args.includes("--cost");
const selected = args.filter(arg => arg !== "--cost");
if (selected.length > 1 || selected.some(arg => !["--js", "--mojo"].includes(arg))) {
    throw new Error("Expected --js or --mojo, optionally with --cost");
}
const data = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
mkdirSync(join(root, ".temp"), { recursive: true });
const work = mkdtempSync(join(root, ".temp/client-"));
console.log(work);

function required(field) {
    const value = env[field];
    if (!value || !isAbsolute(value)) {
        throw new Error("Set " + field + " to an absolute file");
    }
    return value;
}

function js(cwd) {
    const target = join(cwd, "node_modules", data.name);
    mkdirSync(target, { recursive: true });
    for (const name of ["package.json", "LICENSE", ...data.files]) {
        cpSync(join(root, name), join(target, name), { recursive: true });
    }
    const config = { private: true, type: "module", dependencies: { [data.name]: data.version } };
    writeFileSync(join(cwd, "package.json"), JSON.stringify(config));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["js"] }));
    function call(...words) {
        const result = spawnSync(process.execPath, words, { cwd, encoding: "utf8", timeout: 120000 });
        assert.ifError(result.error);
        assert.equal(result.signal, null);
        return result;
    }
    const built = call(required("TSONIC_JS"), "build");
    if (built.status !== 0) {
        return { ok: false, code: "build", output: built.stdout, errors: built.stderr };
    }
    const ran = call("out/js/start.mjs");
    return { ok: true, code: ran.status, output: ran.stdout, errors: ran.stderr };
}

async function mojo(cwd, flags = ["-O3", "-j", "1"]) {
    const { runClient } = await import(pathToFileURL(required("TSONIC_DRIVER")));
    return runClient(cwd, root, flags);
}

function compare(target, output) {
    const samples = new Map();
    for (const line of output.trim().split("\n")) {
        const [name, time, ...rest] = line.trim().split(/\s+/);
        assert(!rest.length && Number(time) > 0 && Number.isFinite(Number(time)), line);
        if (!samples.has(name)) {
            samples.set(name, []);
        }
        samples.get(name).push(Number(time));
    }
    assert.equal(samples.size, 14);
    function best(name) {
        const values = samples.get(name);
        assert.equal(values?.length, 16, name);
        return Math.min(...values.slice(1));
    }
    const failed = [];
    for (const name of ["checked-dot", "checked-add", "raw-dot", "raw-add", "shuffle", "saturate", "masked"]) {
        const hand = best("hand-" + name),
            vector = best("vector-" + name);
        const ratio = vector / hand;
        console.log(name, "hand ns", hand, "vector ns", vector, "ratio", ratio.toFixed(3));
        if (target === "mojo" && ratio > 1.1) {
            failed.push(name);
        }
    }
    assert.deepEqual(failed, [], "Operations above 1.10 times hand code");
}

async function run(target, name) {
    const cwd = join(work, target, name),
        src = join(cwd, "src");
    mkdirSync(src, { recursive: true });
    cpSync(join(root, "test", name + ".ts"), join(src, "main.ts"));
    if (name === "cost") {
        const files =
            target === "js"
                ? ["measure.js.ts", "bench.js", "bench.d.ts"]
                : ["control.ts", "control.mojo.ts", "control.mojo"];
        for (const file of ["measure.ts", ...files]) {
            cpSync(join(root, "test", file), join(src, file));
        }
        if (target === "mojo") {
            writeFileSync(join(src, "__init__.mojo"), "");
        }
    }
    const result = target === "js" ? js(cwd) : await mojo(cwd);
    const text = result.output + result.errors;
    writeFileSync(join(cwd, "result.log"), text);
    if (name === "access" || name === "whole") {
        assert(!result.ok && result.code === "build", "Unchecked call was accepted");
        assert.deepEqual(
            text.match(/\b[A-Z]+\d\d\b/g),
            name === "access" ? Array(6).fill("UNSAFE01") : ["BOUND01"],
            text,
        );
    } else {
        assert(result.ok && result.code === 0, text);
        assert.equal(result.errors, "");
        if (name === "cost") {
            compare(target, result.output);
        } else {
            assert.equal(result.output, "");
        }
    }
    if (target === "mojo" && name === "lanes") {
        const { memoryCheck } = await import(pathToFileURL(required("TSONIC_DRIVER")));
        const check = memoryCheck("-j", "1");
        console.log("lanes memory check", check.name);
        const checked = join(work, target, "lanes-" + check.name);
        mkdirSync(checked);
        cpSync(src, join(checked, "src"), { recursive: true });
        const ran = await mojo(checked, check);
        assert(ran.ok && ran.code === 0, ran.output + ran.errors);
        assert.equal(ran.output + ran.errors, "");
    }
    console.log(target, name, "passed");
}

for (const target of selected.length ? [selected[0].slice(2)] : ["js", "mojo"]) {
    for (const name of cost ? ["cost"] : ["values", "lanes", "access", "whole"]) {
        await run(target, name);
    }
}
