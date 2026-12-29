import { isEmpty } from "common:text";
import { Copy } from "lang:capabilities";
import { AsyncSequence } from "lang:sequences";
import { Readable } from "../stream/readable";
import { Writable } from "../stream/writable";
import { ReadableSource, WritableSink, StreamCompletion } from "../stream/contracts";
import { EventSubscription } from "../events";
import { NativePort, adoptNative, closeNative, writeNative, readableFromBorrowedNative } from "../stream/platform";
import {
    ReadStreamHandle,
    stdoutStream,
    stderrStream,
    stdoutIsTTY,
    stderrIsTTY,
    stdoutColumns,
    stdoutRows,
    stderrColumns,
    stderrRows,
    stdinIsTTY,
    stdinIsRaw,
    setStdinRawMode,
    writeOut,
    writeError,
    onOutputResize,
    colorDepth,
    hasColors,
    clearLine,
    clearScreenDown,
    cursorTo,
    moveCursor,
} from "./native";
import { subscribeOutputError, subscribeOutputDrain, subscribeInputError } from "./events";

// Closing the endpoint detaches this use, leaving the process descriptor open.
class OutputSink implements WritableSink {
    private readonly port: NativePort;

    constructor(error: boolean) {
        const stream = error ? stderrStream() : stdoutStream();
        this.port = adoptNative(stream, false);
    }

    write(data: owned<uint8[]>): Task<void> {
        return writeNative(this.port, move(data));
    }
    async end(): Task<void> {
        closeNative(this.port);
    }
    close(): void {
        closeNative(this.port);
    }
}

function nullableUint32(value: float64 | null): uint32 | null {
    if (value === null) {
        return null;
    }
    if (!(value >= 0.0 && value <= 4294967295.0)) {
        return null;
    }
    const converted = uint32(value);
    if (float64(converted) !== value) {
        return null;
    }
    return converted;
}

export class WindowSize implements Copy {
    readonly columns: uint32;
    readonly rows: uint32;

    constructor(columns: uint32, rows: uint32) {
        this.columns = columns;
        this.rows = rows;
    }
}

export class WriteStream implements WritableSink, StreamCompletion {
    private readonly error: boolean;
    private readonly output: Writable;

    constructor(error: boolean) {
        this.error = error;
        this.output = new Writable(new OutputSink(error));
    }

    write(text: string): void {
        if (this.output.isClosed()) {
            throw new Error("ERR_STREAM_DESTROYED: The stream is destroyed");
        }
        if (this.output.writableEnded()) {
            throw new Error("ERR_STREAM_WRITE_AFTER_END: Write after end");
        }
        if (this.error) {
            writeError(text);
        } else {
            writeOut(text);
        }
    }

    write(data: owned<uint8[]>): Task<void> {
        return this.output.write(move(data));
    }
    end(): Task<void> {
        return this.output.end();
    }
    close(): void {
        this.output.close();
    }
    isClosed(): boolean {
        return this.output.isClosed();
    }
    destroyed(): boolean {
        return this.output.isClosed();
    }
    writableEnded(): boolean {
        return this.output.writableEnded();
    }

    isTTY(): boolean {
        if (this.error) {
            return stderrIsTTY();
        }
        return stdoutIsTTY();
    }

    columns(): uint32 | null {
        if (this.error) {
            return nullableUint32(stderrColumns());
        }
        return nullableUint32(stdoutColumns());
    }

    rows(): uint32 | null {
        if (this.error) {
            return nullableUint32(stderrRows());
        }
        return nullableUint32(stdoutRows());
    }

    private terminal(): boolean {
        if (this.isClosed()) {
            throw new Error("ERR_INVALID_STATE: The output stream is closed");
        }
        return this.isTTY();
    }

    getWindowSize(): WindowSize {
        if (this.terminal()) {
            const columns = this.columns();
            const rows = this.rows();
            if (columns !== null && rows !== null) {
                return new WindowSize(columns, rows);
            }
        }
        throw new Error("ERR_TTY_INIT_FAILED: The output has no terminal dimensions");
    }

    getColorDepth(): uint32 {
        if (!this.terminal()) {
            throw new Error("ERR_TTY_INIT_FAILED: The output is not a terminal");
        }
        return colorDepth(this.error);
    }

    hasColors(count: uint32): boolean {
        if (count < 2) {
            throw new Error("ERR_OUT_OF_RANGE: The color count must be at least 2");
        }
        return this.terminal() && hasColors(this.error, count);
    }

    hasColors(): boolean {
        return this.terminal() && hasColors(this.error, null);
    }

    clearLine(direction: int32): boolean {
        return this.terminal() && clearLine(this.error, direction);
    }

    clearScreenDown(): boolean {
        return this.terminal() && clearScreenDown(this.error);
    }

    cursorTo(x: int32, y: int32): boolean {
        return this.terminal() && cursorTo(this.error, x, y);
    }

    cursorTo(x: int32): boolean {
        return this.terminal() && cursorTo(this.error, x, null);
    }

    moveCursor(dx: int32, dy: int32): boolean {
        return this.terminal() && moveCursor(this.error, dx, dy);
    }

    writable(): Writable {
        return this.output.clone();
    }

    onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener> {
        return subscribeOutputError(this.error, move(listener));
    }

    onDrain(listener: owned<() => void>): origins<EventSubscription, listener> {
        return subscribeOutputDrain(this.error, move(listener));
    }

    onResize(listener: owned<() => void>): origins<EventSubscription, listener> {
        const remove = onOutputResize(this.error, move(listener));
        return new EventSubscription(move(remove));
    }

    finished(): Task<void> {
        return this.output.finished();
    }
}

export class ReadStream implements ReadableSource, StreamCompletion {
    private readonly handle: ReadStreamHandle;
    private readonly source: Readable;

    constructor(handle: owned<ReadStreamHandle>) {
        this.handle = move(handle);
        this.source = readableFromBorrowedNative(this.handle.stream());
    }

    read(): Task<uint8[] | null> {
        return this.source.read();
    }

    async readText(): Task<string | null> {
        const handle = this.handle;
        const chunk = await this.source.read();
        if (chunk === null) {
            const tail = handle.decodeEnd();
            if (tail.isEmpty()) {
                return null;
            }
            return tail;
        }
        return handle.decodeWrite(chunk);
    }

    close(): void {
        this.source.close();
    }

    isClosed(): boolean {
        return this.source.isClosed();
    }

    destroyed(): boolean {
        return this.source.isClosed();
    }

    isTTY(): boolean {
        return stdinIsTTY();
    }

    isRaw(): boolean {
        return stdinIsRaw();
    }

    setRawMode(enabled: boolean): void {
        if (this.isClosed()) {
            throw new Error("ERR_INVALID_STATE: The input stream is closed");
        }
        if (!this.isTTY()) {
            throw new Error("ERR_TTY_INIT_FAILED: The input stream is not a TTY");
        }
        setStdinRawMode(enabled);
    }

    readable(): Readable {
        return this.source.clone();
    }

    onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener> {
        return subscribeInputError(move(listener));
    }

    values(): AsyncSequence<uint8[]> {
        return this.source.values();
    }

    async finished(): Task<void> {
        await this.source.finished();
    }
}
