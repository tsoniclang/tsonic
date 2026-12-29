import { later } from "./turn";
import { record, notes } from "./boundary";

async function pending(): Task<void> {
    try {
        record(2);
        await later();
        record(9);
    } finally {
        record(3);
        throw new Error("release failed");
    }
}

class Owner {
    @drop end(this: mut<Owner>): void {
        try {
            const closing = pending();
        } catch {
            record(4);
        }
    }
}

function main(): void {
    const owner = new Owner();
    record(1);
}

export function run(): int32[] {
    main();
    record(5);
    return notes();
}
