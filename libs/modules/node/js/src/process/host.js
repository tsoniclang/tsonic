import { coded, subscribe } from "../events/transport.mjs";

function messageOf(value) {
    if (value instanceof Error) {
        return value.message;
    }
    if (typeof value === "string") {
        return value;
    }
    if (value !== null && typeof value === "object" && typeof value.message === "string") {
        return value.message;
    }
    return String(value);
}

export function readEnvironment(name) {
    return Object.hasOwn(process.env, name) ? process.env[name] : null;
}

export function writeOut(text) {
    process.stdout.write(text);
}

export function writeError(text) {
    process.stderr.write(text);
}

export function environmentNames() {
    return Object.keys(process.env);
}

export function setEnvironment(name, value) {
    try {
        process.env[name] = value;
    } catch (error) {
        throw coded(error);
    }
}

export function removeEnvironment(name) {
    try {
        delete process.env[name];
    } catch (error) {
        throw coded(error);
    }
}

export function onExitNative(listener) {
    return subscribe(process, "exit", listener, undefined, "exit");
}

export function onBeforeExitNative(listener) {
    return subscribe(process, "beforeExit", listener, undefined, "exit");
}

export function onUncaughtNative(listener) {
    return subscribe(
        process,
        "uncaughtException",
        listener,
        (call, error) => {
            const code =
                error !== null && typeof error === "object" && typeof error.code === "string" ? error.code : "";
            call(messageOf(error), code);
        },
        "exit",
    );
}

export function onUnhandledNative(listener) {
    return subscribe(process, "unhandledRejection", listener, (call, reason) => call(messageOf(reason)), "exit");
}

export function onSignalNative(signal, listener) {
    try {
        return subscribe(process, signal, listener, call => call(), "exit");
    } catch (error) {
        throw coded(error);
    }
}

export function stdoutIsTTY() {
    return process.stdout.isTTY === true;
}

export function stderrIsTTY() {
    return process.stderr.isTTY === true;
}

export function stdoutColumns() {
    return process.stdout.columns ?? null;
}

export function stdoutRows() {
    return process.stdout.rows ?? null;
}

export function stderrColumns() {
    return process.stderr.columns ?? null;
}

export function stderrRows() {
    return process.stderr.rows ?? null;
}

export function stdinIsTTY() {
    return process.stdin.isTTY === true;
}

export function onOutputResize(isError, listener) {
    const stream = isError ? process.stderr : process.stdout;
    return subscribe(stream, "resize", listener);
}

export function emitWarningNative(warning, isError, type, code, detail) {
    const value = isError ? new Error(warning) : warning;
    const options = {};
    let hasOptions = false;
    if (type !== null) {
        options.type = type;
        hasOptions = true;
    }
    if (code !== null) {
        options.code = code;
        hasOptions = true;
    }
    if (detail !== null) {
        options.detail = detail;
        hasOptions = true;
    }
    if (hasOptions) {
        process.emitWarning(value, options);
    } else {
        process.emitWarning(value);
    }
}

export function onWarningNative(listener) {
    return subscribe(
        process,
        "warning",
        listener,
        (call, warning) => {
            const error = warning instanceof Error ? warning : new Error(messageOf(warning));
            const type = typeof error.name === "string" && error.name.length > 0 ? error.name : "Warning";
            const code = typeof error.code === "string" ? error.code : null;
            const detail = typeof error.detail === "string" ? error.detail : null;
            call(error, type, code, detail);
        },
        "exit",
    );
}
