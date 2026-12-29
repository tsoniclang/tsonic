import { randomBytes, randomInt } from "crypto";
export { randomUUID as uuidText } from "crypto";

export function draw(count: uint32): uint8[] {
    const bytes = randomBytes(float64(count));
    if (bytes.len() !== count) {
        throw new Error("Incomplete random draw");
    }
    return move(bytes);
}

export function fillRandom(bytes: mut<Slice<uint8>>): void {
    const result = draw(bytes.len());
    for (let i: uint32 = 0; i < bytes.len(); i += 1) {
        bytes[i] = result[i];
    }
}

export function integer(min: uint32, max: uint32): uint32 {
    const value = randomInt(float64(min), float64(max));
    if (!(value >= float64(min) && value < float64(max)) || float64(uint32(value)) !== value) {
        throw new Error("Invalid random integer");
    }
    return uint32(value);
}
