interface Show { show(): void; }
class Quiet implements Show { show(): void { } }
class Loud implements Show { show(): void { throw new Error("x"); } }
class Box<T extends Show> { t: T; constructor(t: owned<T>) { this.t = move(t); } @drop end(this: mut<Box<T>>): void { this.t.show(); } }
export function run(): int32 { const x = new Box<Quiet>(new Quiet()); return 1; }