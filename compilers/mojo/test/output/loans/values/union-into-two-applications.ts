// A generic constructor copies a union. One application gives a whole union and the other one a single alternative.
import { Copy } from "lang:capabilities";
class Left implements Copy {
    readonly n: uint32;
    constructor(n: uint32) {
        this.n = n;
    }
}
class Right implements Copy {
    readonly n: uint32;
    readonly more: uint32;
    constructor(n: uint32, more: uint32) {
        this.n = n;
        this.more = more;
    }
}
class Value<U> {
    readonly id: Left | Right;
    readonly parts: origins<U[], parts>;
    constructor(id: Left | Right, parts: owned<U[]>) {
        this.id = id;
        this.parts = move(parts);
    }
}
function length(id: Left | Right): uint32 {
    return is<Left>(id) ? id.n : id.n + id.more;
}
function whole(first: boolean): Value<uint32> {
    const id: Left | Right = first ? new Left(1) : new Right(2, 3);
    return new Value<uint32>(id, [1, 2, 3]);
}
function narrow(): Value<Left> {
    const left = new Left(4);
    return new Value<Left>(left, [new Left(5)]);
}
export function main(): void {
    const one = whole(true);
    const two = whole(false);
    const three = narrow();
    if (length(one.id) + length(two.id) + length(three.id) + three.parts.len() !== 11) {
        throw new Error("length");
    }
}
