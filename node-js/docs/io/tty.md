# Terminal streams

## node:tty

```ts
export function isatty(fd: int32): boolean;

export class WindowSize implements ImplicitlyCopyable {
    readonly columns: uint32;
    readonly rows: uint32;
    constructor(columns: uint32, rows: uint32);
}

export class WriteStream implements WritableSink, StreamCompletion {
    constructor(error: boolean);
    write(text: string): void;
    write(data: owned<uint8[]>): Task<void>;
    end(): Task<void>;
    close(): void;
    isClosed(): boolean;
    destroyed(): boolean;
    writableEnded(): boolean;
    isTTY(): boolean;
    columns(): uint32 | null;
    rows(): uint32 | null;
    getWindowSize(): WindowSize;
    getColorDepth(): uint32;
    hasColors(count: uint32): boolean;
    hasColors(): boolean;
    clearLine(direction: int32): boolean;
    clearScreenDown(): boolean;
    cursorTo(x: int32, y: int32): boolean;
    cursorTo(x: int32): boolean;
    moveCursor(dx: int32, dy: int32): boolean;
    writable(): Writable;
    onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>;
    onDrain(listener: owned<() => void>): origins<EventSubscription, listener>;
    onResize(listener: owned<() => void>): origins<EventSubscription, listener>;
    finished(): Task<void>;
}

export class ReadStream implements ReadableSource, StreamCompletion {
    constructor(handle: owned<ReadStreamHandle>);
    read(): Task<uint8[] | null>;
    readText(): Task<string | null>;
    close(): void;
    isClosed(): boolean;
    destroyed(): boolean;
    isTTY(): boolean;
    isRaw(): boolean;
    setRawMode(enabled: boolean): void;
    readable(): Readable;
    onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>;
    values(): AsyncSequence<uint8[]>;
    finished(): Task<void>;
}
```

The process and tty modules export the same stream classes. Use stdin,
stdout and stderr from node:process to get the standard endpoints. The
library does not open or take ownership of an arbitrary terminal descriptor.
Generic byte streams need no terminal accessors. The input supports raw
mode. Output supports resize notifications, current dimensions, colors
and cursor operations. WindowSize represents the pair returned by Node.

isatty returns false for a descriptor that does not refer to a terminal.
On a pipe, raw mode and operations requiring dimensions or color depth
fail with ERR_TTY_INIT_FAILED. Cursor operations and hasColors return false.
A closed wrapper refuses terminal operations with ERR_INVALID_STATE.
The color count, when specified, must be at least two. A negative, zero or
positive clearLine direction clears left, all or right. On a terminal the
return value of cursor operations is the platform write result.

src/tty.ts imports isatty from the host. src/process/streams.ts owns stream
behavior. src/process/native-host.js calls the terminal methods on the selected
process output. It keeps no application values. Installed tests exercise
null rows and columns on pipes, default color count and closed handles. The pseudo-terminal also receives the clear sequence from `node:console`.

### Files of tty

- `contract/cases/tty/standard.out`, `contract/cases/tty/standard.ts`
- `src/tty.ts`
