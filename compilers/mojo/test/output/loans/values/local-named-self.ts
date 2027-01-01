// A local has the name that Mojo gives the receiver, and a choice names a field of the receiver.
class Point {
    readonly n: uint32;
    constructor(n: uint32) {
        this.n = n;
    }
}
class Call {
    readonly callee: Point;
    constructor(callee: owned<Point>) {
        this.callee = move(callee);
    }
    at(other: Point, first: boolean): uint32 {
        const self = other.n + 1;
        const point: borrow<Point> = first ? other : this.callee;
        return point.n + self;
    }
}
export function main(): void {
    const call = new Call(new Point(6));
    const other = new Point(2);
    if (call.at(other, true) !== 5 || call.at(other, false) !== 9) {
        throw new Error("self");
    }
}
