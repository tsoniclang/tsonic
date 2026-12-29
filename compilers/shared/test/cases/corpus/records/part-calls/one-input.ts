function hold(f: owned<() => int32>): () => int32 { return move(f); }
export function run(): int32 { const [a, b] = [hold(() => 2), hold(() => 3)]; return a() + b(); }