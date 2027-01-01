import { threads } from "../../build/native-command.mjs";
import { execFile, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Mojo from the environment of pixi or from `TSONIC_MOJO`.
const mojo = process.env.TSONIC_MOJO ?? "mojo";
const cores = 6,
    seconds = 600;
const limits = [
    "--user",
    "--scope",
    "-q",
    // All test programs of the machine share the memory limit of this slice.
    "--slice=tsonictests.slice",
    "-p",
    "MemoryMax=8G",
    "-p",
    "MemorySwapMax=0",
    "-p",
    "TasksMax=400",
    "-p",
    "RuntimeMaxSec=" + seconds,
    "taskset",
    "-c",
    "0-" + (cores - 1),
];

// Each program gets its own scope in the shared slice. With TSONIC_MOJO_SCOPE=inherit it stays in the scope of its client.
function launcher() {
    if (process.platform === "darwin") {
        return [process.execPath, join(import.meta.dirname, "darwin.mjs"), String(seconds), "8192"];
    }
    if (process.env.TSONIC_MOJO_SCOPE !== "inherit") {
        return ["systemd-run", ...limits];
    }
    const group = readFileSync("/proc/self/cgroup", "utf8").trim().split("::")[1];
    const read = name => readFileSync(join("/sys/fs/cgroup", group, name), "utf8").trim();
    const cpus = readFileSync("/proc/self/status", "utf8")
        .match(/^Cpus_allowed_list:\s*(.+)$/m)[1]
        .split(",")
        .reduce((n, range) => {
            const [first, last = first] = range.split("-").map(Number);
            return n + last - first + 1;
        }, 0);
    const quota = read("cpu.max").split(" ").map(Number);
    if (!(
        Number(read("memory.max")) <= 14 * 2 ** 30 &&
        read("memory.swap.max") === "0" &&
        Number.isFinite(Number(read("pids.max"))) &&
        (cpus <= 8 || quota[0] <= 8 * quota[1])
    )) {
        throw new Error("TSONIC_MOJO_SCOPE=inherit needs a bounded scope with swap off and at most 8 cores and 14 GiB");
    }
    return ["timeout", "--kill-after=16s", String(seconds)];
}

const [launch, ...guard] = launcher();

// A checked program keeps its own exit status and both streams. Darwin
// checks leaks in a second execution, only for a successful first exit.
export function memoryCheck(...extra) {
    if (process.platform === "linux") {
        return {
            name: "address",
            flags: ["-O1", ...extra, "--sanitize", "address", "-D", "TSONIC_SANITIZER_TEST"],
            leaks: false,
            // A module constant lives until the process ends.
            env: {
                LSAN_OPTIONS: `suppressions=${join(import.meta.dirname, "../runtime/constants.supp")}:print_suppressions=0`,
            },
        };
    }
    if (process.platform === "darwin") {
        return { name: "leaks", flags: ["-O1", ...extra], leaks: true };
    }
    throw new Error("No memory checker for " + process.platform);
}

export function threadCheck() {
    const flags = ["-O1", "--sanitize", "thread"];
    if (process.platform !== "darwin") {
        return { name: "thread", flags: [...flags, "-D", "TSONIC_SANITIZER_TEST"] };
    }
    const object = join(scratch("thread"), "blocks.o");
    const source = join(import.meta.dirname, "blocks.c");
    const { code, errors } = limited("cc", ["-O2", "-DTSONIC_THREAD_CHECK", "-c", source, "-o", object]);
    if (code !== 0) {
        throw new Error("Building the Darwin thread allocator failed\n" + errors);
    }
    // Darwin ignores accesses from interceptors by default, including free.
    return {
        name: "thread",
        flags: [...flags, "-Xlinker", object],
        env: { TSAN_OPTIONS: "ignore_interceptors_accesses=0" },
    };
}

function requireClean(result) {
    if (result.code !== 0) {
        throw new Error("Darwin leak check failed\n" + result.out + result.errors);
    }
}

// A new folder for the files of a test.
export function scratch(name) {
    const root = fileURLToPath(new URL("../../.temp", import.meta.url));
    mkdirSync(root, { recursive: true });
    return mkdtempSync(join(root, name + "-"));
}

// A normal child may choose every status the supervisor uses. Only the guard
// knows whether the group finished, even when both diagnostics are identical.
let receipts,
    serial = 0;
export function supervised(command, args, runner = launch, prefix = guard) {
    let file;
    const words = [...prefix];
    if (runner === "timeout" || runner === process.execPath) {
        receipts ??= scratch("completion");
        file = join(receipts, String(++serial));
        if (runner === "timeout") {
            words.push("/bin/sh", "-c", '"$@"; status=$?; printf "%s" "$status" >"$0"; exit "$status"', file);
        } else {
            words.push("--completed", file);
        }
    }
    words.push(command, ...args);
    function completed(result) {
        if (file && (!existsSync(file) || readFileSync(file, "utf8") !== String(result.code))) {
            throw new Error(
                "Supervisor did not confirm completion (status " + result.code + ")\n" + result.out + result.errors,
            );
        }
        return result;
    }
    return { words, completed };
}

const capture = { encoding: "utf8", maxBuffer: 1 << 28 };

// Keep the event loop free for a server which the program under test calls.
function started(words, cwd, env = process.env) {
    return new Promise((resolve, reject) => {
        execFile(launch, words, { ...capture, cwd, env }, (error, out, errors) => {
            if (error && (typeof error.code !== "number" || error.signal || error.killed)) {
                return reject(error);
            }
            resolve({ code: error?.code ?? 0, out, errors });
        }).stdin.end();
    });
}

export async function limitedAsync(command, args, cwd, check) {
    const { words, completed } = supervised(command, args);
    const result = await started(words, cwd, { ...process.env, ...check?.env });
    completed(result);
    if (check?.leaks && result.code === 0) {
        requireClean(await limitedAsync("--leaks", [command, ...args], cwd));
    }
    return result;
}

// The complete compiler as one program needs more memory than a client of it.
const more = { "MemoryMax=8G": "MemoryMax=14G", 8192: "14336" };
const larger = guard.map(word => more[word] ?? word);
export async function limitedCompiler(command, args, cwd) {
    const { words, completed } = supervised(command, args, launch, larger);
    const result = await started(words, cwd);
    completed(result);
    return result;
}

export function limited(command, args, options = {}, check) {
    const env = check?.env ? { ...(options.env ?? process.env), ...check.env } : options.env;
    const { words, completed } = supervised(command, args);
    const child = spawnSync(launch, words, { ...capture, ...options, env });
    if (child.error) {
        throw child.error;
    }
    const result = completed({ code: child.status, out: child.stdout, errors: child.stderr });
    if (check?.leaks && child.status === 0) {
        requireClean(limited("--leaks", [command, ...args], options));
    }
    return result;
}

// What the source itself can say: a value that is stored and never read, a constant condition, and an operand behind one.
const said =
    /constant value on (left|right) side of|unreachable code after|condition always evaluates to|expression of '.*' is dead|self recursive call will cause/;

function sourceWarning(line, source) {
    if (!line.includes(": warning: ")) {
        return false;
    }
    if (/assignment to '.*' was never used/.test(line)) {
        if (/^\s*except\s+\w+:/.test(source)) {
            return false;
        }
        // A function passed to a call is read, even if the result of the call is discarded.
        return !/^\s*(?:var\s+)?[^\s:=]+\s*[:=]\s*Callable(?:_\w+)?\b/.test(source);
    }
    return said.test(line);
}

// Builds a program and gives its path. Every other warning fails.
export function buildMojo(source, options = [], expected = []) {
    const program = source.replace(/\.mojo$/, "");
    const { code, errors } = limited(mojo, ["build", "--num-threads", threads, ...options, source, "-o", program]);
    const missing = new Set(expected);
    const remaining = errors
        .split("\n")
        .filter((line, i, lines) => !missing.delete(line) && !sourceWarning(line, lines[i + 1]));
    const warnings = remaining.filter(line => line.includes(": warning: "));
    if (code === 0) {
        for (const line of missing) {
            warnings.push(line.replace(": warning: ", ": error: missing warning: "));
        }
    }
    if (code === 0 && warnings.length === 0) {
        return program;
    }
    const details = code === 0 ? warnings.join("\n") : remaining.join("\n");
    // The supervisor can report a resource limit after thousands of compiler warnings.
    const reason =
        code === 125 &&
        errors
            .split("\n")
            .findLast(line =>
                /^(Resident memory exceeded|Cannot measure resident memory|Output exceeded|caffeinate ended before)/.test(
                    line,
                ),
            );
    const parts =
        reason ||
        errors
            .split(/\n(?=\S*Imported from)/)
            .filter(part => part.includes(": error: "))
            .join("\n") ||
        errors;
    const failure = new Error(
        "mojo build " + source + " (" + code + ")\n" + (code === 0 ? details : parts).slice(0, 12000),
    );
    // Keep the full report for case attribution without printing it a second time in node:test.
    Object.defineProperty(failure, "output", { value: details });
    throw failure;
}

export function runMojo(source, options = [], check) {
    const flags = check ? [...options, ...check.flags] : options;
    return limited(buildMojo(source, flags), [], {}, check);
}

export { join };
