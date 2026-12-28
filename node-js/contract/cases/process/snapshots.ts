import { Rc } from "common:rc";
import { isEmpty, startsWith } from "common:text";
import { CpuUsage, threadCpuUsage, stdout, versions, resourceUsage, cpuUsage, memoryUsage, pid, kill, hrtime, platform, cwd, onExit, onSignal } from "node:process";

import { EventEmitter, once } from "node:events";
import { setImmediate } from "node:timers/promises";

function invalidUsage(): void {
    const invalid = new CpuUsage(-1, 0);
    try {
        cpuUsage(invalid);
        throw new Error("negative process usage");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
    }
    try {
        threadCpuUsage(invalid);
        throw new Error("negative thread usage");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
    }
}

export async function main(): Task<void> {
    const cancelled = onExit((code: int32): void => { stdout().write("unexpected"); });
    cancelled.close();
    const kept = onExit((code: int32): void => { stdout().write("exit\n"); });
    if (platform() === "linux") {
        const pipe = onSignal("SIGPIPE", (): void => {});
        pipe.close();
        try {
            const inactive = onSignal("sigpipe", (): void => {});
            inactive.close();
            throw new Error("lowercase event accepted");
        } catch (error) {
            if (!error.message.startsWith("ERR_UNKNOWN_SIGNAL:")) throw move(error);
        }
        try {
            kill(pid(), "sigcont");
            throw new Error("lowercase process signal accepted");
        } catch (error) {
            if (!error.message.startsWith("ERR_UNKNOWN_SIGNAL:")) throw move(error);
        }
        const seen = new Rc<EventEmitter<string>>(new EventEmitter<string>());
        const post = seen.clone();
        const received = once(seen.value, "signal");
        const delivered = onSignal("SIGWINCH", move((): void => { post.value.emit("signal", "resize"); }));
        if (!kill(pid(), "SIGWINCH")) throw new Error("signal not sent");
        await setImmediate();
        if ((await move(received)) !== "resize") throw new Error("no signal");
        delivered.close();
        let rejected = false;
        try {
            const sub = onSignal("SIGSTOP", (): void => {});
            sub.close();
        } catch (error) {
            rejected = error.message.startsWith("EINVAL:");
        }
        if (!rejected) throw new Error("expected invalid listener");
    }
    invalidUsage();
    const start = hrtime();
    const usage = cpuUsage();
    const memory = memoryUsage();
    const resources = resourceUsage();
    const delta = cpuUsage(usage);
    if (memory.rss <= 0 || resources.maxRSS <= 0 || delta.user < 0 || delta.system < 0) throw new Error("usage");
    if (pid() <= 0 || platform().isEmpty() || cwd().isEmpty() || hrtime() < start) throw new Error("platform");
    const snapshot = versions();
    if (!snapshot.containsKey("node")) throw new Error("versions");
    stdout().write("snapshots\n");
}
