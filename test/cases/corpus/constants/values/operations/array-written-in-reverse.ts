function fill(): int32[8] {
    let row = new int32[8]();
    row[7] = 6; row[3] = 5; row[1] = 4; row[3] = 8;
    return move(row);
}
const data = fill();
export function run(): int32 { return data[7] * 1000 + data[3] * 100 + data[1] * 10 + data[0]; }