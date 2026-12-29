function pick(n: mut<Slice<int32>>): int32 { return 1; }
function pick<T>(n: Slice<T>): int32 { return 2; }
function read(xs: int32[]): int32 { return pick(xs.slice(0)); }
export function run(): int32 { const xs: int32[] = [1]; return read(xs); }
export function main(): void {}
