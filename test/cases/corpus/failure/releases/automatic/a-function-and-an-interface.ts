interface Shape { area(): int32; }
export function first(items: mut<(() => int32)[]>): int32 { try { items.clear(); return 1; } catch (e) {} }
export function second(items: mut<Shape[]>): int32 { try { items.clear(); return 1; } catch (e) {} }