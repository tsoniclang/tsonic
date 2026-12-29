export function run(from: uint32, to: uint32): uint32 {
    const list: int32[] = [1, 2, 3, 4, 5];
    const part = list.slice(from, to);
    const rest = part.slice(1);
    return part.len() * 10 + rest.len();
}