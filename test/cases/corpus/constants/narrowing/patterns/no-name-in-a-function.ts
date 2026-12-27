function two(): int32[2] { return [1, 2]; }
export function run(): int32 { const [,,] = two(); const [,] = [3]; return 6; }