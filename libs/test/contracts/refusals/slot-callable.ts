import { slot, executor } from "common:threads";

type Read = () => uint32;

class Reader {
    readonly read: origins<Read, read>;
    constructor(read: owned<Read>) {
        this.read = move(read);
    }
}

class Input {
    readonly value: uint32;
    constructor(value: uint32) {
        this.value = value;
    }
}

// The first supplier is independent. The second would store a loan of the caller in the executor.
function check(source: Input): void {
    const current = slot<Reader>(executor, (): Reader =>
        new Reader(source.value === 0 ? (): uint32 => 15 : (): uint32 => source.value),
    );
    if (current.value.read() !== 15) {
        throw new Error("wrong input");
    }
}

export function main(): void {
    check(new Input(15));
}
