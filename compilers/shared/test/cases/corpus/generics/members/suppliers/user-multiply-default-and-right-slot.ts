import { Multiply } from "lang:capabilities";
import { operators } from "lang:arithmetic";

class Price implements Multiply<int32> {
    cents: int32;
    constructor(cents: int32) {
        this.cents = cents;
    }

    static [operators.multiply](left: Price, right: int32): Price {
        return new Price(left.cents * right);
    }

    static [operators.multiply](left: int32, right: Price): Price {
        return new Price(left * right.cents);
    }
}

function scale<T extends Multiply<int32>>(item: T, factor: int32): T {
    return item * factor;
}

export function run(): int32 {
    const first = scale(new Price(6), 7);
    const second = 4 * new Price(5);
    return first.cents + second.cents;
}
