import { openFile } from "../fs";
import { acquire, file as leasedFile, type Endpoint } from "../io";
import { acceptParent } from "../system/context";

// These results cross a checked fixed reply before either file has an Endpoint.
export function open(path: string, flags: uint32, mode: uint32): int32 {
    const file = openFile(path, flags, mode);
    return move(file).into_raw_fd();
}

export function duplicateDescriptor(port: Endpoint): int32 {
    const lease = acquire(port);
    const file = leasedFile(lease).try_clone();
    return move(file).into_raw_fd();
}

export function adoptParent(parent: int32, fd: int32): int32 | null {
    return acceptParent(parent, fd);
}
