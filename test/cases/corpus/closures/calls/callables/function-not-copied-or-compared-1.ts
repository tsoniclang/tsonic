function f(k: owned<() => int32>): () => int32 { return k; }
export function main(): void {}