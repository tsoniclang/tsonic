// One application gets a whole union and the other one a single alternative.
class Direct {
    readonly n: int32;
    constructor(n: int32) {
        this.n = n;
    }
}
class Named {
    readonly text: string;
    constructor(text: string) {
        this.text = text;
    }
}
type Target = Direct | Named;
function copied(target: Target): Target {
    return is<Direct>(target) ? new Direct(target.n) : new Named(target.text);
}
class Value<U> {
    readonly target: Target;
    readonly captures: origins<U[], captures>;
    constructor(target: Target, captures: owned<U[]>) {
        this.target = copied(target);
        this.captures = move(captures);
    }
}
function whole(target: Target): uint32 {
    const value = new Value<string>(target, ["a"]);
    return value.captures.len();
}
function one(target: Direct): uint32 {
    const value = new Value<int32[]>(target, [[1], [2]]);
    return value.captures.len();
}
export function main(): void {
    const target: Target = new Named("x");
    if (whole(target) !== 1 || one(new Direct(1)) !== 2) {
        throw new Error("target");
    }
}
