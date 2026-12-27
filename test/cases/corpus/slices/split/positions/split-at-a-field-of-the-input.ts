class Cut { at: uint32; constructor(at: uint32) { this.at = at; } }
function sum(xs: Slice<int32>, cut: Cut): int32 {
    const [a, b] = xs.slice(0).split(cut.at);
    return a[0] * 10 + b[0];
}
export function run(): int32 { const xs: int32[] = [4, 5, 6]; return sum(xs.slice(0, 3), new Cut(2)); }