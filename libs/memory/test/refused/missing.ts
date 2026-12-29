import { unfilled, unfilledArray } from "@tsonic/memory";

export function main(): void {
    const list = unfilled<uint8>(2);
    const array = unfilledArray<uint32, 1>();
}
