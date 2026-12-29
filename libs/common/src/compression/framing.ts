import { replace } from "../ownership";
import { Input, corrupt } from "./input";
import { Blocks } from "./inflate";
import { crcByte, adler32 } from "./checksum";
import type { Coding } from "./options";

class GzipHeader {
    private index: uint32;
    private checksum: uint32;
    private flags: uint8;
    private extra: uint32 | null;

    constructor() {
        this.index = 0;
        this.checksum = 0;
        this.flags = 0;
        this.extra = null;
    }

    private byte(this: mut<GzipHeader>, input: mut<Input>): uint8 {
        const byte = input.byte();
        this.checksum = crcByte(this.checksum, byte);
        return byte;
    }

    private fixed(this: mut<GzipHeader>, input: mut<Input>): boolean {
        while (this.index < 10) {
            if (input.left() === 0) {
                return false;
            }
            const byte = this.byte(input);
            if ((this.index === 0 && byte !== 31) || (this.index === 1 && byte !== 139)) {
                corrupt("incorrect header check");
            }
            if (this.index === 2 && byte !== 8) {
                corrupt("unknown compression method");
            }
            if (this.index === 3) {
                if ((byte & 224) !== 0) {
                    corrupt("unknown header flags set");
                }
                this.flags = byte;
            }
            this.index += 1;
        }
        return true;
    }

    private field(this: mut<GzipHeader>, input: mut<Input>, flag: uint8): boolean {
        if ((this.flags & flag) === 0) {
            return true;
        }
        while (input.left() !== 0) {
            if (this.byte(input) === 0) {
                this.flags ^= flag;
                return true;
            }
        }
        return false;
    }

    read(this: mut<GzipHeader>, input: mut<Input>): boolean {
        if (!this.fixed(input)) {
            return false;
        }
        if ((this.flags & 4) !== 0) {
            if (this.extra === null) {
                const length = input.read(16);
                if (length === null) {
                    return false;
                }
                this.checksum = crcByte(crcByte(this.checksum, uint8(length & 255)), uint8(length >> 8));
                this.extra = length;
            }
            let remaining = this.extra ?? 0;
            while (remaining !== 0 && input.left() !== 0) {
                this.byte(input);
                remaining -= 1;
            }
            this.extra = remaining;
            if (remaining !== 0) {
                return false;
            }
            this.flags ^= 4;
        }
        if (!this.field(input, 8) || !this.field(input, 16)) {
            return false;
        }
        if ((this.flags & 2) !== 0) {
            const check = input.read(16);
            if (check === null) {
                return false;
            }
            if (check !== (this.checksum & 65535)) {
                corrupt("header crc mismatch");
            }
        }
        return true;
    }
}

class Word {
    private value: uint32;
    private count: uint32;

    constructor() {
        this.value = 0;
        this.count = 0;
    }

    read(this: mut<Word>, input: mut<Input>, little: boolean): uint32 | null {
        while (this.count < 4) {
            if (input.left() === 0) {
                return null;
            }
            const byte = uint32(input.byte());
            if (little) {
                this.value |= byte << (8 * this.count);
            } else {
                this.value = (this.value << 8) | byte;
            }
            this.count += 1;
        }
        this.count = 0;
        return replace(this.value, 0);
    }
}

export class Inflate {
    private readonly raw: boolean;
    private readonly bits: uint32;
    private readonly members: boolean;
    private readonly strict: boolean;
    private readonly dictionary: uint8[] | null;
    private state: string;
    private gzip: boolean;
    private header: GzipHeader;
    private word: Word;
    private blocks: Blocks;

