function edit(n:mut<int32>):mut<int32> { return n; }
function inc(n:mut<int32>,d:int32):void { n+=1; const x = 1/d; }
function clear(n:mut<int32|null>):void { n = null; }
class Box {
    value:int32|null;
    constructor() { this.value=41; }
    apply(this:mut<Box>,d:int32):int32 {
        if (this.value === null) return -1;
        let grant:mut<int32> = edit(this.value);
        try { inc(grant,d); } catch (error) { return this.value ?? -2; }
        clear(this.value);
        return 0;
    }
}
export function receiver(b:mut<Box>, d:int32):int32 { return b.apply(d); }
export function array(a:mut<(int32|null)[2]>,d:int32):int32 {
    if (a[0] === null) return -1;
    let grant:mut<int32> = edit(a[0]);
    try { inc(grant,d); } catch (error) { return a[0] ?? -2; }
    clear(a[0]);
    return 0;
}
export function receiverObserve(): int32[] {
    let b = new Box();
    const r0 = receiver(b, 0);
    const r1 = receiver(b, 1);
    const r2 = receiver(b, 0);
    return [r0, r1, r2, b.value ?? -999];
}
export function arrayObserve(): int32[] {
    let a: (int32|null)[2] = [41, 5];
    const r0 = array(a, 0);
    const r1 = array(a, 1);
    const r2 = array(a, 0);
    return [r0, r1, r2, a[0] ?? -999, a[1] ?? -999];
}