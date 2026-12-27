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
export function f(flag: boolean): int32 {
    let log = 0;
    const shape: Shape = flag ? new Tile(7, log) : new Unit(2, log);
    return shape.read(log) * 100 + log;
}