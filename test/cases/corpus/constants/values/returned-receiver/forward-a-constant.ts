class Tag implements ImplicitlyCopyable {
    code: uint32;
    constructor(code: uint32) { this.code = code; }
    matches(other: Tag): boolean { return this.code === other.code; }
    forward(other: Tag): Tag { return other; }
}
const tag = new Tag(42);
export function direct(): Tag { return tag; }
export function via(receiver: Tag): Tag { return receiver.forward(tag); }
export function matches(receiver: Tag): boolean { return receiver.matches(tag); }

export function read(): uint32[] {
    let first = direct();
    first.code = 7;
    if (matches(first)) return [];
    let next = via(first);
    if (!matches(next)) return [];
    const initial = next.code;
    next.code = 8;
    if (matches(next)) return [];
    return [initial, first.code, via(next).code];
}