type Two<A, B = float64> = A | B;
type Three<A = int32, B = Two<A>> = B | uint8;
class V<T extends Two<int32>> { x: T; constructor(x: T) { this.x = x; } sum(): T { return this.x + this.x; } }
class W<T extends Three> { x: T; constructor(x: T) { this.x = x; } sum(): T { return this.x + this.x; } }
export function run(): int32 { return new V<int32>(4).sum() + new W<int32>(3).sum(); }