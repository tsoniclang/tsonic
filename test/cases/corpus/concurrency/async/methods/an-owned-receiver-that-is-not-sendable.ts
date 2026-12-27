async function pause(): Task<void> {}
interface Shape { area(): int32; }
class Square implements Shape { area(): int32 { return 1; } }
class A { shape: Shape; constructor(shape: owned<Shape>) { this.shape = move(shape); } async f(this: owned<A>): Task<int32> { await pause(); return this.shape.area(); } }
export function run(): void {}