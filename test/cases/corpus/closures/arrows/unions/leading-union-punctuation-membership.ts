import { ImplicitlyCopyable } from "lang:capabilities";
type Single = | int32;
function first(a: Single, b: int32): borrow<int32, | a | b> { return a; }
function same<T extends & ImplicitlyCopyable>(arg: T): T { return arg; }
export function run(a: int32, b: int32): int32 {
    const callback: | ((v: Single) => int32) | null = x => x;
    const copied = same<| int32>(a);
    
    if (callback === null) return 0; return callback(first(copied, b));
}