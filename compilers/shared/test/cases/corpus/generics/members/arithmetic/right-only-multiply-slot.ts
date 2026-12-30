import { Multiply } from "lang:capabilities";
import { operators } from "lang:arithmetic";

class Price {
    cents: int32;
    constructor(cents: int32) {
        this.cents = cents;
    }
    static [operators.multiply](count: int32, price: Price): Price {
        return new Price(count * price.cents);
    }
}

function cost<T extends Multiply<Price, Price>>(count: T, price: Price): Price {
    return count * price;
}

export function run(): int32 {
    const p = cost<int32>(2, new Price(3));
    return p.cents;
}
