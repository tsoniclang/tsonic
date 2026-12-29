import { record, notes } from "./boundary";

class Owner {
    @drop end(this: mut<Owner>): void { record(3); }
}

function* items(owners: owned<Owner[]>): Sequence<int32> {
    try {
        yield 1;
        record(9);
    } finally {
        record(2);
    }
}

export function run(): int32[] {
    for (const item of items([new Owner()])) {
        record(item);
        break;
    }
    record(4);
    return notes();
}
