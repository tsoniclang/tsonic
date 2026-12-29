class Item {
    value: int32;
    constructor() { this.value = 41; this.value = (this).read() + 1; }
    read(): int32 { return this.value; }
}
export function run(): int32 { return new Item().read(); }