    constructor(settings: Coding, dictionary: owned<uint8[] | null>, members: boolean, strict: boolean) {
        const bits = settings.windowBits === 0 ? uint32(15) : uint32(settings.windowBits);
        const raw = settings.method === "inflateRaw";
        const gzip = settings.method === "gunzip";
        let blocks = new Blocks(bits, gzip);
        if (raw && dictionary !== null) {
            blocks.seed(dictionary);
        }
        this.raw = raw;
        this.bits = bits;
        this.members = members;
        this.strict = strict;
        this.gzip = gzip;
        this.dictionary = move(dictionary);
        this.state = raw ? "blocks" : gzip ? "gzip" : settings.method === "unzip" ? "detect" : "zlib";
        this.header = new GzipHeader();
        this.word = new Word();
        this.blocks = move(blocks);
    }

    private zlib(this: mut<Inflate>, input: mut<Input>): boolean {
        const header = input.read(16);
        if (header === null) {
            return false;
        }
        const method = header & 255;
        const flags = header >> 8;
        if (((method << 8) | flags) % 31 !== 0) {
            corrupt("incorrect header check");
        }
        if ((method & 15) !== 8) {
            corrupt("unknown compression method");
        }
        const bits = 8 + (method >> 4);
        if (bits > this.bits) {
            corrupt("invalid window size");
        }
        this.blocks = new Blocks(bits, false);
        this.state = (flags & 32) === 0 ? "blocks" : "dictionary";
        return true;
    }

    private start(this: mut<Inflate>, input: mut<Input>): boolean {
        if (this.state === "detect") {
            if (input.left() === 0) {
                return false;
            }
            this.gzip = input.peek() === 31;
            this.state = this.gzip ? "gzip" : "zlib";
        }
        if (this.state === "zlib") {
            return this.zlib(input);
        }
        if (this.state === "dictionary") {
            const check = this.word.read(input, false);
            if (check === null) {
                return false;
            }
            if (this.dictionary === null) {
                throw new Error("Z_NEED_DICT: Missing dictionary");
            }
            if (adler32(this.dictionary) !== check) {
                throw new Error("Z_NEED_DICT: Bad dictionary");
            }
            this.blocks.seed(this.dictionary);
        } else {
            if (!this.header.read(input)) {
                return false;
            }
            this.blocks = new Blocks(this.bits, true);
        }
        this.state = "blocks";
        return true;
    }

    private trailer(this: mut<Inflate>, input: mut<Input>): boolean {
        const value = this.word.read(input, this.gzip);
        if (value === null) {
            return false;
        }
        if (this.state === "checksum") {
            if (value !== this.blocks.digest.sum) {
                corrupt("incorrect data check");
            }
            this.state = this.gzip ? "size" : "end";
        } else {
            if (value !== this.blocks.digest.size) {
                corrupt("incorrect length check");
            }
            this.state = this.members ? "member" : "end";
        }
        return true;
    }

    private after(this: mut<Inflate>, input: mut<Input>): boolean {
        if (this.state === "member" && input.left() !== 0 && input.peek() !== 0) {
            this.header = new GzipHeader();
            this.state = "gzip";
            return true;
        }
        if (input.left() !== 0) {
            if (this.strict) {
                corrupt("unexpected bytes after compressed data");
            }
            this.state = "end";
        }
        input.drain(input.final());
        return false;
    }

    pull(this: mut<Inflate>, input: mut<Input>, limit: uint32, flush: int32): uint8[] {
        let output: uint8[] = [];
        while (output.len() < limit) {
            if (this.state === "blocks") {
                this.blocks.pull(input, output, limit);
                if (!this.blocks.ended()) {
                    break;
                }
                this.state = this.raw ? "end" : "checksum";
            } else if (this.state === "checksum" || this.state === "size") {
                if (!this.trailer(input)) {
                    break;
                }
            } else if (this.state === "member" || this.state === "end") {
                if (!this.after(input)) {
                    return move(output);
                }
            } else if (!this.start(input)) {
                break;
            }
        }
        if (output.len() < limit) {
            if (input.final() && flush === 4) {
                throw new Error("Z_BUF_ERROR: unexpected end of file");
            }
            input.drain(input.final());
        }
        return move(output);
    }
}
