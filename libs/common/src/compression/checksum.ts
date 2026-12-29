export function crcByte(seed: uint32, byte: uint8): uint32 {
    let value = seed ^ uint32(byte) ^ 0xffffffff;
    for (let bit: uint32 = 0; bit < 8; bit += 1) {
        if ((value & 1) === 0) {
            value = value >> 1;
        } else {
            value = (value >> 1) ^ 0xedb88320;
        }
    }
    return value ^ 0xffffffff;
}

export function crc32(data: Slice<uint8>, seed: uint32): uint32 {
    let value = seed;
    for (const byte of data) {
        value = crcByte(value, byte);
    }
    return value;
}

export function adlerByte(seed: uint32, byte: uint8): uint32 {
    const low = ((seed & 65535) + uint32(byte)) % 65521;
    return low | ((((seed >> 16) + low) % 65521) << 16);
}

export function adler32(data: Slice<uint8>): uint32 {
    let value: uint32 = 1;
    for (const byte of data) {
        value = adlerByte(value, byte);
    }
    return value;
}

export class Digest {
    readonly gzip: boolean;
    sum: uint32;
    size: uint32;

    constructor(gzip: boolean) {
        this.gzip = gzip;
        this.sum = gzip ? 0 : 1;
        this.size = 0;
    }

    update(this: mut<Digest>, byte: uint8): void {
        this.sum = this.gzip ? crcByte(this.sum, byte) : adlerByte(this.sum, byte);
        this.size = this.size === 0xffffffff ? 0 : this.size + 1;
    }
}
