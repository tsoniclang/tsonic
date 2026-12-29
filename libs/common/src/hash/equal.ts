import { keep } from "platform:hash";

// The public entry checked both lengths. Inspect optimized output as well.
export function equal(a: Slice<uint8>, b: Slice<uint8>): boolean {
    let difference: uint32 = 0;
    for (let i: uint32 = 0; i < a.len(); i += 1) {
        difference |= uint32(a[i] ^ b[i]);
    }
    return keep(difference) === 0;
}
