// A constructor keeps only loans for reading from an object that holds loans for change.
class Body {
    readonly n: uint32;
    constructor(n: uint32) {
        this.n = n;
    }
}
class Course {
    readonly body: borrow<Body, body>;
    work: mut<Body, work>;
    constructor(body: Body, work: mut<Body>) {
        this.body = body;
        this.work = work;
    }
}
class Escapes {
    readonly body: borrow<Body, course>;
    readonly n: uint32;
    constructor(course: Course) {
        this.body = course.body;
        this.n = course.work.n;
    }
}
function escapes(course: Course): uint32 {
    const found = new Escapes(course);
    return found.body.n + found.n;
}
export function main(): void {
    const body = new Body(1);
    let work = new Body(2);
    const course = new Course(body, work);
    if (escapes(course) !== 3) {
        throw new Error("escapes");
    }
}
