import { standard, acquire, type Lease } from "common:io";

// The result borrows the local lease, regardless of the other lease's lifetime.
function bad(other: Lease): borrow<Lease, other> {
    const lease = acquire(standard(1));
    return lease;
}

export function main(): void {
    const other = acquire(standard(2));
    bad(other);
}
