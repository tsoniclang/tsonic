class Box<T> { readonly item: T; constructor(item: owned<T>) { this.item = move(item); } }
export function part<T extends Copyable>(items: mut<T[]>): int32 { try { items.clear(); return 1; } catch (e) {} }
export function whole<T extends Copyable>(items: mut<Box<T>[]>): int32 { try { items.clear(); return 1; } catch (e) {} }