function f(k: owned<() => int32>): () => int32 { return move(k); }
export function main(): void {}