import { drop } from "lang:classes";
import { never, print } from "./later.js";

class Trace {
    @drop end(this: mut<Trace>): void {
        print("released");
    }
}

async function part(): Task<void> {
    const trace = new Trace();
    await never();
    print("not here");
}

export async function main(): Task<void> {
    print("waits");
    await part();
}
