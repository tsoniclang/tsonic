function twice(n: int32): int32 { return n * 2; }
function length<N extends comptime<uint32>>(): uint32 { return N; }

export function grid(x: int32): int32 {
    const rows = twice(1);
    const cols = rows + 1;
    let grid: int32[rows][cols] = new int32[twice(1)][twice(1) + 1]();
    grid[1][2] = x;
    return grid[1][2] + int32(grid.slice(0).count * grid[1].slice(0).count + length<cols>()) + rows;
}
export function lines(): uint32 {
    const size = twice(2);
    let pages: int32[][size] = [];
    pages.add(new int32[size]());
    pages.add([1, 2, 3, 4]);
    return pages.count + pages[0].slice(0).count + pages[1].slice(0).count;
}