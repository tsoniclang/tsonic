function next(n: mut<uint32>): uint32 { const result = n; n += 1; return result; }
export function run(piece: string): string {
    let a: string[] = ["a", "b"]; let n: uint32 = 0;
    a[next(n)] = a[next(n)] + piece;
    return `${a[0]}/${a[1]}/${n}`;
}