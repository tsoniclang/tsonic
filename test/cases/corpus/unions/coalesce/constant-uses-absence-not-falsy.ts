function pick(flag:boolean):int32 {
    const zero:int32 = 0 ?? 5;
    const no:boolean = false ?? true;
    const empty:string = '' ?? 'x';
    const maybe:int32|null = null;
    const fallback:int32 = maybe ?? 7;
    const text:int32 = empty === '' ? 2 : 0;
    if (flag) return zero + fallback;
    if (no) return 100;
    return text + fallback;
}
export function run(flag:boolean):int32 {
    return pick(flag);
}