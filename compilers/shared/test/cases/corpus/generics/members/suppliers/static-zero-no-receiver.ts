interface Zero {
    zero(this: void): this;
}

class Money implements Zero {
    value: int32;
    constructor(value: int32) {
        this.value = value;
    }
    static zero(): Money {
        return new Money(7);
    }
}

function make<T extends Zero>(): T {
    return T.zero();
}

export function run(): int32 {
    const money = make<Money>();
    return money.value;
}
