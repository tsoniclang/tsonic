class Unknown { x: int32; constructor() { this.x = 1; } }
export function f(): int32 { return new Unknown().x; }