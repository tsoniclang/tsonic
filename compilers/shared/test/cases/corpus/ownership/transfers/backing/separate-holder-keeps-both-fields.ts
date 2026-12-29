class Holder { n: int32; f: () => int32; constructor() { this.n = 1; this.f = (): int32 => 0; } }
export function run(): int32 {
    let source = new Holder();
    let o = new Holder();
    o.f = (): int32 => source.n + source.f();
    return o.f();
}