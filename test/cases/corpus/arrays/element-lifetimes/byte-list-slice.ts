function sum(bytes: Slice<uint8>): float64 {
    let total: float64 = 0;
    for (const b of bytes) total += float64(b);
    return total;
}
export function reserved(): float64 { let list: uint8[] = [1, 2, 3]; list.reserve(8); list.push(4); list.pop(); return sum(list); }
export function part(from: uint32, to: uint32): float64 { const list: uint8[] = [1, 2, 4, 8, 16, 32]; return sum(list.slice(1, 5).slice(from, to)); }
export function change(): string { let list: int32[] = [1, 2, 3, 4, 5]; { let part: mut<Slice<int32>> = list.slice(1); let inner: mut<Slice<int32>> = part.slice(1, 3); inner[0] = 9; } return `${list[1]}${list[2]}${list[3]}`; }