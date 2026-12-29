class H<F = () => int32> { f: F; constructor(f: owned<F>) { this.f = move(f); } }
class G<T = G<() => int32>> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
export function run(): int32 { const h = new H(() => 5); const g = new G(new G<() => int32>(() => 6)); return h.f() * 10 + g.item.item(); }