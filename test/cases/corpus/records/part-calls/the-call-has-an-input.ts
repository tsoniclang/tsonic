function hold(f: owned<() => int32>): () => int32 { return move(f); }
export function run(o: mut<() => int32>): void { const n = new Shared<int32>(1); [o] = [hold(() => n.value)]; }