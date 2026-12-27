interface Shape {
    read(log: mut<int32>): int32;
}
class Tile implements Shape {
    readonly weight: int32;
    constructor(weight: int32, log: mut<int32>) {
        this.weight = weight;
        log += 1;
    }
    read(log: mut<int32>): int32 {
        log += 10;
        return this.weight;
    }
}
class Unit implements Shape {
    readonly weight: int32;
    constructor(weight: int32, log: mut<int32>) {
        this.weight = weight;
        log += 3;
    }
    read(log: mut<int32>): int32 {
        log += 20;
        return this.weight;
    }
}
function via<T extends Shape>(shape: T, log: mut<int32>): int32 {
    return shape.read(log);
}
export function f(large: boolean): int32 {
    let log = 0;
    const left: Shape = new Tile(7, log);
    const right: Shape = new Unit(2, log);
    const chosen: Shape = large ? move(left) : move(right);
    const found = via<Shape>(chosen, log);
    return found * 100 + log;
}