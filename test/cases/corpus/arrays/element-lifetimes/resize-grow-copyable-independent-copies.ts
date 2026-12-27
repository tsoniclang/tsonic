class Cell implements Copyable {
    x: int32;
    constructor(x: int32) { this.x = x; }
}
export function run(): string {
    let list: Cell[] = [new Cell(2)];
    const seed = new Cell(1);
    list.resize(3, seed);
    list[1].x = 9;
    return `${list.count}:${list[0].x},${list[1].x},${list[2].x}:${seed.x}`;
}