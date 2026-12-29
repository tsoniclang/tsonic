import { standard, acquire, descriptor, file, read } from "common:io";

export function main(): void {
    const port = standard(1);
    const lease = acquire(port);
    if (descriptor(lease) !== 1) {
        throw new Error("Wrong stream");
    }
    let empty: uint8[] = [];
    if (read(port, empty.slice(0), null) !== 0) {
        throw new Error("Empty read");
    }
}
