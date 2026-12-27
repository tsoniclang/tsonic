export function readRange(start: uint32, end: uint32): uint32 {
    const xs: int32[] = [1];
    return xs.slice(start, end).count;
}
export function changeRange(start: uint32, end: uint32): uint32 {
    let xs: int32[] = [1];
    let part: mut<Slice<int32>> = xs.slice(start, end);
    return part.count;
}
export function readFrom(start: uint32): uint32 {
    const xs: int32[] = [1];
    return xs.slice(start).count;
}
export function changeFrom(start: uint32): uint32 {
    let xs: int32[] = [1];
    let part: mut<Slice<int32>> = xs.slice(start);
    return part.count;
}