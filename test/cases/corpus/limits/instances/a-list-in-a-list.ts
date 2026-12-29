function grow<T>(value: owned<T>): void { let items: T[] = []; items.push(move(value)); grow(move(items)); }
export function main(): void { grow(1); }