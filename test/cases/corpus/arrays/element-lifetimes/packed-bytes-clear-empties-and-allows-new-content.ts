export function run(): string {
    let a: uint8[] = [9, 8, 7, 6];
    a.clear();
    const after = a.len();
    a.push(5);
    return `${after}:${a.len()}:${a[0]}`;
}