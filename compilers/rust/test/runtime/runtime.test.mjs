import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { availableParallelism } from "node:os";
import test from "node:test";
import { application, build, runtime } from "../support/build.mjs";

// LLD 8 §4. Only these exact tests run natively in each model invocation.
const native = [
    "events::tests::immediate_exit_runs_once_even_when_the_hook_exits",
    "events::tests::unhandled_background_error_sets_status_and_prints_its_own_line",
    "turns::tests::a_stalled_entry_stays_pending_until_an_inbox_notification",
    "wait::signal_tests::idle_time_belongs_to_the_installed_loop",
    "number_text::tests::narrow_round_trips",
    "poller::tests::dropped_future_removes_interest_and_handler_error_reaches_loop",
    "poller::tests::interrupt_before_close_and_immediate_descriptor_reuse",
    "poller::tests::interrupt_frees_both_keys_before_dispatch",
    "poller::tests::interrupted_registration_cannot_fire_its_replacement",
    "poller::tests::one_wait_per_direction",
    "poller::tests::peer_close_and_worker_wakeup",
    "poller::tests::persistent_handler_rearms_until_it_reports_an_error",
    "poller::tests::ready_both_directions_survive_either_registration_order",
    "poller::tests::unannounced_close_is_a_watch_failure_even_on_future_drop",
];
const forgotten = "start::tests::forgotten_future_cannot_resume_a_read_or_its_child";

