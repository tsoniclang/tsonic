import { Clone } from "lang:capabilities";
import { operators } from "lang:arithmetic";
class Value implements Clone {
    readonly n: uint32;
    constructor(n: uint32) {
        this.n = n;
    }
    [operators.clone](this: Value): Value {
        return new Value(this.n);
    }
}
class Local<T extends Clone> {
    private value: T | null;
    private busy: boolean;
    constructor() {
        this.value = null;
        this.busy = false;
    }
    get(this: mut<Local<T>>, make: owned<() => T>): origins<T, this> {
        if (this.busy) {
            throw new Error("Recursive");
        }
        if (this.value === null) {
            this.busy = true;
            try {
                this.value = make();
            } finally {
                this.busy = false;
            }
        }
        if (this.value === null) {
            throw new Error("Empty");
        }
        return this.value.clone();
    }
}
export function main(): void {
    let owner = new Local<Value>();
    owner.get(() => new Value(5));
    if (owner.get(() => new Value(6)).n !== 5) {
        throw new Error("Twice");
    }
}
