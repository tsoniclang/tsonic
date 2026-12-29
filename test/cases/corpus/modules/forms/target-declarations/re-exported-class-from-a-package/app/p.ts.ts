export class Machine {
    private value: int32;
    constructor(value: int32) { this.value = value; }
    clone(): Machine { return new Machine(this.value); }
    read(): int32 { return this.value; }
}
export function run(n: int32): int32 { return new Machine(n).clone().read(); }
