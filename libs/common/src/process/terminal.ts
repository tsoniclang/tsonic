import { fromBytes } from "../text";
import { Clone } from "lang:capabilities";
import { operators } from "lang:arithmetic";
import { Rc } from "../rc";
import { Mutex } from "../mutex";
import { slot, executor } from "../threads";
import { standardStream, NativeStream } from "../stream/port";
import { terminal, terminalState, updateRawMode, type TerminalState } from "platform:process/native";
import { Utf8State, decodeUtf8, finishUtf8 } from "../text/utf8";

export function isTerminal(fd: int32): boolean {
    return fd >= 0 && terminal(fd) !== null;
}

export function terminalSize(fd: int32): uint32 | null {
    if (fd < 0) {
        return null;
    }
    const data = terminal(fd);
    return data === null ? null : data.size;
}

// The provider lends the terminal to this executor until its slot ends.
// A size query never creates a mode owner.
function rawMode(enabled: boolean | null): boolean {
    const state = slot<TerminalState>(executor, () => terminalState());
    return updateRawMode(state.value, enabled);
}

export function stdinIsRaw(): boolean {
    return rawMode(null);
}
export function setStdinRawMode(enabled: boolean): void {
    rawMode(enabled);
}

class Decoder {
    state: Utf8State;
    ended: boolean;

    constructor() {
        this.state = new Utf8State();
        this.ended = false;
    }

    decode(this: mut<Decoder>, data: Slice<uint8>, final: boolean): string {
        if (this.ended) {
            return "";
        }
        let out: uint8[] = [];
        if (final) {
            this.ended = true;
            finishUtf8(this.state, false, out);
        } else {
            decodeUtf8(this.state, data, false, out);
        }
        const text = fromBytes(out);
        if (text === null) {
            throw new Error("Invalid UTF-8 decoder output");
        }
        return text;
    }
}

export class ReadStreamHandle implements Clone {
    private readonly decoder: Rc<Mutex<Decoder>>;

    constructor() {
        this.decoder = new Rc<Mutex<Decoder>>(new Mutex<Decoder>(new Decoder()));
    }

    private constructor(decoder: owned<Rc<Mutex<Decoder>>>) {
        this.decoder = move(decoder);
    }

    [operators.clone](this: ReadStreamHandle): ReadStreamHandle {
        return new ReadStreamHandle(this.decoder.clone());
    }

    stream(): NativeStream {
        return standardStream(0);
    }

    decodeWrite(data: Slice<uint8>): string {
        let guard = this.decoder.value.lock();
        return guard.value.decode(data, false);
    }

    decodeEnd(): string {
        let guard = this.decoder.value.lock();
        return guard.value.decode([], true);
    }
}
