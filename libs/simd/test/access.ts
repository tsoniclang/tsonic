import { Vector, Mask } from "@tsonic/simd";

export function main(): void {
    let items: int32[2] = [1, 2];
    const value = new Vector<int32, 2>(1);
    Vector.loadAt<int32, 2>(items, 0);
    value.storeAt(items, 0);
    const positions = new Vector<uint32, 2>([1, 0]);
    const mask = new Mask<2>([1, 0]);
    Vector.gatherAt<int32, 2>(items, positions);
    value.scatterAt(items, positions);
    Vector.maskedLoadAt<int32, 2>(items, 0, mask, value);
    value.maskedStoreAt(items, 0, mask);
}
