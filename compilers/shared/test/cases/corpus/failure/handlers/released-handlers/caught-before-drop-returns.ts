class Box { @drop end(this: mut<Box>): void { try { throw new Error("caught"); } catch {} } }
export function run(): int32 { const box = new Box(); return 1; }