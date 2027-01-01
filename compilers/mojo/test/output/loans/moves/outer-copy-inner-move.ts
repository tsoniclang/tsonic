// The first argument reads a text that an inner constructor of a later argument takes last.
import { Copy } from "lang:capabilities";
class Member implements Copy {
    readonly name: string;
    readonly index: uint32 | null;
    constructor(name: owned<string>, index: uint32 | null) {
        this.name = name;
        this.index = index;
    }
}
class Subject implements Copy {
    readonly label: string;
    readonly member: string;
    readonly index: uint32 | null;
    constructor(label: owned<string>, member: Member | null) {
        this.label = label;
        this.member = member === null ? "" : member.name;
        this.index = member === null ? null : member.index;
    }
}
class Named implements Copy {
    readonly name: string;
    readonly subject: Subject;
    constructor(name: owned<string>, subject: Subject) {
        this.name = name;
        this.subject = subject;
    }
}
function spelling(n: uint32): string {
    return `name${n}`;
}
function entry(n: uint32): Named {
    const name = spelling(n);
    const label = `field.${name}`;
    return new Named(name, new Subject(label, new Member(name, n)));
}
export function main(): void {
    const named = entry(7);
    if (named.name !== "name7" || named.subject.member !== "name7" || named.subject.label !== "field.name7") {
        throw new Error("name");
    }
}
