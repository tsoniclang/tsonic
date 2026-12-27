function twice(n: int32): int32 { return n * 2; }
function length<N extends comptime<uint32>>(): uint32 { return N; }

const frame = { rows: { count: twice(2) }, spare: 1 };
export function read(x: int32): int32 {
    const page = { box: frame.rows, width: frame.spare + 1 };
    let values: int32[page.box.count] = new int32[frame.rows.count]();
    values[3] = x;
    return values[3] + int32(length<page.width>() + length<frame.rows.count>());
}