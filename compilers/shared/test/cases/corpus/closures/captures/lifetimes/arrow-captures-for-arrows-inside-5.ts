function f(k: () => int32): () => int32 { return (): int32 => k(); }
export function main(): void {}