function length<N extends comptime<uint32>>(): uint32 { return N; }

function loop<N extends comptime<uint32>>(n: uint32): uint32 {
    const size = N * 2;
    if (n === 0) return length<size>();
    let sum: uint32 = 0;
    for (let i: uint32 = 0; i < n; i++) {
        const list = new int32[size]();
        sum += list.slice(0).count;
    }
    return sum;
}
export function run(n: uint32): uint32 { return loop<3>(n); }