import { fillRandom } from "common:random";
export { fillRandom } from "common:random";
export { randomUUID as uuidText } from "common:hash/random";

export function draw(count: uint32): uint8[] {
    let bytes: uint8[] = [];
    bytes.reserve(count);
    while (bytes.len() < count) {
        bytes.push(0);
    }
    fillRandom(bytes);
    return move(bytes);
}

export function integer(min: uint32, max: uint32): uint32 {
    const width = uint64(max - min);
    const full: uint64 = 4294967296;
    const limit = full - (full % width);
    let bytes: uint8[] = [0, 0, 0, 0];
    while (true) {
        fillRandom(bytes);
        const sample = (uint32(bytes[0]) << 24) | (uint32(bytes[1]) << 16) | (uint32(bytes[2]) << 8) | uint32(bytes[3]);
        if (uint64(sample) < limit) {
            return min + uint32(uint64(sample) % width);
        }
    }
}
