interface Shape { area(this: this): int32; }
class Square implements Shape { constructor() { } area(this: this): int32 { return 4; } }
class Dot implements Shape { constructor() { } area(this: this): int32 { return 1; } }
function show(xs: Shape[]): int32 { let sum: int32 = 0; for (const x of xs) sum += x.area(); return sum; }
function show(x: string): int32 { return 0; }
export function run(): int32 { return show([new Square(), new Dot()]); }