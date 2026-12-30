import { Copy } from "lang:capabilities";
import { operators, wrappingAdd, wrappingSubtract, wrappingMultiply } from "lang:arithmetic";

export {
    wrappingAdd as add,
    wrappingSubtract as subtract,
    wrappingMultiply as multiply,
    wrappingNegate as negate,
    wrappingPower as power,
} from "lang:arithmetic";

type Integer = int8 | int16 | int32 | int64 | int128 | uint8 | uint16 | uint32 | uint64 | uint128;

export class Wrapping<T extends Integer> implements Copy {
    readonly value: T;

    constructor(value: T) {
        this.value = value;
    }

    static [operators.add]<U extends Integer>(left: Wrapping<U>, right: Wrapping<U>): Wrapping<U> {
        return new Wrapping<U>(wrappingAdd(left.value, right.value));
    }

    static [operators.subtract]<U extends Integer>(left: Wrapping<U>, right: Wrapping<U>): Wrapping<U> {
        return new Wrapping<U>(wrappingSubtract(left.value, right.value));
    }

    static [operators.multiply]<U extends Integer>(left: Wrapping<U>, right: Wrapping<U>): Wrapping<U> {
        return new Wrapping<U>(wrappingMultiply(left.value, right.value));
    }
}
