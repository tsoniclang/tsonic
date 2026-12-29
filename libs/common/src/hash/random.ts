import { fillRandom } from "../random";
import { decodeBytes } from "../buffer";

export function randomUUID(): string {
    let bytes: uint8[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    fillRandom(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    return (
        decodeBytes(bytes.slice(0, 4), "hex") +
        "-" +
        decodeBytes(bytes.slice(4, 6), "hex") +
        "-" +
        decodeBytes(bytes.slice(6, 8), "hex") +
        "-" +
        decodeBytes(bytes.slice(8, 10), "hex") +
        "-" +
        decodeBytes(bytes.slice(10), "hex")
    );
}
