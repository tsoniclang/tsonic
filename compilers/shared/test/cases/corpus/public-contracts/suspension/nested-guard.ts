import { MustNotSuspend } from "lang:capabilities";
import { drop } from "lang:classes";

class Guard implements MustNotSuspend {
    @drop close(this: mut<Guard>): void {}
}
class Wrap<T> {
    value: T;
    constructor(value: owned<T>) { this.value = move(value); }
}
async function tick(): Task<void> {}

export async function run(): Task<void> {
    const box = new Wrap<Guard>(new Guard());
    await tick();
}
