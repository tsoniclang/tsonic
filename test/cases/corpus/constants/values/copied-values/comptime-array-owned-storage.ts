type Row = int32[];
function make(): Row[1] { return [[9]]; }
function data(): Row[1] { return comptime(make()); }
export function read(): int32 {
    let a = data();
    a[0][0] = 4;
    const b = data();
    return a[0][0] + b[0][0];
}