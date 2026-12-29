import { replace } from "../../ownership";
import { Input, corrupt } from "../input";
import { little, power } from "./bits";
import { Blocks } from "./block";
import { Checksum } from "./checksum";

const magic: uint32 = 0;
const descriptor: uint32 = 1;
const header: uint32 = 2;
const blockHeader: uint32 = 3;
const blockBody: uint32 = 4;
const trailer: uint32 = 5;
const skipSize: uint32 = 6;
const skipBody: uint32 = 7;

function dictionaryWidth(flags: uint32): uint32 {
    const tag = flags & 3;
    return tag === 3 ? 4 : tag;
}

function contentWidth(flags: uint32): uint32 {
    const tag = flags >> 6;
    if (tag === 0 && (flags & 32) === 0) {
        return 0;
    }
    return power(tag);
}

function windowSize(value: uint32): uint64 {
    const base = uint64(1) << (10 + (value >> 3));
    return base + (base >> 3) * uint64(value & 7);
}

export class ZstdReader {
    private phase: uint32;
    private need: uint32;
    private field: uint8[];
    private complete: boolean;
    private flags: uint32;
    private expected: uint64 | null;
    private size: uint64;
    private blocks: Blocks;
    private checksum: Checksum;
    private tag: uint32;
    private output: uint8[];
    private cursor: uint32;

    constructor() {
        this.phase = magic;
        this.need = 4;
        this.field = [];
        this.complete = false;
        this.flags = 0;
        this.expected = null;
        this.size = 0;
        this.blocks = new Blocks(0);
        this.checksum = new Checksum();
        this.tag = 0;
        this.output = [];
        this.cursor = 0;
    }

    private expect(this: mut<ZstdReader>, phase: uint32, count: uint32): void {
        this.phase = phase;
        this.need = count;
        this.field.clear();
    }

    private boundary(this: mut<ZstdReader>): void {
        this.complete = true;
        this.expect(magic, 4);
    }

    private begin(this: mut<ZstdReader>): void {
        const single = (this.flags & 32) !== 0;
        let window: uint64 = 0;
        let at: uint32 = 0;
        if (!single) {
            window = windowSize(uint32(this.field[0]));
            at = 1;
        }
        const dictionary = dictionaryWidth(this.flags);
        if (little(this.field, at, dictionary) !== 0) {
            corrupt("Zstandard dictionary required");
        }
        at += dictionary;
        const length = contentWidth(this.flags);
        this.expected = null;
        if (length !== 0) {
            let total: uint64 = 0;
            for (let i: uint32 = 0; i < length; i += 1) {
                total |= uint64(this.field[at + i]) << (8 * i);
            }
            if (length === 2) {
                total += 256;
            }
            this.expected = total;
            if (single) {
                window = total;
            }
        }
        this.size = 0;
        this.checksum = new Checksum();
        this.blocks = new Blocks(window > 4294967295 ? 4294967295 : uint32(window));
        this.expect(blockHeader, 3);
    }

    private decode(this: mut<ZstdReader>): void {
        const kind = (this.tag >> 1) & 3;
        if (kind === 2) {
            this.output = this.blocks.decode(this.field);
        } else {
            if (kind === 0) {
                this.output = replace(this.field, []);
            } else {
                this.output.resize(this.tag >> 3, this.field[0]);
            }
            this.blocks.plain(this.output);
        }
        const size = this.size + uint64(this.output.len());
        const expected = this.expected;
        if (size < this.size || (expected !== null && size > expected)) {
            corrupt("Zstandard content size exceeded");
        }
        this.size = size;
        const checked = (this.flags & 4) !== 0;
        if (checked) {
            this.checksum.update(this.output);
        }
        if ((this.tag & 1) === 0) {
            this.expect(blockHeader, 3);
        } else {
            if (expected !== null && size !== expected) {
                corrupt("Wrong Zstandard content size");
            }
            if (checked) {
                this.expect(trailer, 4);
            } else {
                this.boundary();
            }
        }
    }

    private step(this: mut<ZstdReader>): void {
        if (this.phase === magic) {
            const value = little(this.field, 0, 4);
            if (value === 0xfd2fb528) {
                this.expect(descriptor, 1);
            } else if (value >> 4 === 0x184d2a5) {
                this.expect(skipSize, 4);
            } else {
                corrupt("Invalid Zstandard magic");
            }
        } else if (this.phase === skipSize) {
            const length = little(this.field, 0, 4);
            this.expect(skipBody, length);
        } else if (this.phase === skipBody) {
            this.boundary();
        } else if (this.phase === descriptor) {
            const flags = uint32(this.field[0]);
            if ((flags & 8) !== 0) {
                corrupt("Reserved Zstandard frame bit");
            }
            this.flags = flags;
            const window: uint32 = (flags & 32) === 0 ? 1 : 0;
            this.expect(header, window + dictionaryWidth(flags) + contentWidth(flags));
        } else if (this.phase === header) {
            this.begin();
        } else if (this.phase === blockHeader) {
            const tag = little(this.field, 0, 3);
            const kind = (tag >> 1) & 3;
            const length = tag >> 3;
            if (kind === 3 || length > this.blocks.maximum) {
                corrupt("Invalid Zstandard block");
            }
            this.tag = tag;
            this.expect(blockBody, kind === 1 ? 1 : length);
        } else if (this.phase === blockBody) {
            this.decode();
        } else {
            if (little(this.field, 0, 4) !== this.checksum.finish(this.size)) {
                corrupt("Zstandard checksum mismatch");
            }
            this.boundary();
        }
    }

    pull(this: mut<ZstdReader>, input: mut<Input>, limit: uint32, flush: int32): uint8[] {
        let result: uint8[] = [];
        while (result.len() < limit) {
            while (this.cursor < this.output.len() && result.len() < limit) {
                result.push(this.output[this.cursor]);
                this.cursor += 1;
            }
            if (this.cursor < this.output.len()) {
                break;
            }
            this.output.clear();
            this.cursor = 0;
            if (result.len() === limit) {
                break;
            }
            while (this.need !== 0 && input.left() !== 0) {
                const value = input.byte();
                if (this.phase !== skipBody) {
                    this.field.push(value);
                }
                this.need -= 1;
            }
            if (this.need !== 0) {
                const final = input.final();
                if (final && (!this.complete || this.phase !== magic || this.need !== 4)) {
                    corrupt("Incomplete Zstandard frame");
                }
                input.drain(final);
                break;
            }
            this.step();
        }
        return move(result);
    }
}
