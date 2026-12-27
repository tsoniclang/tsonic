function use(input: uint64): boolean { return input === 9007199254740993; }
function use(input: int8): boolean { return false; }
export function run(): boolean { return use(9_007_199_254_740_993); }