function last<T extends Copyable>(all: mut<T[]>): T | null { return all.pop(); }
export function run(all: mut<(int32 | null)[]>): boolean { return last<int32 | null>(all) === null; }