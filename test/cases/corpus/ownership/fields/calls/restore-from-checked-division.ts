class Box { value: int32; constructor() { this.value = 1; } }
function keep(n: int32): int32 { return checked(n / 2); }
function restore(n: int32): int32 { let cell = new Box(); const was = move(cell.value); cell.value = keep(n); return was * 10 + cell.value; }
export function run(): int32 { return restore(8); }