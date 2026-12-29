import { adler32, Digest } from "./checksum";
import { Input } from "./input";
import { Matcher } from "./matcher";
import { Writer } from "./writer";
import type { Coding } from "./options";

function header(writer: mut<Writer>, settings: Coding, dictionary: uint8[] | null): void {
    if (settings.method === "deflateRaw") {
        return;
    }
    if (settings.method === "gzip") {
        writer.put(0x8b1f, 16);
        writer.put(8, 16);
        writer.word(0, true);
        writer.put(0xff00, 16);
        return;
    }
    const method = (uint32(settings.windowBits - 8) << 4) | 8;
    const preset = dictionary !== null && dictionary.len() > 0;
    const level = settings.level === -1 ? 6 : settings.level;
    const hint: uint32 = level <= 1 ? 0 : level <= 5 ? 1 : level === 6 ? 2 : 3;
    const marker: uint32 = preset ? 32 : 0;
    const flags = (hint << 6) | marker;
    writer.put(method, 8);
    writer.put(flags + ((31 - (((method << 8) | flags) % 31)) % 31), 8);
    if (dictionary !== null && dictionary.len() > 0) {
        writer.word(adler32(dictionary), false);
    }
}

export class Deflate {
    private readonly raw: boolean;
    private readonly store: boolean;
    private writer: Writer;
    private matcher: Matcher;
    private digest: Digest;
    private state: string;
    private remaining: uint32;

    constructor(settings: Coding, dictionary: uint8[] | null) {
        const gzip = settings.method === "gzip";
        let writer = new Writer();
        header(writer, settings, dictionary);
        let matcher = new Matcher(settings);
        if (!gzip && dictionary !== null) {
            matcher.seed(dictionary);
        }
        this.writer = move(writer);
        this.matcher = move(matcher);
        this.raw = settings.method === "deflateRaw";
        this.store = settings.level === 0;
        this.digest = new Digest(gzip);
        this.state = "block";
        this.remaining = 0;
    }

    private begin(this: mut<Deflate>, input: Input, finish: boolean): void {
        if (this.store) {
            const size = input.left() > 65535 ? uint32(65535) : input.left();
            this.writer.stored(size, finish && size === input.left());
            this.remaining = size;
        } else {
            this.writer.put(finish ? 3 : 2, 3);
        }
        this.state = "data";
    }

    private encode(this: mut<Deflate>, input: mut<Input>): void {
        if (this.store) {
            if (this.remaining === 0) {
                this.state = input.left() > 0 ? "block" : "flush";
                return;
            }
            const byte = input.byte();
            this.digest.update(byte);
            this.writer.put(uint32(byte), 8);
            this.remaining -= 1;
            return;
        }
        if (input.left() === 0) {
            this.writer.literal(256);
            this.state = "flush";
            return;
        }
        const distance = this.matcher.candidate(input);
        const length = this.matcher.length(input, distance);
        if (length === 0) {
            this.writer.literal(uint32(input.peek()));
        } else {
            this.writer.match(length, distance);
        }
        const used = length === 0 ? uint32(1) : length;
        for (let i: uint32 = 0; i < used; i += 1) {
            const byte = this.matcher.advance(input);
            this.digest.update(byte);
        }
    }

    private flush(this: mut<Deflate>, mode: int32): void {
        if (mode === 4) {
            this.writer.align();
            if (!this.raw) {
                this.writer.word(this.digest.sum, this.digest.gzip);
            }
            if (this.digest.gzip) {
                this.writer.word(this.digest.size, true);
            }
        } else if (mode === 2 || mode === 3) {
            this.writer.stored(0, false);
            if (mode === 3) {
                this.matcher.reset();
            }
        } else if (mode === 1) {
            this.writer.put(2, 3);
            this.writer.literal(256);
        }
        this.state = "drain";
    }

    pull(this: mut<Deflate>, input: mut<Input>, limit: uint32, flush: int32): uint8[] {
        let output: uint8[] = [];
        while (this.writer.drain(output, limit) && output.len() < limit) {
            if (this.state === "block") {
                this.begin(input, flush === 4);
            } else if (this.state === "data") {
                this.encode(input);
            } else if (this.state === "flush") {
                this.flush(flush);
            } else {
                this.state = "block";
                input.drain(input.final() || flush === 4);
                break;
            }
        }
        return move(output);
    }
}
