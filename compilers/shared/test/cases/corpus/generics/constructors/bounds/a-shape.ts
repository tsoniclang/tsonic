class P { x: int32; y: int32; constructor() { this.x = 2; this.y = 3; } }
class H<T extends { x: int32 }> { item: T; constructor(item: owned<T>) { this.item = move(item); } x(): int32 { return this.item.x; } }
type With<F extends typefn<[{ x: int32, y: int32 }]>> = F<P>;
export function run(): int32 { const h: With<H> = new H<P>(new P()); return h.x(); }