import { timingSafeEqual } from "crypto";

export function equal(a: Slice<uint8>, b: Slice<uint8>): boolean {
    return timingSafeEqual(a, b);
}
