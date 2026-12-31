// Generated body 825
class K { n: int32; constructor(n: int32) { this.n = n; } }
class P { n: int32; constructor(n: int32) { this.n = n; } }

function choose<T>(value: mut<T | K | P | null>): int32 {
    switch (value) {
        case is<K>: return 4;
        case null: case is<P>: return 5;
        default: return 8;
    }
}
export function run(): int32 {
    let value: int32 | K | P | null = 7;
    return choose<int32>(value);
}
