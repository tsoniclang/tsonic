// A constructor stores an object with two loans for change and hands it to functions that only read it.
class Count {
    n: uint32;
    constructor(n: uint32) {
        this.n = n;
    }
}
class Inner {
    first: mut<Count, first>;
    second: mut<Count, second>;
    constructor(first: mut<Count>, second: mut<Count>) {
        this.first = first;
        this.second = second;
    }
}
class Course {
    readonly base: borrow<Count, base>;
    readonly inner: origins<Inner, first | second>;
    constructor(base: Count, first: mut<Count>, second: mut<Count>) {
        this.base = base;
        this.inner = new Inner(first, second);
    }
}
function total(inner: Inner): uint32 {
    return inner.first.n + inner.second.n;
}
function judges(course: Course): uint32 {
    return course.base.n + total(course.inner);
}
class Found {
    readonly n: uint32;
    constructor(course: Course) {
        this.n = judges(course) + 1;
    }
}
class Groups {
    private readonly course: borrow<Course, course>;
    readonly hidden: uint32;
    readonly inner: uint32;
    readonly found: Found;
    constructor(course: Course) {
        this.course = course;
        this.hidden = judges(course);
        this.inner = total(course.inner);
        this.found = new Found(course);
    }
    all(): uint32 {
        return this.hidden + this.inner + this.found.n + judges(this.course);
    }
}
export function main(): void {
    const base = new Count(1);
    let first = new Count(2);
    let second = new Count(3);
    const course = new Course(base, first, second);
    const groups = new Groups(course);
    if (groups.all() !== 24) {
        throw new Error("groups");
    }
}
