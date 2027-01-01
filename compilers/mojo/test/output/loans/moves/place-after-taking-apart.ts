// The last uses of an object take it apart, and a choice between two of its parts is still read.
import { Copy } from "lang:capabilities";
class Id implements Copy {
    readonly position: uint32;
    readonly name: string;
    constructor(position: uint32, name: owned<string>) {
        this.position = position;
        this.name = name;
    }
}
class Visit implements Copy {
    readonly id: Id;
    readonly mode: uint32 | null;
    constructor(id: Id, mode: uint32 | null) {
        this.id = id;
        this.mode = mode;
    }
}
class Segment implements Copy {
    readonly leaf: Id;
    readonly next: uint32 | null;
    constructor(leaf: Id, next: uint32 | null) {
        this.leaf = leaf;
        this.next = next;
    }
}
class Project implements Copy {
    readonly visit: Visit;
    readonly path: Segment;
    constructor(visit: Visit, path: Segment) {
        this.visit = visit;
        this.path = path;
    }
    finish(n: uint32): uint32 | null {
        if (this.path.next === null) {
            return null;
        }
        return n + this.path.leaf.position;
    }
}
class Computed implements Copy {
    readonly project: Project;
    constructor(project: Project) {
        this.project = project;
    }
}
function kind(id: Id): uint32 {
    return id.position;
}
function finish(visit: Visit, kind: uint32, present: boolean): uint32 {
    const extra: uint32 = present ? 100 : 0;
    return visit.id.position + kind + extra;
}
function drained(task: Computed, root: uint32 | null): uint32 {
    const project = task.project;
    const value = project.finish(1);
    const leaf = project.path.leaf;
    if (root === null) {
        const mode = project.visit.mode;
        return mode === null ? 9 : mode;
    }
    const outer = project.path.next === null ? leaf : project.visit.id;
    const found = kind(outer);
    return finish(project.visit, found, value !== null);
}
export function main(): void {
    const visit = new Visit(new Id(3, "visit"), null);
    const a = drained(new Computed(new Project(visit, new Segment(new Id(4, "leaf"), null))), 1);
    const b = drained(new Computed(new Project(visit, new Segment(new Id(4, "leaf"), 1))), 1);
    const c = drained(new Computed(new Project(visit, new Segment(new Id(4, "leaf"), 1))), null);
    if (a !== 7 || b !== 106 || c !== 9) {
        throw new Error("drained");
    }
}
