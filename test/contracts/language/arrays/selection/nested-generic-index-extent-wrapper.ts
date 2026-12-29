import { Index } from "common:index";
type Pair<T> = T[2];
type Rows<T, N extends comptime<uint32>> = Pair<T>[N];
function cell<T extends Copy, N extends comptime<uint32>>(rows: Rows<T, N>, position: Index<N>): origins<T, rows> {
    return position.of(rows)[1];
}
export function run(): int32 {
    const rows: Rows<int32, 3> = [[1, 2], [3, 4], [5, 6]];
    const position = Index.from<3>(2);
    if (position === null) return 0;
    return cell(rows, position);
}