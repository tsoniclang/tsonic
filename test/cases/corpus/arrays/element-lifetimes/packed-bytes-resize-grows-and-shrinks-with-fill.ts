export function run(): string {
    let a: uint8[] = [4, 5, 6];
    a.resize(5, 7);
    const last = a[4];
    a.resize(2, 9);
    a.resize(4, 1);
    return `${last}:${a.count}:${a[0]},${a[1]},${a[2]},${a[3]}`;
}