function last<T extends Clone>(all: mut<T[]>): void { ((all).pop)(); }
export function run(all: mut<(int32 | null)[]>): void { last<int32 | null>(all); }