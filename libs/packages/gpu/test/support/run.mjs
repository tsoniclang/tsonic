import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { install, nativeRecords } from "./install.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const env = process.env;
const targets = ["js", "mojo", "native", "cost"];
const args = process.argv.slice(2);
const wanted = new Set(args.filter(name => !name.startsWith("--")));
const selected = args.filter(name => name.startsWith("--") && name !== "--pool").map(flag => flag.slice(2));
if (selected.length > 1 || selected.some(name => !targets.includes(name))) {
    throw new Error("Select --js, --mojo, --native or --cost");
}
const pool = env.TSONIC_POOL;
if (args.includes("--pool") && !pool) {
    throw new Error("--pool needs TSONIC_POOL");
}
const mojo = env.GPU_MOJO ?? env.TSONIC_MOJO;
const cpu = new Set(["host/discovery", "kernel/numbers", "kernel/vectors", "kernel/conversion", "kernel/slices"]);

function required(path, name) {
    if (!path || !isAbsolute(path)) {
        throw new Error("Set " + name + " to an absolute path");
    }
    return path;
}

function invoke(cwd, job, words, device = false) {
    const limit = device ? 60 : 180;
    const base = device && !pool ? ["flock", required(env.TSONIC_GPU_LOCK, "TSONIC_GPU_LOCK"), ...words] : words;
    const timeout = ["timeout", "--kill-after=5s", String(limit), ...base];
    const line = pool
        ? [
              required(pool, "TSONIC_POOL"),
              ...(device ? ["--gpu"] : []),
              "Dora",
              "gpu",
              job.replaceAll("/", "-"),
              "2",
              "6144",
              String(limit),
              "--",
              ...words,
          ]
        : [
              "systemd-run",
              "--user",
              "--scope",
              "-q",
              "--slice=tsonictests.slice",
              "-p",
              "MemoryMax=6G",
              "-p",
              "MemorySwapMax=0",
              "-p",
              "TasksMax=256",
              "-p",
              "RuntimeMaxSec=" + (limit + 15),
              ...timeout,
          ];
    const result = spawnSync(line[0], line.slice(1), {
        cwd,
        stdio: ["ignore", "pipe", "pipe"],
        encoding: "utf8",
        maxBuffer: 1024 * 1024,
        env: { ...env, TSONIC_MOJO: mojo },
    });
    writeFileSync(join(cwd, job.split("/").at(-1) + ".log"), (result.stdout ?? "") + (result.stderr ?? ""));
    if (result.error) {
        throw result.error;
    }
    if (result.status !== 0) {
        throw new Error(
            job +
                " exited " +
                (result.status ?? result.signal) +
                "\n" +
                result.stdout.slice(-2500) +
                result.stderr.slice(-2500),
        );
    }
    return result.stdout;
}

function compiler(target) {
    const name = target === "js" ? "TSONIC_JS" : "TSONIC_MOJO_COMMAND";
    const file = required(env[name], name);
    return file.endsWith(".mjs") ? [process.execPath, file, "build"] : [file, "build"];
}

async function provider(directory, target, family) {
    const path = "TSONIC_" + family + "_" + target.toUpperCase();
    const source = required(env[path], path);
    const { name, files } = JSON.parse(readFileSync(join(source, "package.json"), "utf8"));
    const dest = join(directory, "node_modules", name);
    mkdirSync(dest, { recursive: true });
    for (const file of ["package.json", ...files]) {
        cpSync(join(source, file), join(dest, file), { recursive: true });
    }
    if (target === "mojo") {
        await nativeRecords(directory, dest);
    }
    return name;
}

async function prepare(directory, name, target) {
    mkdirSync(join(directory, "src"), { recursive: true });
    cpSync(join(root, "test", name + ".ts"), join(directory, "src/main.ts"));
    await install(directory, [target]);
    const dependencies = { "@tsonic/gpu": "*" };
    if (name === "kernel/vectors") {
        dependencies["@tsonic/simd"] = "*";
    }
    if (name === "host/waits") {
        dependencies[await provider(directory, target, "NODE")] = "*";
    }
    if (name === "cost/operations") {
        dependencies[await provider(directory, target, "GLOBALS")] = "*";
    }
    writeFileSync(join(directory, "package.json"), JSON.stringify({ private: true, type: "module", dependencies }));
    if (target === "mojo") {
        writeFileSync(join(directory, "pixi.toml"), '[workspace]\nname = "gpu-example"\n\n[dependencies]\n');
    }
    writeFileSync(join(directory, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: [target] }));
}

