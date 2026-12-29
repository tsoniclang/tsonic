class K { n: int32; constructor() { this.n = 4; } }
class T2 { n: int32; constructor() { this.n = 7; } }
function f<T>(b: owned<T | K | null>): T | K | null {
    if (b === null) return null;
    return move(b);
}
export function run(): int32 {
    const a = f<K>(new K());
    const b = f<T2>(new T2());
    if (a === null || b === null) return 0;
    return a.n * 10 + b.n;
}