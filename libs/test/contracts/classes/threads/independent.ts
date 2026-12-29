import { once } from "lang:ownership";
import { Send } from "lang:capabilities";

class Job<T extends Send> {
    private action: once<() => T> & Send;
    constructor(action: owned<once<() => T> & Send>) {
        this.action = move(action);
    }
    run(this: owned<Job<T>>): T {
        const action = move(this.action);
        return action();
    }
}
export function main(): void {
    const task = new Job<uint32>((): uint32 => 42);
    if (move(task).run() !== 42) {
        throw new Error("Delivery");
    }
}
