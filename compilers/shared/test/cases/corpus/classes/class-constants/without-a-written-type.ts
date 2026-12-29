class M { static readonly size = 3; static readonly twice = M.size * 2; }
export function run(): int32 { return M.twice; }