attr(deprecated("replace"), { total: deprecated("old field") });
type Old = { total: int32 };
type New = { total: int32 };
export function run(): int32 { const item: Old = { total: 9 }; const next: New = item; return next.total; }