function set<T extends ImplicitlyCopyable>(x: mut<T>, t: T): void { x = t; }
export function run(): int32 {
let v: int32 | null = 3;
if (v === null) return 0;
set(v, 4);
return v;
}