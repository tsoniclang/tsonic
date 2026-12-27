class Token {
    n: int32;
    constructor(n: int32) { this.n = n; }
}
class Slot {
    item: Token;
    other: int32;
    constructor() { this.item = new Token(41); this.other = 9; }
}
function place(slot: mut<Slot>): mut<Token> { return slot.item; }
function swap(slot: mut<Slot>, by: int32): void {
    let current: mut<Token> = place(slot);
    current = new Token(42);
    const value = 1 / by;
}
export function run(slot: mut<Slot>, by: int32): int32 {
    try { swap(slot, by); } catch (error) { return slot.item.n; }
    return 0;
}
export function runObserve(by: int32): int32[] {
    let slot = new Slot();
    const prior = slot.item.n;
    const result = run(slot, by);
    const value = slot.item.n;
    return [result, value, slot.other, prior];
}