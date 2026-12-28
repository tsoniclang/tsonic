import { crypto, console } from "js:globals";

function hexDigit(value: uint8): uint8 {
    if (value < 10) return 0x30 + value;
    return 0x61 + (value - 10);
}

function hexadecimal(bytes: Slice<uint8>): string {
    let result: uint8[] = [];
    for (const byte of bytes) {
        result.add(hexDigit(byte >> 4));
        result.add(hexDigit(byte & 0x0F));
    }
    const text = string.fromBytes(result);
    if (text === null) throw new Error("hex conversion failed");
    return text;
}

function isHexDigit(value: uint8): boolean {
    return (value >= 0x30 && value <= 0x39)
        || (value >= 0x41 && value <= 0x46)
        || (value >= 0x61 && value <= 0x66);
}

function checkUuid(text: string): void {
    const bytes = text.toBytes();
    if (bytes.count !== 36) throw new Error("uuid length");
    let i: uint32 = 0;
    while (i < bytes.count) {
        if (i === 8 || i === 13 || i === 18 || i === 23) {
            if (bytes[i] !== 0x2D) throw new Error("uuid hyphen");
        } else if (!isHexDigit(bytes[i])) {
            throw new Error("uuid digit");
        }
        i += 1;
    }
    if (bytes[14] !== 0x34) throw new Error("uuid version");
    const variant = bytes[19];
    if (variant !== 0x38 && variant !== 0x39 && variant !== 0x61 && variant !== 0x62) {
        throw new Error("uuid variant");
    }
}

export async function main(): Task<void> {
    const subtle = crypto.subtle();
    let randomBytes: uint8[] = [];
    for (let i: uint32 = 0; i < 32; i += 1) randomBytes.add(0xA5);
    crypto.getRandomValues(randomBytes);
    if (randomBytes.count !== 32) throw new Error("random count");
    let changed = false;
    for (const byte of randomBytes) {
        if (byte !== 0xA5) changed = true;
    }
    if (!changed) throw new Error("random values unchanged");
    console.log("random values: 32");

    checkUuid(crypto.randomUUID());
    console.log("uuid shape ok");

    let empty: uint8[] = [];
    const digest = await subtle.digest("SHA-256", move(empty));
    console.log("sha256 empty: " + hexadecimal(digest));

    let tooMany: uint8[] = [];
    for (let j: uint32 = 0; j < 65537; j += 1) tooMany.add(0);
    try {
        crypto.getRandomValues(tooMany);
        throw new Error("limit accepted");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) {
            throw new Error("unexpected limit error: " + error.message);
        }
        console.log("random limit rejected");
    }
}
