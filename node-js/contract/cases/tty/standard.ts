import { startsWith } from "common:text";
import { Console } from "node:console";
import { isatty, WindowSize } from "node:tty";
import { stdin, stdout, stderr, ReadStream, WriteStream } from "node:process";

function checkOutput(stream: WriteStream, fd: int32): void {
    if (stream.isTTY() !== isatty(fd)) throw new Error("output mismatch");
    if (stream.isTTY()) {
        const size: WindowSize = stream.getWindowSize();
        const columns = stream.columns();
        const rows = stream.rows();
        if (columns === null || rows === null) throw new Error("no dimensions");
        if (columns !== size.columns || rows !== size.rows) throw new Error("window size mismatch");
        if (size.columns !== 80 || size.rows !== 24) throw new Error("terminal dimensions");
        const bits = stream.getColorDepth();
        if (bits < 1 || !stream.hasColors(2) || stream.hasColors() !== (bits >= 4)) throw new Error("color capability");
        stream.cursorTo(0);
        stream.cursorTo(0, 0);
        stream.moveCursor(1, 0);
        stream.clearLine(0);
        stream.clearScreenDown();
    } else {
        if (stream.columns() !== null || stream.rows() !== null) throw new Error("pipe dimensions");
        if (stream.hasColors() || stream.cursorTo(0) || stream.moveCursor(1, 0)) throw new Error("pipe");
        if (stream.clearScreenDown() || stream.clearLine(0)) throw new Error("pipe clear");
        try {
            stream.getWindowSize();
            throw new Error("pipe had dimensions");
        } catch (error) {
            if (!error.message.startsWith("ERR_TTY_INIT_FAILED:")) throw move(error);
        }
    }
    try {
        stream.hasColors(1);
        throw new Error("accepted one color");
    } catch (error) {
        if (!error.message.startsWith("ERR_OUT_OF_RANGE:")) throw move(error);
    }
    stream.close();
    try {
        stream.hasColors();
        throw new Error("closed terminal");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_STATE:")) throw move(error);
    }
}

function checkInput(stream: ReadStream): void {
    if (stream.isTTY() !== isatty(0)) throw new Error("stdin mismatch");
    if (stream.isTTY()) {
        const previous = stream.isRaw();
        try {
            stream.setRawMode(!previous);
            if (stream.isRaw() === previous) throw new Error("raw mode");
        } finally {
            stream.setRawMode(previous);
        }
    } else {
        try {
            stream.setRawMode(true);
            throw new Error("pipe changed mode");
        } catch (error) {
            if (!error.message.startsWith("ERR_TTY_INIT_FAILED:")) throw move(error);
        }
    }
    stream.close();
}

export async function main(): Task<void> {
    const dimensions = new WindowSize(120, 32);
    if (dimensions.columns !== 120 || dimensions.rows !== 32) throw new Error("dimensions");
    if (isatty(-1)) throw new Error("unknown descriptor");
    checkInput(stdin());
    checkOutput(stdout(), 1);
    checkOutput(stderr(), 2);
    const terminal = new Console(null);
    await terminal.clear();
    stdout().write("terminal checks passed\n");
}
