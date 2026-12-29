
export function run(): int32 {
    const original: int32[2] = [7, 8];
    const second = original.clone();
    return original[1];
}