import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { channelPair as pair, sendHandles as send, receiveHandles as receive } from "service:transfer";
import { adopt } from "../transfer";
import { Endpoint, Lease, close } from "../io";

export type Packet = { count: uint32, handles: Endpoint[] };

function first(left: SafeFileHandle, right: SafeFileHandle): Endpoint {
    try { return adopt(left); }
    catch (error) {
        right.Dispose();
        throw move(error);
    }
}

export function channelPair(): Endpoint[2] {
    const ends = pair();
    const left = new SafeFileHandle(int64(ends[0]), true);
    const right = new SafeFileHandle(int64(ends[1]), true);
    const reader = first(left, right);
    try { return [reader, adopt(right)]; }
    catch (error) {
        close(reader);
        throw move(error);
    }
}

export function sendHandles(port: Endpoint, data: Slice<uint8>, handles: Slice<Endpoint>): uint32 | null {
    const lease = port.acquire();
    let rights: Lease[] = [];
    rights.reserve(handles.count);
    for (const item of handles) rights.add(item.acquire());
    let descriptors: int32[] = [];
    descriptors.reserve(rights.count);
    for (const right of rights) descriptors.add(right.descriptor());
    return send(lease.descriptor(), data, descriptors);
}

// The service guards every right and verifies the fixed record before
// handoff. Allocate both lists before the call, then protect every right
// before installing any of the endpoints.
export function receiveHandles(port: Endpoint, data: mut<Slice<uint8>>): Packet | null {
    const lease = port.acquire();
    let files: SafeFileHandle[] = [];
    let handles: Endpoint[] = [];
    files.reserve(253);
    handles.reserve(253);
    const packet = receive(lease.descriptor(), data);
    if (packet === null) return null;
    for (let i: uint32 = 0; i < packet.used; i += 1) {
        files.add(new SafeFileHandle(int64(packet.handles[i]), true));
    }
    try {
        for (const file of files) handles.add(adopt(file));
    } catch (error) {
        // adopt disposed the failed handle. Retire all later and earlier owners.
        for (let i = handles.count + 1; i < files.count; i += 1) files[i].Dispose();
        for (const handle of handles) close(handle);
        throw move(error);
    }
    return { count: packet.count, handles: move(handles) };
}
