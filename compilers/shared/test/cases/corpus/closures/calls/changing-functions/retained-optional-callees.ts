function choose(g: (() => int32) | null, h: (() => int32) | null): int32 {
    let n = 1;
    const result = ((g ?? h) ?? ((): int32 => { n += 1; return 3; }))();
    return n * 10 + result;
}
function one(): int32 { return 1; }
function two(): int32 { return 2; }
export function run(): int32[] { return [choose(one, two), choose(null, two), choose(null, null)]; }