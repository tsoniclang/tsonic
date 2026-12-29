import { StringDecoder } from "string_decoder";
import { constants as osConstants } from "os";
import { coded, subscribe } from "../events/transport.mjs";
export {
    onOutputResize,
    stderrColumns,
    stderrIsTTY,
    stderrRows,
    stdinIsTTY,
    stdoutColumns,
    stdoutIsTTY,
    stdoutRows,
    writeError,
    writeOut,
} from "./host.js";

export class ProcessEnvHandle {}

export class ReadStreamHandle {
    #decoder;

    constructor() {
        this.#decoder = new StringDecoder("utf8");
    }

    stream() {
        return process.stdin;
    }

    decodeWrite(data) {
        return this.#decoder.write(data);
    }

    decodeEnd() {
        return this.#decoder.end();
    }
}

export function stdoutStream() {
    return process.stdout;
}

export function stderrStream() {
    return process.stderr;
}

export function stdinIsRaw() {
    return process.stdin.isRaw === true;
}

export function setStdinRawMode(enabled) {
    try {
        process.stdin.setRawMode(enabled);
    } catch (error) {
        throw coded(error);
    }
}

export function signalSupported(signal, child) {
    return Object.hasOwn(osConstants.signals, child ? signal.toUpperCase() : signal);
}

function report(call, error) {
    call(error instanceof Error ? error : new Error(String(error)));
}

export function onOutputError(isError, listener) {
    return subscribe(isError ? process.stderr : process.stdout, "error", listener, report);
}

export function onOutputDrain(isError, listener) {
    return subscribe(isError ? process.stderr : process.stdout, "drain", listener);
}

export function onInputError(listener) {
    return subscribe(process.stdin, "error", listener, report);
}

export function hrtimeNanoseconds() {
    return String(process.hrtime.bigint());
}

export function versionsSnapshot() {
    const versions = process.versions;
    const entries = [];
    for (const name of Object.keys(versions)) {
        entries.push({ name: name, value: String(versions[name]) });
    }
    return entries;
}

export function readExitCode() {
    const value = process.exitCode;
    return typeof value === "number" ? value : null;
}

export function writeExitCode(value) {
    process.exitCode = value ?? undefined;
}

export function readTitle() {
    return process.title;
}

export function writeTitle(title) {
    try {
        process.title = title;
    } catch (error) {
        throw coded(error);
    }
}

export function writeUmask(mask) {
    try {
        return process.umask(mask);
    } catch (error) {
        throw coded(error);
    }
}

export function killProcess(pid, signal) {
    try {
        return process.kill(pid, signal) === true;
    } catch (error) {
        throw coded(error);
    }
}

function credentialOperation(operation, name) {
    if (typeof operation !== "function") {
        throw new Error("ERR_UNSUPPORTED_OPERATION: process." + name + " is not available on this platform");
    }
    return operation;
}

function credentialFunction(kind) {
    if (kind === 0) {
        return [process.getuid, process.setuid, "getuid", "setuid"];
    }
    if (kind === 1) {
        return [process.geteuid, process.seteuid, "geteuid", "seteuid"];
    }
    if (kind === 2) {
        return [process.getgid, process.setgid, "getgid", "setgid"];
    }
    return [process.getegid, process.setegid, "getegid", "setegid"];
}

export function getUserId(kind) {
    const [read, , readName] = credentialFunction(kind);
    try {
        return credentialOperation(read, readName).call(process);
    } catch (error) {
        throw coded(error);
    }
}

export function setUserId(kind, isName, id, name) {
    const [, write, , writeName] = credentialFunction(kind);
    try {
        credentialOperation(write, writeName).call(process, isName ? name : id);
    } catch (error) {
        throw coded(error);
    }
}

export function getGroupIds() {
    try {
        return Array.from(credentialOperation(process.getgroups, "getgroups").call(process));
    } catch (error) {
        throw coded(error);
    }
}

export function setGroupIds(ids) {
    try {
        credentialOperation(process.setgroups, "setgroups").call(process, Array.from(ids));
    } catch (error) {
        throw coded(error);
    }
}

export function setGroupNames(names) {
    try {
        credentialOperation(process.setgroups, "setgroups").call(process, Array.from(names));
    } catch (error) {
        throw coded(error);
    }
}

export function initGroups(user, uid, group, gid) {
    try {
        credentialOperation(process.initgroups, "initgroups").call(process, user ?? uid, group ?? gid);
    } catch (error) {
        throw coded(error);
    }
}

function output(error) {
    return error ? process.stderr : process.stdout;
}

export function colorDepth(error) {
    return output(error).getColorDepth();
}

export function hasColors(error, count) {
    return output(error).hasColors(count ?? undefined);
}

export function clearLine(error, direction) {
    return output(error).clearLine(direction);
}

export function clearScreenDown(error) {
    return output(error).clearScreenDown();
}

export function cursorTo(error, x, y) {
    return output(error).cursorTo(x, y ?? undefined);
}

export function moveCursor(error, dx, dy) {
    return output(error).moveCursor(dx, dy);
}
