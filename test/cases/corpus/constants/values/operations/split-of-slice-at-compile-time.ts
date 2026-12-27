function work(): int32 {
    let row: int32[] = [1, 2, 3, 4];
    {
        let [a, b]: mut<Slice<int32>> = row.slice(1).split(2);
        if (a.count !== 2 || b.count !== 1) return 0;
        a[0] = 7;
        b[0] = 9;
    }
    return row[0] * 1000 + row[1] * 100 + row[2] * 10 + row[3];
}
const answer: int32 = work();
export function run(): int32 { return answer; }
export function direct(): int32 { return work(); }