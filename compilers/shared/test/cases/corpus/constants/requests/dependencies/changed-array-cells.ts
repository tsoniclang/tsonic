const values: int32[4] = [3, 0, 8, 0];
const answer: int32 = values[0] * 100 + values[1] * 10 + values[2] + values[3];
export function run(): int32 { return answer; }