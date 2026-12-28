import { randomBytes } from "crypto";
export { randomUUID as uuidText } from "crypto";

function draw(count: uint32): uint8[] {
    const bytes = randomBytes(float64(count));
    if (bytes.count !== count) throw new Error("Incomplete random draw");
    return move(bytes);
}

export function fillRandom(bytes: mut<Slice<uint8>>): void {
    const result = draw(bytes.count);
    for (let i: uint32 = 0; i < bytes.count; i += 1) bytes[i] = result[i];
}
