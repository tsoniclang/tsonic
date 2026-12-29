class A { async
: int32; constructor() { this.async = 3; } }
export function run(): int32 { return new A().async; }