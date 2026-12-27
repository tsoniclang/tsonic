function grow<T>(value: owned<T>): void { let items: T[] = []; items.add(move(value)); grow(move(items)); }
export function main(): void { grow(1); }