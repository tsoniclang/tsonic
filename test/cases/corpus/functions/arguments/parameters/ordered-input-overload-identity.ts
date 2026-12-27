function select(x: string, y: boolean): int32 { if (y) { return 1; } return 2; }
function select(y: boolean, x: string): int32 { if (y) { return 3; } return 4; }
function grouped(first: string, last: (boolean)): int32 { if (last) { return 5; } return 6; }
export function run(): int32 { return select("a", true) + select(true, "a") + grouped("b", true); }