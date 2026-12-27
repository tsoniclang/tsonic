const w: int64 = 3;
export function run(): uint32 {
    const row = new int32[(w === 0 ? 0 : w)]();
    return row.slice(0).count;
}