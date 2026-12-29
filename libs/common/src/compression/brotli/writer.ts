import { Input } from "../input";
import { Writer } from "../writer";
import { power } from "./bits";
import { encode } from "./encode";

function begin(out: mut<Writer>, width: uint32): void {
    if (width === 16) {
        out.put(0, 1);
    } else if (width === 17) {
        out.put(1, 7);
    } else if (width < 16) {
        out.put(1 + ((width - 8) << 4), 7);
    } else {
        out.put(1 + ((width - 17) << 1), 4);
    }
}

export class BrotliWriter {
    private readonly size: uint32;
    private readonly quality: uint32;
    private readonly mode: int32;
    private raw: uint8[];
    private out: Writer;
    private ended: boolean;
    private flushed: boolean;

    constructor(quality: int32, window: int32, mode: int32) {
        let out = new Writer();
        begin(out, uint32(window));
        const maximum = power(uint32(window)) - 16;
        this.size = maximum < 65536 ? maximum : 65536;
        this.out = move(out);
        this.quality = uint32(quality);
        this.mode = mode;
        this.raw = [];
        this.ended = false;
        this.flushed = false;
    }

    private block(this: mut<BrotliWriter>): void {
        const count = this.raw.len();
        let candidate = this.out.partial();
        const stored = ((candidate.bitCount() + 20 + 7) >> 3) * 8 + count * 8;
        candidate.put(0, 3);
        candidate.put(count - 1, 16);
        candidate.put(0, 1);
        encode(candidate, this.raw, this.quality, this.mode);
        if (candidate.bitCount() < stored) {
            this.out = move(candidate);
        } else {
            this.out.put(0, 3);
            this.out.put(count - 1, 16);
            this.out.put(1, 1);
            this.out.align();
            for (const byte of this.raw) {
                this.out.put(uint32(byte), 8);
            }
        }
        this.raw.clear();
    }

    pull(this: mut<BrotliWriter>, input: mut<Input>, limit: uint32, flush: int32): uint8[] {
        let result: uint8[] = [];
        while (this.out.drain(result, limit)) {
            if (this.ended || this.flushed) {
                this.flushed = false;
                input.drain(this.ended);
                break;
            }
            while (this.raw.len() < this.size && input.left() > 0) {
                this.raw.push(input.byte());
            }
            const complete = input.left() === 0;
            const final = complete && input.final();
            if (this.raw.len() < this.size && !final && flush === 0) {
                input.drain(false);
                break;
            }
            if (this.raw.len() > 0) {
                this.block();
            }
            if (final) {
                this.out.put(3, 2);
                this.out.align();
                this.ended = true;
            } else if (complete && flush !== 0) {
                this.out.put(6, 6);
                this.out.align();
                this.flushed = true;
            }
        }
        return move(result);
    }
}
