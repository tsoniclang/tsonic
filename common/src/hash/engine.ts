import { keep } from "platform:hash";
// LLD-crypto §2. Only the last incomplete block survives an update.
import { md5 } from "./md5";
import { sha1 } from "./sha1";
import { initial, shaSmall, shaLarge } from "./sha2";
import { blockSize, size } from "./names";
import { append } from "./words";

function first(name: string): uint32[8] {
    if (name === "sha224") return [
        0xc1059ed8, 0x367cd507, 0x3070dd17, 0xf70e5939,
        0xffc00b31, 0x68581511, 0x64f98fa7, 0xbefa4fa4
    ];
    if (name === "sha256") return [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
        0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ];
    return [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0, 0, 0, 0];
}

function processBlock(name: string, small: mut<uint32[8]>, large: mut<uint64[8]>, data: Slice<uint8>): void {
    if (name === "md5") md5(small, data);
    else if (name === "sha1") sha1(small, data);
    else if (data.count === 64) shaSmall(small, data);
    else shaLarge(large, data);
}

export class Engine {
    private readonly algorithm: string;
    private readonly block: uint32;
    private small: uint32[8];
    private large: uint64[8];
    private tail: uint8[];
    private length: uint64;

    constructor(algorithm: string) {
        this.algorithm = algorithm;
        this.block = blockSize(algorithm);
        this.small = first(algorithm);
        this.large = initial(algorithm === "sha384");
        this.tail = [];
        this.length = 0;
    }

    copy(): Engine {
        let result = new Engine(this.algorithm);
        result.length = this.length;
        for (let i: uint32 = 0; i < 8; i += 1) {
            result.small[i] = this.small[i];
            result.large[i] = this.large[i];
        }
        result.tail.reserve(this.block);
        for (const byte of this.tail) result.tail.add(byte);
        return move(result);
    }

    private drain(this: mut<Engine>): void {
        processBlock(this.algorithm, this.small, this.large, this.tail);
        this.tail.clear();
    }

    update(this: mut<Engine>, data: Slice<uint8>): void {
        const limit: uint64 = this.block === 64 ? 0x1fff_ffff_ffff_ffff : 0xffff_ffff_ffff_ffff;
        if (uint64(data.count) > limit - this.length) throw new Error("Hash input is too long");
        this.length += uint64(data.count);
        let at: uint32 = 0;
        if (this.tail.count !== 0) {
            while (at < data.count && this.tail.count < this.block) {
                this.tail.add(data[at]);
                at += 1;
            }
            if (this.tail.count === this.block) this.drain();
        }
        while (data.count - at >= this.block) {
            processBlock(this.algorithm, this.small, this.large, data.slice(at, at + this.block));
            at += this.block;
        }
        while (at < data.count) {
            this.tail.add(data[at]);
            at += 1;
        }
    }

    private finish(this: mut<Engine>): uint8[] {
        const little = this.algorithm === "md5";
        const wide = this.block === 128;
        const suffix: uint32 = wide ? 112 : 56;
        this.tail.add(128);
        if (this.tail.count > suffix) {
            while (this.tail.count < this.block) this.tail.add(0);
            this.drain();
        }
        while (this.tail.count < suffix) this.tail.add(0);
        if (wide) append(this.tail, this.length >> 61, 8, false);
        append(this.tail, this.length << 3, 8, little);
        this.drain();
        let result: uint8[] = [];
        const bytes = size(this.algorithm);
        result.reserve(bytes);
        const width: uint32 = wide ? 8 : 4;
        for (let i: uint32 = 0; i < bytes / width; i += 1) {
            const word = wide ? this.large[i] : uint64(this.small[i]);
            append(result, word, width, little);
        }
        return move(result);
    }

    digest(): uint8[] {
        let snapshot = this.copy();
        return snapshot.finish();
    }
}

// The public entry checked both lengths. Inspect optimized output as well.
export function equal(a: Slice<uint8>, b: Slice<uint8>): boolean {
    let difference: uint32 = 0;
    for (let i: uint32 = 0; i < a.count; i += 1) difference |= uint32(a[i] ^ b[i]);
    return keep(difference) === 0;
}
