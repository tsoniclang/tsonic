function use<T>(row: owned<T | null>, then: (value: owned<T>) => void): void { if (row === null) return; then(move(row)); }
export function run(): void { use<int32>(3, value => {}); }