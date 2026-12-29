import { startsWith } from "common:text";
import { Rc } from "common:rc";
import { Worker, WorkerOptions, isMainThread, parentPort, workerData } from "node:worker_threads";
import { argv, stdout, stdin, exit as exitProcess, abort, setuid, setgid, seteuid, setegid, setgroups, initgroups } from "node:process";
import { EventEmitter, once } from "node:events";
import { text } from "node:stream/consumers";

// These operations must stop at the worker boundary. None may change the host.
function workerBoundary(): void {
    let refused = 0;
    try { abort(); }
    catch (error) { if (error.message.startsWith("ERR_WORKER_UNSUPPORTED_OPERATION:")) refused += 1; }
    try { exitProcess(2); }
    catch (error) { if (error.message.startsWith("ERR_WORKER_UNSUPPORTED_OPERATION:")) refused += 1; }
    if (refused !== 2) throw new Error("process termination in worker");

    const none: uint32 = 4294967295;
    const absent = "tsonic-absent-account-name-for-process-test";
    const ids: uint32[] = [none];
    const names: string[] = [absent];
    try { setuid(none); }
    catch (error) { if (error.message.startsWith("ERR_WORKER_UNSUPPORTED_OPERATION:")) refused += 1; }
    try { setgid(none); }
    catch (error) { if (error.message.startsWith("ERR_WORKER_UNSUPPORTED_OPERATION:")) refused += 1; }
    try { seteuid(none); }
    catch (error) { if (error.message.startsWith("ERR_WORKER_UNSUPPORTED_OPERATION:")) refused += 1; }
    try { seteuid(absent); }
    catch (error) { if (error.message.startsWith("ERR_WORKER_UNSUPPORTED_OPERATION:")) refused += 1; }
    try { setegid(none); }
    catch (error) { if (error.message.startsWith("ERR_WORKER_UNSUPPORTED_OPERATION:")) refused += 1; }
    try { setegid(absent); }
    catch (error) { if (error.message.startsWith("ERR_WORKER_UNSUPPORTED_OPERATION:")) refused += 1; }
    try { setgroups(ids); }
    catch (error) { if (error.message.startsWith("ERR_WORKER_UNSUPPORTED_OPERATION:")) refused += 1; }
    try { setgroups(names); }
    catch (error) { if (error.message.startsWith("ERR_WORKER_UNSUPPORTED_OPERATION:")) refused += 1; }
    try { initgroups(absent, absent); }
    catch (error) { if (error.message.startsWith("ERR_WORKER_UNSUPPORTED_OPERATION:")) refused += 1; }
    try { initgroups(absent, none); }
    catch (error) { if (error.message.startsWith("ERR_WORKER_UNSUPPORTED_OPERATION:")) refused += 1; }
    try { initgroups(none, absent); }
    catch (error) { if (error.message.startsWith("ERR_WORKER_UNSUPPORTED_OPERATION:")) refused += 1; }
    try { initgroups(none, none); }
    catch (error) { if (error.message.startsWith("ERR_WORKER_UNSUPPORTED_OPERATION:")) refused += 1; }
    if (refused !== 14) throw new Error("worker process operations");
}

async function workerInput(): Task<void> {
    const input = stdin();
    const failed = input.onError((error: Error): void => { throw new Error(error.message); });
    const view = input.readable();
    if (input.isClosed() || input.destroyed() || view.isClosed()) throw new Error("premature close");
    const message = await input.readText();
    if ((message ?? "") !== "from parent") throw new Error("worker input");
    const tail = await input.readText();
    if ((tail ?? "") !== "�") throw new Error("incomplete UTF-8 at EOF");
    const end = await input.read();
    if (end !== null) throw new Error("extra worker data");
    for await (const chunk of input.values()) throw new Error("extra worker chunk");
    await input.finished();
    failed.close();
    input.close();
    if (!view.isClosed() || !input.destroyed() || !input.isClosed()) throw new Error("open after close");
}

async function parent(): Task<void> {
    const signal = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const exitLink = signal.downgrade();
    let options = new WorkerOptions();
    options.workerData = "stdout from worker";
    options.stdout = true;
    options.stdin = true;
    const worker = new Worker(argv()[1], options);
    const exit = worker.onExit(move((code: int32): void => {
        const live = exitLink.upgrade();
        if (live !== null) live.value.emit("exit", code === 0 ? "ok" : "error");
    }));
    const done = once(signal.value, "exit");
    if (worker.stdin === null) throw new Error("worker stdin");
    const bytes: uint8[] = [102, 114, 111, 109, 32, 112, 97, 114, 101, 110, 116, 226];
    await worker.stdin.write(move(bytes));
    await worker.stdin.end();
    const output = await text(worker.stdout.clone());
    const code = await move(done);
    if (code !== "ok" || output !== "stdout from worker") throw new Error("exit");
    exit.close();
    try {
        worker.postMessage("late");
        throw new Error("post after exit");
    } catch (error) {
        if (!error.message.startsWith("ERR_WORKER_NOT_RUNNING:")) throw move(error);
    }
    const final = worker.resourceLimits();
    if (final.maxOldGenerationSizeMb !== null || final.maxYoungGenerationSizeMb !== null ||
        final.codeRangeSizeMb !== null || final.stackSizeMb !== null || worker.threadName() !== null) {
        throw new Error("live limits after worker exit");
    }
    try {
        const invalid = new Worker("badfilename");
        throw new Error("bare entry accepted");
    } catch (error) {
        if (!error.message.startsWith("ERR_WORKER_PATH:")) throw move(error);
    }
    try {
        await worker.terminate();
        throw new Error("terminated an exited worker");
    } catch (error) {
        if (!error.message.startsWith("ERR_WORKER_ALREADY_TERMINATED")) throw move(error);
    }
    stdout().write(output + "\n");
    const errorLink = signal.downgrade();
    const missing = new Worker("./absent.mjs");
    const fail = missing.onError(move((error: Error): void => {
        const live = errorLink.upgrade();
        if (live !== null) live.value.emit("missing", error.message);
    }));
    const problem = await once(signal.value, "missing");
    if (!problem.startsWith("MODULE_NOT_FOUND:") && !problem.startsWith("ERR_MODULE_NOT_FOUND:")) {
        throw new Error(problem);
    }
    fail.close();
    stdout().write("missing entry\n");
}

export async function main(): Task<void> {
    if (!isMainThread()) {
        workerBoundary();
        await workerInput();
        const data = workerData();
        if (!is<string>(data)) throw new Error("missing data");
        const first = parentPort();
        const second = parentPort();
        if (first === null || second === null) throw new Error("missing parent");
        first.close();
        if (!second.isClosed()) throw new Error("aliases disagree");
        second.close();
        stdout().write(data);
        return;
    }
    await parent();
}
