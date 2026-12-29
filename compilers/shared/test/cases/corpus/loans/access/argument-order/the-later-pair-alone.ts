function both(a: mut<int32>, b: mut<int32>, c: mut<int32>, d: mut<int32>): void {}
export function run(): void { let x = 1; let y = 2; let z = 3; let w = 4; both(x, z, y, y); }