// Cargo launches the interpreter. Terminating only Cargo leaves the interpreter
// holding the output pipes open, sometimes long after the deadline.
function cargo(label, args, env, limit) {
    return new Promise((resolve, reject) => {
        const child = spawn("cargo", args, { env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
        let out = "",
            err = "",
            expired = false;
        child.stdout.setEncoding("utf8").on("data", text => {
            out += text;
        });
        child.stderr.setEncoding("utf8").on("data", text => {
            err += text;
        });
        const timer = setTimeout(() => {
            expired = true;
            try {
                process.kill(-child.pid, "SIGKILL");
            } catch (error) {
                if (error.code !== "ESRCH") {
                    reject(error);
                }
            }
        }, limit);
        child.once("error", error => {
            clearTimeout(timer);
            reject(error);
        });
        child.once("close", (code, signal) => {
            clearTimeout(timer);
            if (!expired && code === 0) {
                return resolve(out);
            }
            const reason = expired ? "timeout after " + limit + " ms" : (signal ?? "exit " + code);
            reject(new Error(label + " " + reason + "\n" + out + err));
        });
    });
}

function parts(names) {
    const modules = Object.values(Object.groupBy(names, name => name.split("::")[0]));
    const memory = Math.floor(process.availableMemory() / (512 * 1024 * 1024));
    const count = Math.min(4, availableParallelism(), memory, modules.length);
    assert.ok(count > 0, "Miri requires at least one module and 512 MiB of available memory");
    const groups = Array.from({ length: count }, () => []);
    for (const module of modules.sort((a, b) => b.length - a.length)) {
        const shortest = groups.reduce((a, b) => (a.length <= b.length ? a : b));
        shortest.push(...module);
    }
    return groups;
}

function listed(output) {
    const names = Array.from(output.matchAll(/^(.+): test$/gm), match => match[1]);
    const count = output.match(/^(\d+) tests?, 0 benchmarks?$/m);
    assert.ok(count && names.length === Number(count[1]) && names.length > 0, output);
    assert.equal(new Set(names).size, names.length, "duplicate test name in Miri list");
    return names;
}

async function interpret(model, env, context) {
    const toolchain = process.env.TSONIC_MIRI ?? "nightly-2026-12-26";
    assert.match(toolchain, /^nightly-\d{4}-\d{2}-\d{2}$/);
    assert.ok(["stacked", "tree"].includes(model), model);
    const base = ["test", "--lib", "--offline", "--jobs", "1", "--manifest-path", runtime + "/Cargo.toml"];
    const command = ["+" + toolchain, "miri", ...base];
    const flags = model === "tree" ? "-Zmiri-tree-borrows" : "";
    const settings = { ...env, MIRIFLAGS: flags };
    const limit = 240_000;
    await cargo(model + " build", [...command, "--no-run"], settings, limit);
    const names = listed(await cargo(model + " list", [...command, "--", "--list"], settings, limit));
    const groups = parts(names.filter(name => !native.includes(name) && name !== forgotten));
    const assignments = [native, [forgotten], ...groups].flat();
    assert.deepEqual(assignments.sort(), names.toSorted(), "runtime test assignments");

    async function run(label, args, options, tests) {
        const start = performance.now();
        const output = await cargo(label, [...args, "--", "--test-threads=1", "--exact", ...tests], options, limit);
        const passed = Array.from(output.matchAll(/^test (.+) \.\.\. ok$/gm), m => m[1]);
        assert.deepEqual(passed.toSorted(), tests.toSorted(), label + "\n" + output);
        context.diagnostic(label + " " + passed.length + " passed in " + Math.round(performance.now() - start) + " ms");
        return passed;
    }

    const host = await run("native " + native.join(", "), base, env, native);
    const leak = await run(
        model + " " + forgotten,
        command,
        { ...env, MIRIFLAGS: (flags + " -Zmiri-ignore-leaks").trim() },
        [forgotten],
    );
    const results = await Promise.allSettled(
        groups.map((tests, i) => run(model + " part " + (i + 1), command, settings, tests)),
    );
    const errors = results.filter(r => r.status === "rejected").map(r => r.reason);
    if (errors.length) {
        throw new Error(errors.map(e => e.stack).join("\n"));
    }
    const passed = results.flatMap(r => r.value);
    assert.deepEqual([...host, ...leak, ...passed].sort(), names.toSorted(), "runtime test results");
    context.diagnostic(model + " " + (passed.length + leak.length) + " interpreted, " + host.length + " native");
}

test("runtime unit tests", async context => {
    const model = process.env.TSONIC_RUST_RUNTIME_MIRI;
    const env = { ...process.env, CARGO_TARGET_DIR: process.env.CARGO_TARGET_DIR ?? ".temp/runtime" };
    if (model) {
        return interpret(model, env, context);
    }
    await cargo(
        "native",
        ["test", "--offline", "--jobs", "1", "--manifest-path", "runtime/Cargo.toml", "--", "--test-threads=1"],
        env,
        120_000,
    );
});

// Recreate the R26 distribution deterministically. Its original bit
// stream was not recorded. Node supplies the independent binary64 digits.
function* sample() {
    let state = 0x48eb9c15;
    function next() {
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        return state >>> 0;
    }
    const bytes = Buffer.alloc(8);
    for (let i = 0; i < 299948;) {
        bytes.writeUInt32LE(next(), 0);
        let top = next();
        if (i < 200000) {
            top = ((1068 + (top >>> 29)) << 20) | (top & 0xfffff);
        }
        bytes.writeUInt32LE(top, 4);
        const n = bytes.readDoubleLE();
        if (!Number.isFinite(n)) {
            continue;
        }
        yield [bytes.readBigUInt64LE().toString(16), Object.is(n, -0) ? "-0" : String(n)];
        i++;
    }
}

test("R26 distribution agrees with nearest-even binary64 output", () => {
    const text = `
use std::io::{self, BufRead};
fn main() {
    for line in io::stdin().lock().lines() {
        let row = line.unwrap();
        let (hex, expected) = row.split_once(' ').unwrap();
        let n = f64::from_bits(u64::from_str_radix(hex, 16).unwrap());
        assert_eq!(tsonic_runtime::number_text::show(n).as_str(), expected, "{hex}");
    }
}`;
    const root = application({ manifest: { start: true }, files: [{ path: "main.rs", text }] });
    const executable = build(root, false);
    const input = Array.from(sample(), pair => pair.join(" ")).join("\n") + "\n";
    const result = spawnSync(executable, [], { input, encoding: "utf8", timeout: 120_000 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
});
