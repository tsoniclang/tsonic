// A constructor stores a loan that one of its inputs holds, or that a call gives.
class Body {
    readonly names: string[];
    constructor(names: owned<string[]>) {
        this.names = move(names);
    }
    name(i: uint32): borrow<string | null, this> {
        return i < this.names.len() ? this.names[i] : null;
    }
}
function same(body: Body): borrow<Body, body> {
    return body;
}
class Course {
    readonly body: borrow<Body, body>;
    constructor(body: Body) {
        this.body = body;
    }
}
class Check {
    readonly body: borrow<Body, course>;
    constructor(course: Course) {
        const body: borrow<Body> = course.body;
        this.body = body;
    }
}
class Parts {
    readonly body: borrow<Body, body>;
    readonly first: borrow<string | null, body>;
    constructor(body: Body) {
        this.body = same(body);
        const first = body.name(0);
        this.first = first;
    }
}
export function main(): void {
    const body = new Body(["a", "b"]);
    const course = new Course(body);
    const check = new Check(course);
    const parts = new Parts(body);
    const first = parts.first;
    if (check.body.names.len() !== 2 || first === null || first !== "a" || parts.body.names.len() !== 2) {
        throw new Error("body");
    }
}
