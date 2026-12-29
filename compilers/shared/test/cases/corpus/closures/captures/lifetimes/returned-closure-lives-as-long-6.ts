function f(k: owned<() => int32>): () => int32 { return move((): int32 => k()); }
export function main(): void {}