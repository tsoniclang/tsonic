import { requireName } from "sample:items";
import { issue, balance, retire } from "sample:credits";

export function example(name: string): int64 {
    requireName(name);
    const credit = issue(42);
    try {
        return balance(credit);
    } finally {
        retire(credit);
    }
}
