import { Vector, bitNot } from "@tsonic/simd";

export function main(): void {
    bitNot<float32, 4>(new Vector<float32, 4>(1));
}
