import { requireName } from "sample:items";
import { issue, balance, retire } from "sample:credits";
import { Interval, include } from "sample:intervals";

export function expanded(): int32 {
    const interval = new Interval(2, 5);
    return include(interval, 9).stop;
}

export function example(name: string): int64 {
    requireName(name);
    const credit = issue(42);
    try {
        return balance(credit);
    } finally {
        retire(credit);
    }
}
