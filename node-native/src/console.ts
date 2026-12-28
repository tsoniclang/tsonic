import { ConsoleState, defaultState } from "./console/state";
import { Writable } from "./stream";
import {
    emitWarning,
    hrtime as processHrtime,
    stderr as processStderr,
    stdout as processStdout
} from "./process";
import {
    formatConsoleMilliseconds,
    formatConsoleParts,
    indentConsoleText,
    inspectConsoleText
} from "./console/format";

export class ConsoleOptions {
    stdout: Writable | null;
    stderr: Writable | null;
    ignoreErrors: boolean | null;
    colorMode: string | null;

    constructor() {
        this.stdout = null;
        this.stderr = null;
        this.ignoreErrors = null;
        this.colorMode = null;
    }
}

export class Console {
    private readonly out: Writable;
    private readonly err: Writable;
    private readonly ignore: boolean;
    private readonly outColors: boolean;
    private readonly errColors: boolean;
    private readonly state: ConsoleState;
    private readonly terminal: boolean;

    constructor(options: ConsoleOptions | null) {
        let mode = "auto";
        let ignore = true;
        let out: Writable | null = null;
        let err: Writable | null = null;
        if (options !== null) {
            mode = validateColorMode(options.colorMode ?? "auto");
            ignore = options.ignoreErrors ?? true;
            out = copy(options.stdout);
            err = copy(options.stderr);
        }
        let terminal = false;
        let errorTerminal = false;
        if (out === null) {
            const stream = processStdout();
            terminal = stream.isTTY();
            this.out = stream.writable();
        } else {
            this.out = move(out);
        }
        if (err === null) {
            const stream = processStderr();
            errorTerminal = stream.isTTY();
            this.err = stream.writable();
        } else {
            this.err = move(err);
        }
        this.ignore = ignore;
        this.terminal = terminal;
        this.outColors = colorEnabled(mode, terminal);
        this.errColors = colorEnabled(mode, errorTerminal);
        this.state = new ConsoleState();
    }

    constructor(state: ConsoleState) {
        const out = processStdout();
        const err = processStderr();
        this.out = out.writable();
        this.err = err.writable();
        this.terminal = out.isTTY();
        this.outColors = out.isTTY();
        this.errColors = err.isTTY();
        this.ignore = true;
        this.state = copy(state);
    }

    async log(message: string, ...parts: Slice<string>): Task<void> {
        const line = formatConsoleParts(message, parts, this.outColors);
        const text = indentConsoleText(line, this.state.depth()) + "\n";
        await this.deliver(false, text);
    }

    info(message: string, ...parts: Slice<string>): Task<void> {
        return this.log(message, ...parts);
    }

    warn(message: string, ...parts: Slice<string>): Task<void> {
        return this.error(message, ...parts);
    }

    async error(message: string, ...parts: Slice<string>): Task<void> {
        const line = formatConsoleParts(message, parts, this.errColors);
        const text = indentConsoleText(line, this.state.depth()) + "\n";
        await this.deliver(true, text);
    }

    debug(message: string, ...parts: Slice<string>): Task<void> {
        return this.log(message, ...parts);
    }

    async trace(message: string, ...parts: Slice<string>): Task<void> {
        const formatted = formatConsoleParts(message, parts, this.errColors);
        let content = "Trace";
        if (!formatted.isEmpty) {
            content = "Trace: " + formatted;
        }
        const text = indentConsoleText(content, this.state.depth()) + "\n";
        await this.deliver(true, text);
    }

    async dir(message: string): Task<void> {
        const line = inspectConsoleText(message, this.outColors);
        const text = indentConsoleText(line, this.state.depth()) + "\n";
        await this.deliver(false, text);
    }

    async assert(condition: boolean, message: string, ...parts: Slice<string>): Task<void> {
        if (condition) {
            return;
        }
        const formatted = formatConsoleParts(message, parts, this.errColors);
        const content = "Assertion failed: " + formatted;
        const text = indentConsoleText(content, this.state.depth()) + "\n";
        await this.deliver(true, text);
    }

    async count(label: string): Task<void> {
        const value = (this.state.count(label) ?? int64(0)) + int64(1);
        this.state.setCount(label, value);
        await this.deliver(false, indentConsoleText(copy(label) + ": " + `${value}`, this.state.depth()) + "\n");
    }

    countReset(label: string): void {
        if (this.state.count(label) === null) {
            emitWarning("Count for '" + label + "' does not exist");
            return;
        }
        this.state.setCount(label, int64(0));
    }

