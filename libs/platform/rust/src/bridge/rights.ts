import { channelFiles, receiveFiles, sendRights } from "../worker_threads/native";

export function channelPair(): int32[2] {
    const { left, right } = channelFiles();
    return [move(left).into_raw_fd(), move(right).into_raw_fd()];
}

export function sendHandles(port: int32, data: Slice<uint8>, handles: Slice<int32>): uint32 | null {
    return sendRights(port, data, handles);
}

export type Packet = { count: uint32; used: uint32; handles: int32[253] };

export function receiveHandles(port: int32, data: mut<Slice<uint8>>): Packet | null {
    let packet = receiveFiles(port, data);
    if (packet === null) {
        return null;
    }
    const used = packet.files.len();
    if (used > 253) {
        throw new Error("EMSGSIZE: Too many worker handles");
    }
    let handles = new int32[253]();
    for (let i = used; i < 253; i += 1) {
        handles[i] = -1;
    }
    for (let i = used; i > 0; i -= 1) {
        const file = packet.files.remove(i - 1);
        handles[i - 1] = move(file).into_raw_fd();
    }
    return { count: packet.count, used, handles: move(handles) };
}
