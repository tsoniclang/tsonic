import { fillRandom } from "platform:crypto/bytes";
import { hexDigit } from "common:text/hex";

export { nativeSubtle, fillRandom, digestBytes } from "platform:crypto/bytes";

export function randomUUID(): string {
    let data: uint8[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    fillRandom(data);
    data[6] = (data[6] & 15) | 64;
    data[8] = (data[8] & 63) | 128;
    let result: uint8[] = [];
    for (let i: uint32 = 0; i < 16; i += 1) {
        if (i === 4 || i === 6 || i === 8 || i === 10) result.add(45);
        result.add(hexDigit(uint32(data[i] >> 4)));
        result.add(hexDigit(uint32(data[i] & 15)));
    }
    return (string.fromBytes(result) ?? "").lower();
}
