function fail(): never { throw new Error("no"); }
export function run(): int32 { try { const a: int32[] = [1]; const l: int32[] = [0, ...a, fail(), ...a]; return l[0]; } catch { return 7; } }