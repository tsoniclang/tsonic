function mutate(x: mut<int32>): void { x += 1; }
function identity<T extends ImplicitlyCopyable>(x: T): T { return x; }
function work(input: mut<int32 | null>): int32 {
    if (input === null) return 0;
    let result: int32 = 0;
    for (let i: int32 = 0; i < 2; i += 1) {
        let y = input;
        const before = identity(y);
        if (y !== null) {
            mutate(y);
            result = y;
        }
        if (before === null) result *= 10;
        input = null;
    }
    return result;
}
export function run(n: int32): int32 { let x: int32 | null = n; return work(x); }