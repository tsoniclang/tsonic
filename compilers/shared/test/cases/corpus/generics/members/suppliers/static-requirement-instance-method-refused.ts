interface Zero {
    zero(this: void): this;
}

class Money implements Zero {
    value: int32;
    constructor(value: int32) {
        this.value = value;
    }
    zero(): Money {
        return new Money(0);
    }
}

export function run(): int32 {
    return 0;
}
