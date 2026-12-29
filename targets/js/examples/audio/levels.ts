export class Levels {
    left: int32;
    right: int32;

    constructor(left: int32, right: int32) {
        this.left = left;
        this.right = right;
    }
}

function quieter(levels: mut<Levels>): mut<int32> {
    return levels.left < levels.right ? levels.left : levels.right;
}

export function balance(levels: mut<Levels>, step: int32): void {
    let channel: mut<int32> = quieter(levels);
    channel += step;
}
