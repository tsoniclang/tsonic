function last<T extends Clone>(all: mut<T[]>): boolean { return all.pop() === null; }
function made(): boolean { let all: (int32 | null)[] = [null]; return last<int32 | null>(all); }
export function run(): boolean { return comptime(made()); }