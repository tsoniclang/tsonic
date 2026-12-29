export function run(index: uint32): string {
    let a: uint8[] = [10, 20, 30, 40];
    const removed = a.remove(index);
    return `${removed}:${a.len()}:${a[0]},${a[1]},${a[2]}`;
}