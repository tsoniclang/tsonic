class P { x: int32; constructor() { this.x = 0; } }
export function run(): void { let p = new P(); [p.x, p.x] = [2, 3]; }