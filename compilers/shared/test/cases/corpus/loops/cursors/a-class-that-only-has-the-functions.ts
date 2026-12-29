class Bag { iterate(): uint32 { return 0; } next(): int32 | null { return null; } }
export function run(bag: Bag): void { for (const item of bag) {} }