    async group(label: string, ...parts: Slice<string>): Task<void> {
        const formatted = formatConsoleParts(label, parts, this.outColors);
        const indent = this.state.depth();
        this.state.setDepth(indent + 1);
        await this.deliver(false, indentConsoleText(formatted, indent) + "\n");
    }

    async groupEnd(): Task<void> {
        const indent = this.state.depth();
        if (indent > 0) this.state.setDepth(indent - 1);
    }

    time(label: string): void {
        if (this.state.start(label) === null) this.state.setStart(label, processHrtime());
        else emitWarning("Label '" + label + "' already exists for console.time()");
    }

    private elapsed(label: string, finish: boolean): string | null {
        const start = this.state.start(label);
        if (start === null) {
            const method = finish ? "timeEnd" : "timeLog";
            emitWarning("No such label '" + label + "' for console." + method + "()");
            return null;
        }
        const elapsed = processHrtime() - start;
        if (finish) this.state.setStart(label, null);
        return copy(label) + ": " + formatConsoleMilliseconds(float64(elapsed) / 1000000.0);
    }

    async timeLog(label: string, ...parts: Slice<string>): Task<void> {
        const value = this.elapsed(label, false);
        if (value === null) return;
        let content = copy(value);
        if (parts.count > 0) {
            content += " " + formatConsoleParts(parts[0], parts.slice(1), this.outColors);
        }
        await this.deliver(false, indentConsoleText(content, this.state.depth()) + "\n");
    }

    async timeEnd(label: string): Task<void> {
        const content = this.elapsed(label, true);
        if (content === null) return;
        await this.deliver(false, indentConsoleText(content, this.state.depth()) + "\n");
    }

    async clear(): Task<void> {
        if (this.terminal) await this.deliver(false, "\u001b[1;1H\u001b[0J");
    }

    private async deliver(isError: boolean, text: string): Task<void> {
        let writer: Writable;
        if (isError) {
            writer = copy(this.err);
        } else {
            writer = copy(this.out);
        }
        const ignore = this.ignore;
        if (ignore) {
            try {
                await writer.write(text);
            } catch {
            }
            return;
        }
        await writer.write(text);
    }
}

function colorEnabled(mode: string, terminal: boolean): boolean {
    if (mode === "always") {
        return true;
    }
    if (mode === "never") {
        return false;
    }
    return terminal;
}

function validateColorMode(value: string): string {
    if (value === "auto" || value === "always" || value === "never") {
        return value;
    }
    throw new Error('ERR_INVALID_ARG_VALUE: The value of "colorMode" is invalid: ' + value);
}

export function log(message: string, ...parts: Slice<string>): Task<void> {
    const target = new Console(defaultState());
    return target.log(message, ...parts);
}

export function info(message: string, ...parts: Slice<string>): Task<void> {
    const target = new Console(defaultState());
    return target.info(message, ...parts);
}

export function warn(message: string, ...parts: Slice<string>): Task<void> {
    const target = new Console(defaultState());
    return target.warn(message, ...parts);
}

export function error(message: string, ...parts: Slice<string>): Task<void> {
    const target = new Console(defaultState());
    return target.error(message, ...parts);
}

export function debug(message: string, ...parts: Slice<string>): Task<void> {
    const target = new Console(defaultState());
    return target.debug(message, ...parts);
}

export function trace(message: string, ...parts: Slice<string>): Task<void> {
    const target = new Console(defaultState());
    return target.trace(message, ...parts);
}

export function dir(message: string): Task<void> {
    const target = new Console(defaultState());
    return target.dir(message);
}

export function assert(condition: boolean, message: string, ...parts: Slice<string>): Task<void> {
    const target = new Console(defaultState());
    return target.assert(condition, message, ...parts);
}

export function count(label: string): Task<void> {
    const target = new Console(defaultState());
    return target.count(label);
}

export function countReset(label: string): void {
    const target = new Console(defaultState());
    target.countReset(label);
}

export function group(label: string, ...parts: Slice<string>): Task<void> {
    const target = new Console(defaultState());
    return target.group(label, ...parts);
}

export function groupEnd(): Task<void> {
    const target = new Console(defaultState());
    return target.groupEnd();
}

export function time(label: string): void {
    const target = new Console(defaultState());
    target.time(label);
}

export function timeLog(label: string, ...parts: Slice<string>): Task<void> {
    const target = new Console(defaultState());
    return target.timeLog(label, ...parts);
}

export function timeEnd(label: string): Task<void> {
    const target = new Console(defaultState());
    return target.timeEnd(label);
}

export function clear(): Task<void> {
    const target = new Console(defaultState());
    return target.clear();
}
