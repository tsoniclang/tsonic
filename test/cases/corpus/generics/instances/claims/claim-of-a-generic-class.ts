interface Source<T> { next(): T; }
class Box<T> implements Source<T[]> { items: T[]; constructor(items: owned<T[]>) { this.items = move(items); } next(): T[] { return []; } }
function one<T>(source: Source<T[]>, other: T): int32 { return 3; }
function kind<T>(source: Source<T>): int32 { return 7; }
export function run(): int32 { return kind(new Box<string>(["a"])) * 10 + one(new Box<int32>([1]), 3); }