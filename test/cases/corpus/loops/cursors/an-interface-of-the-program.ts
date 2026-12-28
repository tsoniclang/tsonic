interface Row<T> { iterate(): uint32; next(): T | null; }
export function run(items: Row<int32>): void { for (const item of items) {} }
