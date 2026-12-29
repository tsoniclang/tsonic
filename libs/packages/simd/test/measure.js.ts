import { products as measureProducts, integers as measureIntegers } from "./bench.js";

export { now, report } from "./bench.js";

function numbers<T extends float32 | int16>(values: Slice<T>): float64[] {
    let result: float64[] = [];
    result.reserve(values.len());
    for (const value of values) {
        result.push(float64(value));
    }
    return result;
}

export function products(a: Slice<float32>, b: Slice<float32>, checked: boolean): float32[] {
    const values = measureProducts(numbers(a), numbers(b), checked);
    let output: float32[] = [];
    output.reserve(values.len());
    for (const value of values) {
        output.push(float32(value));
    }
    return output;
}

export function integers(a: Slice<int16>, operation: uint32, name: string): int16[] {
    const values = measureIntegers(numbers(a), float64(operation), name);
    let output: int16[] = [];
    output.reserve(values.len());
    for (const value of values) {
        output.push(int16(value));
    }
    return output;
}
