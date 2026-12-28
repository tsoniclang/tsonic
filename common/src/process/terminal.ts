import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { standardStream, NativeStream } from "../stream/port";
import { rawMode, terminal } from "platform:process/native";
import { Utf8State, decodeUtf8, finishUtf8 } from "../text/utf8";

export function isTerminal(fd: int32): boolean { return fd >= 0 && terminal(fd) !== null; }

export function terminalSize(fd: int32): uint32 | null {
    if (fd < 0) return null;
    const data = terminal(fd);
    return data === null ? null : data.size;
}

export function stdinIsRaw(): boolean { return rawMode(null); }
export function setStdinRawMode(enabled: boolean): void { rawMode(enabled); }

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
