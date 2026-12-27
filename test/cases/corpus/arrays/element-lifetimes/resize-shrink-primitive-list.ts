export function run(): string {
    let list: int32[] = [1, 2, 3, 4];
    list.resize(2, 9);
    return `${list.count}:${list[0]},${list[1]}`;
}