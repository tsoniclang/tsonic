import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";

import { Readable } from "./readable";
import { Writable } from "./writable";
import { Duplex } from "./duplex";
import { Transform } from "./transform/stage";
import { ReadableSource, WritableSink } from "./contracts";

import { NativeStream, NativePort, hostTake, hostWait, hostPause, hostWrite, hostEnd } from "./native";

export { NativeStream, NativePort };

// The platform reports readiness only. A closed task must never pull the next chunk.
export class StreamReader implements Clone {
    private readonly port: NativePort;
    private readonly busy: Rc<Atomic<boolean>>;

    constructor(port: NativePort) {
        this.port = port.clone();
        this.busy = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    }

    async read(): Task<uint8[] | null> {
        const port = this.port.clone();
        const busy = this.busy.clone();
        if (busy.value.load()) {
            throw new Error("ERR_STREAM_BUSY: A read is already pending");
        }
        busy.value.store(true);
        try {
            while (true) {
                const data = hostTake(port);
                if (data !== null) {
                    return move(data);
                }
                if (port.state.ended()) {
                    return null;
                }
                await hostWait(port);
            }
        } finally {
            busy.value.store(false);
        }
    }

    pause(): void {
        hostPause(this.port, true);
    }
    resume(): void {
        hostPause(this.port, false);
    }
}

export function writeNative(port: NativePort, data: owned<uint8[]>): Task<void> {
    return hostWrite(port.clone(), move(data));
}

export function endNative(port: NativePort): Task<void> {
    return hostEnd(port.clone());
}

export function closeNative(port: NativePort): void {
    port.close();
}

export function readableFromNative(native: NativeStream): Readable {
    return new Readable(new NativeReadableSource(new NativePort(native, true)));
}

export function readableFromBorrowedNative(native: NativeStream): Readable {
    return new Readable(new NativeReadableSource(new NativePort(native, false)));
}

export function writableFromNative(native: NativeStream): Writable {
    return new Writable(new NativeWritableSink(new NativePort(native, true)));
}

export function duplexFromNative(native: NativeStream): Duplex {
    const port = new NativePort(native, true);
    return new Duplex(new NativeReadableSource(port.clone()), new NativeWritableSink(move(port)));
}

export function transformFromNative(native: NativeStream): Transform {
    return new Transform(duplexFromNative(native));
}

export class NativeReadableSource implements ReadableSource {
    private readonly reader: StreamReader;
    private readonly port: NativePort;

    constructor(port: owned<NativePort>) {
        this.reader = new StreamReader(port);
        this.port = move(port);
    }

    read(): Task<uint8[] | null> {
        return this.reader.read();
    }

    close(): void {
        closeNative(this.port);
    }
}

export class NativeWritableSink implements WritableSink {
    private readonly port: NativePort;

    constructor(port: owned<NativePort>) {
        this.port = move(port);
    }

    write(data: owned<uint8[]>): Task<void> {
        return writeNative(this.port, move(data));
    }

    end(): Task<void> {
        return endNative(this.port);
    }

    close(): void {
        closeNative(this.port);
    }
}
