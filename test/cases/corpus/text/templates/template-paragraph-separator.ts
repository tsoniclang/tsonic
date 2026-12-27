const n: int32 = ` ` === "\n" ? 1 : 0;
const v: int32 = 1 / n;
export function run(): string { return `x ${v} \u2029`; }