// A read union becomes a smaller union, and a generic constructor takes it from an owned local and from a field.
import { Copy } from "lang:capabilities";

class Move {
    readonly n: int32;
    constructor(n: int32) {
        this.n = n;
    }
}
class Copied {
    readonly n: int32;
    constructor(n: int32) {
        this.n = n;
    }
}
class Text {
    readonly text: string;
    constructor(text: string) {
        this.text = text;
    }
}
type Transfer = Move | Copied;
type Operation = Text | Move | Copied;
function transfer(operation: Transfer): int32 {
    return is<Move>(operation) ? operation.n : operation.n * 10;
}
function run(operation: Operation): int32 {
    return is<Text>(operation) ? 100 : transfer(operation);
}
class Id<T> implements Copy {
    readonly position: int32;
    constructor(position: int32) {
        this.position = position;
    }
}
type Target = Id<Move> | Id<Copied>;
class Value<U> {
    readonly target: Target;
    readonly captures: origins<U[], captures>;
    constructor(target: Target, captures: owned<U[]>) {
        this.target = target;
        this.captures = move(captures);
    }
}
function closure(target: Id<Move>): Id<Copied> {
    return new Id<Copied>(target.position + 1);
}
function child(value: Value<string>): Value<int32> {
    const key = value.target;
    if (is<Id<Move>>(key)) {
        return new Value<int32>(closure(key), [1]);
    }
    return new Value<int32>(key, [2, 3]);
}
export function main(): void {
    const first = child(new Value<string>(new Id<Move>(4), ["a"]));
    const second = child(new Value<string>(new Id<Copied>(6), ["a"]));
    const target = first.target;
    if (!is<Id<Copied>>(target) || target.position !== 5 || second.captures.len() !== 2) {
        throw new Error("target");
    }
    if (run(new Move(1)) + run(new Copied(2)) + run(new Text("x")) !== 121) {
        throw new Error("operation");
    }
}
