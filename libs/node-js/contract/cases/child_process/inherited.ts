import { startsWith } from "common:text";
import { execFile, execFileSync, spawnSync, ExecFileOptions, ExecFileSyncOptions, SpawnSyncOptions } from "node:child_process";
import { hrtime, stdout } from "node:process";

// Both processes inherit stdout and stderr. Only the immediate child receives the signal.
function prompt(start: int64, name: string): void {
    if (hrtime() - start >= 2000000000) throw new Error(name + " waited for the grandchild");
}

async function timeouts(): Task<void> {
    const script = "sleep 4 & printf x; printf y >&2; sleep 4";
    let spawn = new SpawnSyncOptions();
    spawn.timeout = 300;
    const first = hrtime();
    const a = spawnSync("sh", ["-c", script], spawn);
    prompt(first, "spawnSync timeout");
    if (a.errorCode !== null || (a.signal ?? "") !== "SIGTERM" ||
        a.stdout.len() !== 1 || a.stdout[0] !== 120 || a.stderr.len() !== 1 || a.stderr[0] !== 121) {
        throw new Error("spawnSync lost signal or output");
    }
    let sync = new ExecFileSyncOptions();
    sync.timeout = 300;
    const second = hrtime();
    const b = execFileSync("sh", ["-c", script], sync);
    prompt(second, "execFileSync timeout");
    if ((b.signal ?? "") !== "SIGTERM" || b.stdout !== "x" || b.stderr !== "y") throw new Error("execFileSync timeout");
    let asyncOptions = new ExecFileOptions();
    asyncOptions.timeout = 300;
    const third = hrtime();
    const c = await execFile("sh", ["-c", script], asyncOptions);
    prompt(third, "execFile timeout");
    if ((c.signal ?? "") !== "SIGTERM" || c.stdout !== "x" || c.stderr !== "y") throw new Error("execFile timeout");
}

async function overflow(): Task<void> {
    const script = "sleep 4 & printf too-much; sleep 4";
    let spawn = new SpawnSyncOptions();
    spawn.maxBuffer = 1;
    const first = hrtime();
    const result = spawnSync("sh", ["-c", script], spawn);
    prompt(first, "spawnSync overflow");
    if ((result.errorCode ?? "") !== "ENOBUFS" || result.stdout.len() === 0 || result.stdout[0] !== 116) {
        throw new Error("spawnSync lost error or output");
    }
    let sync = new ExecFileSyncOptions();
    sync.maxBuffer = 1;
    const second = hrtime();
    try {
        execFileSync("sh", ["-c", script], sync);
        throw new Error("execFileSync accepted overflow");
    } catch (error) {
        if (!error.message.startsWith("ENOBUFS:")) throw move(error);
    }
    prompt(second, "execFileSync overflow");
    let asyncOptions = new ExecFileOptions();
    asyncOptions.maxBuffer = 1;
    const third = hrtime();
    try {
        await execFile("sh", ["-c", "sleep 4 & printf too-much >&2; sleep 4"], asyncOptions);
        throw new Error("execFile accepted overflow");
    } catch (error) {
        if (!error.message.startsWith("ERR_CHILD_PROCESS_STDIO_MAXBUFFER:")) throw move(error);
    }
    prompt(third, "execFile overflow");
}

export async function main(): Task<void> {
    await timeouts();
    await overflow();
    stdout().write("inherited pipes released\n");
}
