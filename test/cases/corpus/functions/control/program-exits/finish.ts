class Receipt {
    amount: int32;
    constructor(amount: int32) { this.amount = amount; }
    @finish settle(this: owned<Receipt>): void { this.amount = 0; }
}
export function run(): int32 {
    let receipt = new Receipt(42);
    const amount = receipt.amount;
    move(receipt).settle();
    return amount;
}