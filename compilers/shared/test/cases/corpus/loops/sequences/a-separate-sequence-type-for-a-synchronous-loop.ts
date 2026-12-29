class Score { value: int32; constructor(value: int32) { this.value = value; } }
function* scores(): Sequence<Score> { yield new Score(2); yield new Score(6); }
export function run(stop: boolean): int32 {
    let n: int32 = 0;
    for (const score of scores()) { n = n * 10 + score.value; if (stop) break; }
    return n;
}