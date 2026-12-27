export function run(): string {
    let a: uint8[] = [9, 8, 7, 6];
    a.clear();
    const after = a.count;
    a.add(5);
    return `${after}:${a.count}:${a[0]}`;
}