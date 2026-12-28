import { standard, acquire, descriptor, file, read } from "common:io";

// Refuse the indicated use. The file loan cannot escape the local registration lease.
import type { File } from "common:io";
function bad(): borrow<File> {
    const lease = acquire(standard(1));
    return file(lease);
}
export function main(): void { bad(); }