// Compile the actual queue operations against a context that fails one submission.
// This case needs neither MAX nor a device.
function checkpoint(directory, job) {
    const source = readFileSync(join(root, "../../platform/mojo/src/native/gpu_memory.mojo"), "utf8");
    const fixture = readFileSync(join(root, "test/native/checkpoint.mojo"), "utf8");
    function section(first, next) {
        const start = source.indexOf(first);
        const end = source.indexOf(next, start);
        if (start < 0 || end < 0) {
            throw new Error("Missing checkpoint source " + first);
        }
        return source.slice(start, end).trimEnd();
    }
    const cases = fixture
        .replace("# SNAPSHOTS", () => section("struct Issued(", "struct _Limits("))
        .replace("    # CHECKPOINT", () => section("    def checkpoint(mut self)", "struct NativeQueue("));
    writeFileSync(join(directory, "checkpoint.mojo"), cases);
    const tool = required(mojo, "GPU_MOJO or TSONIC_MOJO");
    invoke(directory, job + "-build", [tool, "build", "-j", "3", "checkpoint.mojo", "-o", "checkpoint"]);
    const output = invoke(directory, job + "-run", [join(directory, "checkpoint")]);
    if (output.trim() !== "checkpoint checks passed") {
        throw new Error("Unexpected checkpoint output " + output.slice(0, 300));
    }
}

function buildNative(directory, name, job, native) {
    const file = native ? join(root, "test", name + ".mojo") : "out/mojo/start.mojo";
    const includes = native
        ? ["-I", join(root, "../../platform/mojo/src"), "-I", required(env.TSONIC_RUNTIME, "TSONIC_RUNTIME")]
        : ["-I", "out/mojo"];
    const tool = required(mojo, "GPU_MOJO or TSONIC_MOJO");
    invoke(directory, job + "-build", [tool, "build", ...includes, file, "-o", "app"]);
    const output = invoke(directory, job + "-run", [join(directory, "app")], true);
    if (native && !output.includes("checks passed")) {
        throw new Error("Missing native completion message");
    }
    if (!native && output !== "") {
        throw new Error("Unexpected program output " + output.slice(0, 300));
    }
}

async function cost(directory, name) {
    const tool = required(mojo, "GPU_MOJO or TSONIC_MOJO");
    await prepare(directory, name, "mojo");
    invoke(directory, "cost-emit", compiler("mojo"));
    const build = [tool, "build", "-j", "1", "-O3"];
    invoke(directory, "cost-generated", [...build, "-I", "out/mojo", "out/mojo/start.mojo", "-o", "generated"]);
    invoke(directory, "cost-checked", [
        ...build,
        "-I",
        "out/mojo",
        join(root, "test/cost/checked.mojo"),
        "-o",
        "checked",
    ]);
    const report = invoke(directory, "cost-compare", [process.execPath, join(root, "test/support/cost.mjs")], true);
    process.stdout.write(report);
}

async function run(work, name, target) {
    const directory = join(work, target, name);
    mkdirSync(directory, { recursive: true });
    const job = target + "-" + name;
    if (target === "native" && name === "native/checkpoint") {
        return checkpoint(directory, job);
    }
    if (target === "native") {
        return buildNative(directory, name, job, true);
    }
    if (target === "cost") {
        return cost(directory, name);
    }
    await prepare(directory, name, target);
    invoke(directory, job + "-emit", compiler(target));
    if (target === "mojo") {
        return buildNative(directory, name, job, false);
    }
    if (!cpu.has(name)) {
        return "compiled";
    }
    const output = invoke(directory, job + "-run", [process.execPath, "out/js/start.mjs"]);
    if (output !== "") {
        throw new Error("Unexpected JavaScript output " + output.slice(0, 300));
    }
}

function programs(target) {
    if (target === "cost") {
        return ["cost/operations"];
    }
    const native = target === "native";
    const folders = native ? ["native"] : ["host", "kernel", "algorithms"];
    const ending = native ? ".mojo" : ".ts";
    return folders
        .flatMap(folder =>
            readdirSync(join(root, "test", folder))
                .filter(file => file.endsWith(ending) && (target !== "js" || !file.endsWith(".mojo.ts")))
                .map(file => folder + "/" + file.slice(0, -ending.length)),
        )
        .sort();
}

mkdirSync(join(root, ".temp"), { recursive: true });
const work = mkdtempSync(join(root, ".temp/clients-"));
console.log(work);
const matched = new Set();
let executed = 0,
    compiled = 0,
    failed = 0,
    skipped = 0;
for (const target of selected.length ? selected : targets) {
    for (const name of programs(target)) {
        if (wanted.size && !wanted.has(name)) {
            continue;
        }
        matched.add(name);
        try {
            const status = await run(work, name, target);
            if (status === "compiled") {
                compiled += 1;
            } else if (status === "skipped") {
                skipped += 1;
            } else {
                executed += 1;
            }
            console.log(target, name, status ?? "passed");
        } catch (error) {
            failed += 1;
            console.error(target, name, error.message);
        }
    }
}
for (const name of wanted) {
    if (!matched.has(name)) {
        throw new Error("Unknown client " + name);
    }
}
console.log(executed, "executed and passed,", compiled, "compiled only,", failed, "failed,", skipped, "skipped");
if (failed || !(executed + compiled)) {
    process.exitCode = 1;
}
