class Error { n: int32; constructor() { this.n = 1; } }
export function run(): int32 { return new Error().n; }