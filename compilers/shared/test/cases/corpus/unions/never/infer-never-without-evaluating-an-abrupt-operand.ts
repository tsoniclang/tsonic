class Box<T> { n: int32; constructor(n: int32) { this.n = n; } }
function fail(): never { throw new Error("called"); }
function accept<T>(item: Box<T>): int32 { return item.n; }
function receive<T>(item: () => T): int32 { return 1; }
export function run(): int32 {
    const item = new Box<never>(3);
    return accept(item) + accept<never>(item) + receive(fail);
}