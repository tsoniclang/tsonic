class Lease<T> {
    private readonly source: borrow<T, source>;
    constructor(source: T) {
        this.source = source;
    }
    file(): borrow<T, this> {
        return this.source;
    }
}
export function main(): void {
    const bytes: uint8[] = [1, 2, 3];
    const held = new Lease<uint8[]>(bytes);
    if (held.file()[1] !== 2) {
        throw new Error("Loan");
    }
}
