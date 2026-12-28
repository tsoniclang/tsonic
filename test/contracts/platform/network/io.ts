export class Endpoint implements ImplicitlyCopyable {
    readonly id: int32;
    constructor(id: int32) { this.id = id; }
}

export function close(port: Endpoint): void {
    if (port.id < 0) throw new Error("Closed endpoint");
}
