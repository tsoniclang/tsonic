type Rate = { value: uint8 };
export function run(which: boolean): uint8 {
    const x: Rate | null = which ? { value: 7 } : null;
    const n = x === null ? (250 + 10) : x.value;
    return n;
}