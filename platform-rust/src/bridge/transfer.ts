import { openFile } from "../fs";

// These results cross a checked fixed reply before either file has an Endpoint.
export function open(path: string, flags: uint32, mode: uint32): int32 {
    const file = openFile(path, flags, mode);
    return move(file).into_raw_fd();
}
