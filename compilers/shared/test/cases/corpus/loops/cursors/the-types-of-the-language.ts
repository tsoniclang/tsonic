function general(items: Slice<int32>): int32 { let all: int32 = 0; for (const item of items) all = all * 10 + item; return all; }
function value(items: Slice<int32>): int32 { let all: int32 = 0; for (const item of items) all = all * 10 + item; return all; }
export function list(): int32 { const items: int32[] = [1, 2, 3]; return general(items); }
export function array(): int32 { const items: int32[3] = [1, 2, 3]; return general(items) * 1000 + value(items); }
export function none(): int32 { const items: int32[0] = []; const more: int32[] = []; return general(items) + value(items) + value(more) + 7; }
export function lent(): int32 { const items: int32[] = [1, 2, 3]; return value(items) * 100 + value(items.slice(1)); }
