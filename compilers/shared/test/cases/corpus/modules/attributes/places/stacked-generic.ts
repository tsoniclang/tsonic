const old: string = "Try double";
attr(inline);
// Both requests belong to twice.
attr(deprecated(old), { value: deprecated("old input") });
function twice<T extends int32 | uint32>(value: T): T { return value + value; }
export function run(): int32 { return twice<int32>(8); }