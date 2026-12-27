function both<T extends Copyable>(all: mut<T[]>): void { all.pop(); all.pop(); }
export function run(all: mut<(int32 | null)[]>): void { both<int32 | null>(all); }