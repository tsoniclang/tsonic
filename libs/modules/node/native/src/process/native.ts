import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { contains, startsWith, toLowercase, toUppercase } from "common:text";
import { standardStream } from "common:stream/port";
import { Signal, prepareSignal, releaseSignal } from "common:process/signals";
import { nextSignal } from "common:process/signal-wait";
import { writeStandard } from "common:process/output";
import { terminalSize, isTerminal } from "common:process/terminal";
import type { NativeStream } from "../stream/native";
import { signals } from "../os/constants";
import { variable } from "../system/context";
import { streamListener, signalListener, dispatchSignal, removal, reportStream } from "../events/registry";

export { isTerminal, ReadStreamHandle } from "common:process/terminal";

export { stdinIsRaw, setStdinRawMode } from "common:process/terminal";

export function stdoutStream(): NativeStream {
    return standardStream(1);
}
export function stderrStream(): NativeStream {
    return standardStream(2);
}
export function stdinIsTTY(): boolean {
    return isTerminal(0);
}
export function stdoutIsTTY(): boolean {
    return isTerminal(1);
}
export function stderrIsTTY(): boolean {
    return isTerminal(2);
}
function output(fd: int32, text: string): void {
    try {
        writeStandard(fd, text);
    } catch (error) {
        reportStream(fd, false, error.message);
        throw move(error);
    }
}

export function writeOut(text: string): void {
    output(1, text);
}
export function writeError(text: string): void {
    output(2, text);
}

export function signalSupported(signal: string, child: boolean): boolean {
    return signals().get(child ? signal.toUppercase() : signal) !== null;
}

async function watch(source: owned<Rc<Signal>>): Task<void> {
    while (await nextSignal(source.clone())) {
        if (source.value.live.load()) {
            dispatchSignal(source.value.number);
        }
    }
}

export function onSignalNative(signal: string, listener: owned<() => void>): origins<() => void, listener> {
    const numbers = signals();
    const number = numbers.get(signal);
    if (number === null) {
        throw new Error("ERR_UNKNOWN_SIGNAL: Unknown signal: " + signal);
    }
    const source = prepareSignal(number);
    try {
        const ticket = signalListener(
            number,
            move((n: int32): void => {
                listener();
            }),
        );
        if (source !== null) {
            watch(move(source));
        }
        return removal(move(ticket));
    } catch (error) {
        releaseSignal(number);
        throw move(error);
    }
}

export function onOutputResize(isError: boolean, listener: owned<() => void>): origins<() => void, listener> {
    const fd: int32 = isError ? 2 : 1;
    if (!isTerminal(fd)) {
        return removal(
            signalListener(
                null,
                move((n: int32): void => {
                    listener();
                }),
            ),
        );
    }
    const previous = new Rc<Atomic<uint32>>(new Atomic<uint32>(terminalSize(fd) ?? 0));
    return onSignalNative(
        "SIGWINCH",
        move((): void => {
            const current = terminalSize(fd);
            if (current === null || previous.value.load() === current) {
                return;
            }
            previous.value.store(current);
            listener();
        }),
    );
}

function onError(fd: int32, listener: owned<(error: Error) => void>): origins<() => void, listener> {
    return removal(
        streamListener(
            fd,
            false,
            move((text: string, name: string, code: string | null, detail: string | null): void => {
                listener(new Error(text));
            }),
        ),
    );
}

export function onInputError(listener: owned<(error: Error) => void>): origins<() => void, listener> {
    return onError(0, move(listener));
}

export function onOutputError(
    isError: boolean,
    listener: owned<(error: Error) => void>,
): origins<() => void, listener> {
    return onError(isError ? 2 : 1, move(listener));
}

export function onOutputDrain(isError: boolean, listener: owned<() => void>): origins<() => void, listener> {
    return removal(
        streamListener(
            isError ? 2 : 1,
            true,
            move((text: string, name: string, code: string | null, detail: string | null): void => {
                listener();
            }),
        ),
    );
}

export function colorDepth(error: boolean): uint32 {
    const force = variable("FORCE_COLOR");
    if (force !== null) {
        if (force === "" || force === "true" || force === "1") {
            return 4;
        }
        if (force === "2") {
            return 8;
        }
        if (force === "3") {
            return 24;
        }
        return 1;
    }
    if (variable("NO_COLOR") !== null || variable("NODE_DISABLE_COLORS") !== null) {
        return 1;
    }
    const term = (variable("TERM") ?? "").toLowercase();
    if (term === "dumb") {
        return 1;
    }
    const colors = variable("COLORTERM");
    if (colors !== null && (colors === "truecolor" || colors === "24bit")) {
        return 24;
    }
    if (variable("TMUX") !== null || term.contains("256color")) {
        return 8;
    }
    if (
        term.startsWith("xterm") ||
        term.startsWith("screen") ||
        term.startsWith("vt100") ||
        term.startsWith("linux") ||
        term.contains("color") ||
        colors !== null
    ) {
        return 4;
    }
    return 1;
}

export function hasColors(error: boolean, count: uint32 | null): boolean {
    return (count ?? 16) <= uint32(1) << colorDepth(error);
}

function control(error: boolean, text: string): boolean {
    output(error ? 2 : 1, text);
    return true;
}

export function clearLine(error: boolean, direction: int32): boolean {
    return control(error, direction < 0 ? "\u001b[1K" : direction > 0 ? "\u001b[0K" : "\u001b[2K");
}

export function clearScreenDown(error: boolean): boolean {
    return control(error, "\u001b[0J");
}

export function cursorTo(error: boolean, x: int32, y: int32 | null): boolean {
    const column = int64(x) + 1;
    if (y === null) {
        return control(error, `\u001b[${column}G`);
    }
    return control(error, `\u001b[${int64(y) + 1};${column}H`);
}

export function moveCursor(error: boolean, dx: int32, dy: int32): boolean {
    let text = "";
    if (dx < 0) {
        text += `\u001b[${-int64(dx)}D`;
    }
    if (dx > 0) {
        text += `\u001b[${dx}C`;
    }
    if (dy < 0) {
        text += `\u001b[${-int64(dy)}A`;
    }
    if (dy > 0) {
        text += `\u001b[${dy}B`;
    }
    return control(error, text);
}
