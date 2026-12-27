class P { static readonly most: int32 | null = 4; }
export function run(): int32 { return P.most ?? 1; }