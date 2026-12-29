import { Map } from "common:collections";
import { environmentSnapshot } from "../process/environment";
import { validateSignal } from "../process/events";
import type { NativeOptions } from "./native";

export class ExecFileOptions {
    cwd: string | null;
    env: Map<string, string> | null;
    timeout: uint32 | null;
    maxBuffer: uint32 | null;
    killSignal: string | null;
    shell: boolean | string | null;
    windowsHide: boolean | null;
    windowsVerbatimArguments: boolean | null;

    constructor() {
        this.cwd = null;
        this.env = null;
        this.timeout = null;
        this.maxBuffer = null;
        this.killSignal = null;
        this.shell = null;
        this.windowsHide = null;
        this.windowsVerbatimArguments = null;
    }
}

export class SpawnOptions {
    cwd: string | null;
    env: Map<string, string> | null;
    stdin: string | null;
    stdout: string | null;
    stderr: string | null;
    detached: boolean | null;
    shell: boolean | string | null;
    windowsHide: boolean | null;
    windowsVerbatimArguments: boolean | null;
    timeout: uint32 | null;
    killSignal: string | null;

    constructor() {
        this.cwd = null;
        this.env = null;
        this.stdin = null;
        this.stdout = null;
        this.stderr = null;
        this.detached = null;
        this.shell = null;
        this.windowsHide = null;
        this.windowsVerbatimArguments = null;
        this.timeout = null;
        this.killSignal = null;
    }
}

export class ExecFileSyncOptions {
    cwd: string | null;
    env: Map<string, string> | null;
    timeout: uint32 | null;
    maxBuffer: uint32 | null;
    killSignal: string | null;
    shell: boolean | string | null;
    windowsHide: boolean | null;
    windowsVerbatimArguments: boolean | null;

    constructor() {
        this.cwd = null;
        this.env = null;
        this.timeout = null;
        this.maxBuffer = null;
        this.killSignal = null;
        this.shell = null;
        this.windowsHide = null;
        this.windowsVerbatimArguments = null;
    }
}

export class SpawnSyncOptions {
    cwd: string | null;
    env: Map<string, string> | null;
    input: uint8[] | null;
    stdin: string | null;
    stdout: string | null;
    stderr: string | null;
    timeout: uint32 | null;
    maxBuffer: uint32 | null;
    killSignal: string | null;
    shell: boolean | string | null;
    detached: boolean | null;
    windowsHide: boolean | null;
    windowsVerbatimArguments: boolean | null;

    constructor() {
        this.cwd = null;
        this.env = null;
        this.input = null;
        this.stdin = null;
        this.stdout = null;
        this.stderr = null;
        this.timeout = null;
        this.maxBuffer = null;
        this.killSignal = null;
        this.shell = null;
        this.detached = null;
        this.windowsHide = null;
        this.windowsVerbatimArguments = null;
    }
}

type LaunchFields = {
    cwd: string | null;
    stdin: string | null;
    stdout: string | null;
    stderr: string | null;
    detached: boolean | null;
    shell: boolean | string | null;
    timeout: uint32 | null;
    maxBuffer: uint32 | null;
    killSignal: string | null;
    windowsHide: boolean | null;
    windowsVerbatimArguments: boolean | null;
};
function shellValue(shell: boolean | string | null, command: boolean): boolean | string | null {
    if (command && !is<string>(shell)) {
        return true;
    }
    return shell;
}

function streamChoice(choice: string | null): string {
    if (choice === null) {
        return "pipe";
    }
    if (choice === "pipe" || choice === "ignore" || choice === "inherit") {
        return choice.clone();
    }
    throw new Error("ERR_INVALID_ARG_VALUE: The stdio choice must be pipe, ignore or inherit");
}

function buildNative(fields: LaunchFields, env: Map<string, string> | null): NativeOptions {
    if (fields.killSignal !== null) {
        validateSignal(fields.killSignal, true);
    }
    return {
        cwd: fields.cwd,
        env: environmentSnapshot(env),
        stdin: fields.stdin,
        stdout: fields.stdout,
        stderr: fields.stderr,
        detached: fields.detached,
        shell: fields.shell,
        timeout: fields.timeout,
        maxBuffer: fields.maxBuffer,
        killSignal: fields.killSignal,
        windowsHide: fields.windowsHide,
        windowsVerbatimArguments: fields.windowsVerbatimArguments,
    };
}

export function buildExecFileOptions(options: ExecFileOptions, command: boolean): NativeOptions {
    return buildNative(
        {
            cwd: options.cwd,
            stdin: null,
            stdout: null,
            stderr: null,
            detached: null,
            shell: shellValue(options.shell, command),
            timeout: options.timeout,
            maxBuffer: options.maxBuffer,
            killSignal: options.killSignal,
            windowsHide: options.windowsHide,
            windowsVerbatimArguments: options.windowsVerbatimArguments,
        },
        options.env,
    );
}

export function buildExecFileSyncOptions(options: ExecFileSyncOptions, command: boolean): NativeOptions {
    return buildNative(
        {
            cwd: options.cwd,
            stdin: null,
            stdout: null,
            stderr: null,
            detached: null,
            shell: shellValue(options.shell, command),
            timeout: options.timeout,
            maxBuffer: options.maxBuffer,
            killSignal: options.killSignal,
            windowsHide: options.windowsHide,
            windowsVerbatimArguments: options.windowsVerbatimArguments,
        },
        options.env,
    );
}

export function buildSpawnOptions(options: SpawnOptions): NativeOptions {
    return buildNative(
        {
            cwd: options.cwd,
            stdin: streamChoice(options.stdin),
            stdout: streamChoice(options.stdout),
            stderr: streamChoice(options.stderr),
            detached: options.detached,
            shell: options.shell,
            timeout: options.timeout,
            maxBuffer: null,
            killSignal: options.killSignal,
            windowsHide: options.windowsHide,
            windowsVerbatimArguments: options.windowsVerbatimArguments,
        },
        options.env,
    );
}

export function buildSpawnSyncOptions(options: SpawnSyncOptions): NativeOptions {
    return buildNative(
        {
            cwd: options.cwd,
            stdin: streamChoice(options.stdin),
            stdout: streamChoice(options.stdout),
            stderr: streamChoice(options.stderr),
            detached: options.detached,
            shell: options.shell,
            timeout: options.timeout,
            maxBuffer: options.maxBuffer,
            killSignal: options.killSignal,
            windowsHide: options.windowsHide,
            windowsVerbatimArguments: options.windowsVerbatimArguments,
        },
        options.env,
    );
}
