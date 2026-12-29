import { execFile, spawn, spawnSync } from "child_process";
import { coded, subscribe } from "../events/transport.mjs";

function optionsFor(options) {
    const result = {};
    for (const key of [
        "cwd",
        "shell",
        "timeout",
        "maxBuffer",
        "killSignal",
        "windowsHide",
        "windowsVerbatimArguments",
        "detached",
    ]) {
        if (options[key] !== null) {
            result[key] = options[key];
        }
    }
    if (options.shellPath !== null) {
        result.shell = options.shellPath;
    }
    if (options.env !== null) {
        result.env = Object.create(null);
        for (const { name, value } of options.env.entries) {
            result.env[name] = value;
        }
    }
    if (options.stdin !== null) {
        result.stdio = [options.stdin, options.stdout, options.stderr];
    }
    return result;
}

export function spawnProcess(file, args, options) {
    try {
        const child = spawn(file, args, optionsFor(options));
        // Register at creation. A caller can start waiting long after a failed spawn.
        const completion = new Promise((resolve, reject) => {
            const exit = (exitCode, signal) => resolve({ exitCode, signal });
            child.once("exit", exit);
            child.on("error", error => {
                if (child.pid !== undefined) {
                    return;
                }
                child.removeListener("exit", exit);
                reject(coded(error));
            });
        });
        // Observing an error is optional. Every wait still receives the original rejection.
        completion.catch(() => {});
        const { stdin, stdout, stderr, pid } = child;
        return { child, completion, stdin, stdout, stderr, pid: pid ?? null };
    } catch (error) {
        throw coded(error);
    }
}

export function waitChild(completion) {
    return completion;
}

export function execFileNative(file, args, options) {
    return new Promise((resolve, reject) => {
        const native = optionsFor(options);
        native.encoding = "buffer";
        try {
            execFile(file, args, native, (error, stdout, stderr) => {
                if (error && typeof error.code !== "number" && !error.signal) {
                    reject(coded(error));
                    return;
                }
                const exitCode = error === null ? 0 : typeof error.code === "number" ? error.code : null;
                resolve({ exitCode, signal: error?.signal ?? null, stdout, stderr });
            });
        } catch (error) {
            reject(coded(error));
        }
    });
}

export function spawnSyncProcess(file, args, options, input = null) {
    const native = optionsFor(options);
    if (input !== null) {
        native.input = input;
    }
    let result;
    try {
        result = spawnSync(file, args, native);
    } catch (error) {
        result = { error };
    }
    const { pid, status, signal, stdout, stderr, error } = result;
    const timedOut = error?.code === "ETIMEDOUT" && signal != null;
    return {
        pid: pid > 0 ? pid : null,
        status: status ?? null,
        signal: signal ?? null,
        stdout: stdout ?? new Uint8Array(),
        stderr: stderr ?? new Uint8Array(),
        errorCode: error && !timedOut ? error.code : null,
    };
}

export function killChild(child, signal) {
    if (child.exitCode !== null || child.signalCode !== null) {
        return false;
    }
    return child.kill(signal);
}

export function onChildExit(child, listener) {
    return subscribe(child, "exit", listener);
}

export function onChildClose(child, listener) {
    return subscribe(child, "close", listener);
}

export function onChildError(child, listener) {
    return subscribe(child, "error", listener, (call, error) => call(coded(error)));
}

export function onChildSpawn(child, listener) {
    return subscribe(child, "spawn", listener);
}

export class HostEnvironment {
    constructor(entries) {
        this.entries = entries;
    }
}
