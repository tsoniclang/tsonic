type Item = int32[] | null;
export function read(): boolean {
    let a = new Item[2]();
    if (a[0] !== null || a[1] !== null) return false;
    let value: int32[] = [4];
    a[0] = move(value);
    return a[0] !== null && a[1] === null;
}