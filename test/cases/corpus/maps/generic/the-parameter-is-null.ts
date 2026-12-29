function last<T extends Clone>(all: mut<T[]>): void { all.pop(); }
export function run(all: mut<null[]>): void { last<null>(all); }