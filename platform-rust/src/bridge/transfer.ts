import { openFile } from "../fs";
import { channelFiles } from "../worker_threads/native";

// These results cross a checked fixed reply before either file has an Endpoint.
export function open(path: string, flags: uint32, mode: uint32): int32 {
    const file = openFile(path, flags, mode);
    return move(file).into_raw_fd();
}

export function channelPair(): int32[2] {
    const { left, right } = channelFiles();
    return [move(left).into_raw_fd(), move(right).into_raw_fd()];
}
