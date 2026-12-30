export function run(at: uint32): string {
    let list: int32[] = [1, 2];
    try { list.insert(at, 5); } catch (error) { return `${error.message}, ${list.len()}, ${list[0]}, ${list[1]}`; }
    return `${list.len()}, ${list[at]}`;
}
