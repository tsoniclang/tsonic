import { standard, acquire, file, type Lease, type File } from "common:io";

// The result borrows the local lease, regardless of the other lease's lifetime.
function bad(other: Lease): borrow<File, other> {
    const lease = acquire(standard(1));
    return file(lease);
}

export function main(): void {
    const other = acquire(standard(2));
    bad(other);
}
