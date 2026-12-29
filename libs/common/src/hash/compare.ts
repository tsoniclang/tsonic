import { equal } from "./equal";

export function timingSafeEqual(a: Slice<uint8>, b: Slice<uint8>): boolean {
    if (a.len() !== b.len()) {
        throw new Error("ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH: byte lengths differ");
    }
    return equal(a, b);
}
