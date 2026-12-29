import { Input } from "../input";
import { append, compressed, repeated } from "./encode";

function begin(target: mut<uint8[]>, known: boolean, size: uint32): void {
    append(target, 0xfd2fb528, 4);
    if (!known) {
        target.push(0);
        target.push(56);
    } else if (size < 256) {
        target.push(32);
        target.push(uint8(size));
    } else if (size < 65792) {
        target.push(96);
        append(target, size - 256, 2);
    } else {
        target.push(160);
        append(target, size, 4);
    }
}

function block(target: mut<uint8[]>, raw: Slice<uint8>, level: int32, last: boolean): void {
    const end: uint32 = last ? 1 : 0;
    if (repeated(raw)) {
        append(target, (raw.len() << 3) | 2 | end, 3);
        target.push(raw[0]);
        return;
    }
    const encoded = compressed(raw, level);
    if (encoded.len() !== 0 && encoded.len() < raw.len()) {
        append(target, (encoded.len() << 3) | 4 | end, 3);
        for (const byte of encoded) {
            target.push(byte);
        }
    } else {
        append(target, (raw.len() << 3) | end, 3);
        for (const byte of raw) {
            target.push(byte);
        }
    }
}

export class ZstdWriter {
    private readonly level: int32;
    private started: boolean;
    private ended: boolean;
    private input: uint8[];
    private pending: uint8[];
    private cursor: uint32;

    constructor(level: int32) {
        this.level = level;
        this.started = false;
        this.ended = false;
        this.input = [];
        this.pending = [];
        this.cursor = 0;
    }

    pull(this: mut<ZstdWriter>, input: mut<Input>, limit: uint32, flush: int32): uint8[] {
        let result: uint8[] = [];
        if (!this.started) {
            begin(this.pending, input.final(), input.left());
            this.started = true;
        }
        while (result.len() < limit) {
            while (this.cursor < this.pending.len() && result.len() < limit) {
                result.push(this.pending[this.cursor]);
                this.cursor += 1;
            }
            if (this.cursor < this.pending.len()) {
                break;
            }
            this.pending.clear();
            this.cursor = 0;
            if (this.ended) {
                input.drain(true);
                break;
            }
            while (this.input.len() < 131072 && input.left() > 0) {
                this.input.push(input.byte());
            }
            const last = input.final() && input.left() === 0;
            if (!last && this.input.len() < 131072 && (flush === 0 || this.input.len() === 0)) {
                input.drain(false);
                break;
            }
            block(this.pending, this.input, this.level, last);
            this.input.clear();
            this.ended = last;
        }
        return move(result);
    }
}
