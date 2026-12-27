function length<N extends comptime<uint32>>(): uint32 { return N; }

function sum(n: int32): int32 {
    let answer = 0;
    for (let i = 1; i <= n; i++) answer += i;
    return answer;
}
function power(n: int32): int32 { return n === 0 ? 1 : 2 * power(n - 1); }
const scale = power(3);
export function read(): uint32 {
    const total = sum(3);
    const result = new uint8[total + scale]();
    return length<scale>() + result.slice(0).count;
}
export function ordinary(n: int32): int32 { return sum(n) + scale; }