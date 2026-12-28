export class Machine {
    private state: int32;
    constructor(value: int32) { this.state = value; }
    clone(): Machine { return new Machine(this.state); }
    read(): int32 { return this.state; }
}
export function run(n: int32): int32 { return new Machine(n).clone().read(); }
