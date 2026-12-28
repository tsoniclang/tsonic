import { ImplicitlyCopyable } from "lang:capabilities";
function accept<T extends ImplicitlyCopyable>(fn: ((x: T) => T) | null, value: T): origins<T, fn | value> {
    if (fn === null) return value;
    return fn(value);
}
export function run(): int32 {
    const a = accept((x: int32) => x + 1, 3);
    const b = accept((x: int32): int32 => x * 2, a);
    return accept<int32>(x => x + 1, b);
}