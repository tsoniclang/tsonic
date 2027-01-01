// A place comes from one of several alternatives of a union, or from the object of the method.
class Point {
    readonly n: uint32;
    constructor(n: uint32) {
        this.n = n;
    }
}
class Store {
    readonly install: Point;
    constructor(install: owned<Point>) {
        this.install = move(install);
    }
}
class Update {
    readonly install: Point;
    readonly more: uint32;
    constructor(install: owned<Point>, more: uint32) {
        this.install = move(install);
        this.more = more;
    }
}
class Plain {
    readonly n: uint32;
    constructor(n: uint32) {
        this.n = n;
    }
}
function read(point: Point): uint32 {
    return point.n;
}
function installed(node: Store | Update): uint32 {
    const point: borrow<Point> = is<Store>(node) ? node.install : node.install;
    return read(point);
}
class Call {
    readonly callee: Point;
    readonly forms: (Store | Update | Plain)[];
    constructor(callee: owned<Point>) {
        this.callee = move(callee);
        this.forms = [new Store(new Point(1)), new Update(new Point(2), 3), new Plain(4)];
    }
    at(index: uint32): uint32 {
        const form: borrow<Store | Update | Plain> = this.forms[index];
        if (is<Store | Plain>(form)) {
            const point: borrow<Point> = is<Store>(form) ? form.install : this.callee;
            return read(point);
        }
        return read(form.install);
    }
}
export function main(): void {
    if (installed(new Store(new Point(8))) + installed(new Update(new Point(9), 1)) !== 17) {
        throw new Error("installed");
    }
    const call = new Call(new Point(6));
    if (call.at(0) !== 1 || call.at(1) !== 2 || call.at(2) !== 6) {
        throw new Error("callee");
    }
}
