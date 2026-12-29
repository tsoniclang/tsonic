import { drop } from "lang:classes";
import { print } from "./console.js";

class Receipt {
    @drop end(this: mut<Receipt>): void {
        print("released");
    }
}

async function tick(): Task<void> {}

async function save(): Task<Receipt> {
    await tick();
    print("saved");
    return new Receipt();
}

export function main(): void {
    save();
}
