class Levels {
    left: int32;
    right: int32;
    constructor() { this.left = 3; this.right = 8; }
}
function choose(levels: mut<Levels>, left: boolean): mut<int32> {
    return left ? levels.left : levels.right;
}
export function run(left: boolean): int32 {
    let levels = new Levels();
    let channel: mut<int32> = choose(levels, left);
    channel += 2;
    return levels.left * 100 + levels.right;
}