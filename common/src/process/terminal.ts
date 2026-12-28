import { standard, close, waitReady } from "platform:io";
import { write } from "../io";
import { standardStream, NativeStream } from "../stream/port";
import { rawMode, terminal } from "platform:process/native";
import { Utf8State, decodeUtf8, finishUtf8 } from "../text/utf8";
import { advanceWrite } from "../stream";

export function isTerminal(fd: int32): boolean { return fd >= 0 && terminal(fd) !== null; }

export function terminalSize(fd: int32): uint32 | null {
    if (fd < 0) return null;
    const data = terminal(fd);
    return data === null ? null : data.size;
}

export function stdinIsRaw(): boolean { return rawMode(null); }
export function setStdinRawMode(enabled: boolean): void { rawMode(enabled); }

export function writeStandard(fd: int32, text: string): void {
    const bytes = text.toBytes();
    if (bytes.count === 0) return;
    const port = standard(fd);
    try {
        let offset: uint32 = 0;
        while (offset < bytes.count) {
            const n = write(port, bytes.slice(offset), null);
            if (n === null) throw new Error("EPIPE: Broken pipe");
            if (n === 0) waitReady([port], [true], -1);
            else offset = advanceWrite(bytes.count, offset, n, false);
        }
    } finally { close(port); }
}

class Decoder {
    state: Utf8State;
    ended: boolean;

    constructor() {
        this.state = new Utf8State();
        this.ended = false;
    }

    decode(this: mut<Decoder>, data: Slice<uint8>, final: boolean): string {
        if (this.ended) return "";
        let out: uint8[] = [];
        if (final) {
            this.ended = true;
            finishUtf8(this.state, false, out);
        } else {
            decodeUtf8(this.state, data, false, out);
        }
        const text = string.fromBytes(out);
        if (text === null) throw new Error("Invalid UTF-8 decoder output");
        return text;
    }
}

export class ReadStreamHandle implements Copyable {
    private readonly decoder: Shared<Mutex<Decoder>>;

    constructor() {
        this.decoder = new Shared<Mutex<Decoder>>(new Mutex<Decoder>(new Decoder()));
    }

    stream(): NativeStream { return standardStream(0); }

    decodeWrite(data: Slice<uint8>): string {
        using guard = this.decoder.value.lock();
        return guard.value.decode(data, false);
    }

    decodeEnd(): string {
        using guard = this.decoder.value.lock();
        return guard.value.decode([], true);
    }
}
