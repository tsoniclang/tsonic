function last<T extends Copyable>(all: mut<T[]>): void { ((all).pop)(); }
export function run(all: mut<(int32 | null)[]>): void { last<int32 | null>(all); }