// Run one command and its descendants as a group. All checkouts on this Mac share the slots.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { closeSync, mkdirSync, openSync, writeFileSync } from "node:fs";
import { constants, homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const [seconds, mib, ...words] = process.argv.slice(2);
const completed = words[0] === "--completed" ? words.splice(0, 2)[1] : null;
const leaks = words[0] === "--leaks";
const build = words[0] === "--build" || words[1] === "build";
const [command, ...args] = leaks || words[0] === "--build" ? words.slice(1) : words;
if (![seconds, mib].every(value => Number.isSafeInteger(Number(value)) && Number(value) > 0) || !command) {
    throw new Error("Expected seconds, MiB, command and its arguments");
}

// lockf locks the open file description shared with this supervisor and its child.
// Closing a descriptor for a losing attempt cannot unlock another supervisor.
async function acquire(kind, count) {
    const dir = join(homedir(), "tsoniclang/tools/slots");
    mkdirSync(dir, { recursive: true });
    for (;;) {
        for (let index = 0; index < count; index++) {
            const fd = openSync(join(dir, kind + "-" + index), "a+");
            const lock = spawnSync("/usr/bin/lockf", ["-s", "-t", "0", "3"], {
                stdio: ["ignore", "ignore", "pipe", fd],
            });
            if (lock.status === 0) {
                return fd;
            }
            closeSync(fd);
            if (lock.status !== 75) {
                throw lock.error ?? new Error("Cannot lock " + kind + " slot " + index);
            }
        }
        await delay(100);
    }
}

const slot = await (build ? acquire("build", 2) : acquire("run", 6));
const awake = spawn("/usr/bin/caffeinate", ["-i", "-s", "-w", String(process.pid)], { stdio: "ignore" });
awake.unref();
const options = { detached: true, stdio: ["inherit", "pipe", "pipe", slot] };
const child = leaks
    ? spawn("/usr/bin/leaks", ["-quiet", "--atExit", "--", command, ...args], {
          ...options,
          env: { ...process.env, MallocScribble: "1", MallocStackLogging: "1" },
      })
    : spawn(command, args, options);
let clean = false,
    tail = "";
let bytes = 0,
    failed = false;
function end(reason, code) {
    if (failed) {
        return;
    }
    failed = true;
    process.exitCode = code;
    console.error(reason);
    if (child.pid) {
        try {
            process.kill(-child.pid, "SIGKILL");
        } catch (error) {
            if (error.code !== "ESRCH") {
                console.error("Cannot stop process group. " + error.message);
            }
        }
    }
}

let measured = performance.now();
function sampleGroup() {
    try {
        const table = execFileSync("/bin/ps", ["-axo", "pgid=,rss=,stat="], { encoding: "utf8", timeout: 3000 });
        let kib = 0,
            active = false;
        for (const line of table.trim().split("\n")) {
            const [group, rss, state] = line.trim().split(/\s+/);
            if (Number(group) !== child.pid || state.startsWith("Z")) {
                continue;
            }
            active = true;
            kib += Number(rss);
        }
        measured = performance.now();
        if (kib > Number(mib) * 1024) {
            end("Resident memory exceeded " + mib + " MiB", 125);
        }
        return active;
    } catch (error) {
        if (performance.now() - measured < 30000) {
            return true;
        }
        end("Cannot measure resident memory for 30 s. " + error.message, 125);
        return false;
    }
}

function copy(source, dest) {
    source.on("data", chunk => {
        bytes += chunk.length;
        if (bytes > 2 ** 28) {
            return end("Output exceeded 256 MiB", 125);
        }
        if (leaks && source === child.stdout) {
            // The summary may span two reads. A successful exit alone is insufficient.
            const text = tail + chunk.toString();
            if (/Process [0-9]+: 0 leaks for 0 total leaked bytes\./.test(text)) {
                clean = true;
            }
            tail = text.slice(-128);
        }
        if (!dest.write(chunk)) {
            source.pause();
            dest.once("drain", () => source.resume());
        }
    });
}

const deadline = setTimeout(() => end("Time exceeded " + seconds + " s", 124), Number(seconds) * 1000);
const sample = setInterval(sampleGroup, 100);
for (const signal of ["SIGHUP", "SIGINT", "SIGTERM"]) {
    process.on(signal, () => end("Interrupted by " + signal, 128 + constants.signals[signal]));
}
copy(child.stdout, process.stdout);
copy(child.stderr, process.stderr);
awake.on("error", error => end(error.message, 125));
awake.on("exit", () => end("caffeinate ended before the supervisor", 125));
child.on("error", error => end(error.message, 127));
child.on("close", async (code, signal) => {
    clearInterval(sample);
    // A redirected descendant can outlive its leader. Darwin can reject signal probes while a killed group is being reaped.
    while (child.pid && sampleGroup()) {
        await delay(100);
    }
    closeSync(slot);
    clearTimeout(deadline);
    if (!failed && leaks && code === 0 && !clean) {
        console.error("Missing zero-leak report from /usr/bin/leaks");
        process.exitCode = 1;
    } else if (!failed) {
        process.exitCode = code ?? 128 + constants.signals[signal];
        if (completed && code !== null) {
            writeFileSync(completed, String(code), { flag: "wx" });
        }
    }
});
