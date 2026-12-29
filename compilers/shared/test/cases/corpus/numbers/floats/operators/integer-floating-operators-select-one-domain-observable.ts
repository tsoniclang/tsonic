function pair(value: float32): float32 { return 2 + value; }
function diff(value: float32): float32 { return 2 - value; }
export function run(flag: boolean): int32 {
    let v: float32 = float32(5) / float32(2);
    if (flag) {
        let s: float32 = pair(v);
        if (s > float32(4) && s < float32(5)) return 7;
        return 0;
    }
    let d: float32 = diff(v);
    if (d < float32(0) && d > float32(0) - float32(1)) return 9;
    return 0;
}