class Inner { readonly size: int32; constructor() { this.size = 1; } }
class Outer { readonly inner: Inner; readonly work: Task<void>; constructor(work: owned<Task<void>>) { this.inner = new Inner(); this.work = move(work); } }
export function quiet(items: mut<Inner[]>): int32 { try { items.clear(); return 1; } catch (e) {} }
export function fails(items: mut<Outer[]>): int32 { try { items.clear(); return 1; } catch (e) {} }