function last<T extends Copyable>(all: mut<T[]>): void { all.pop(); }
export function run(all: mut<null[]>): void { last<null>(all); }