import { List } from "System.Collections.Generic";
import { Socket } from "System.Net.Sockets";
import { socket as fromLease, type Lease } from "../io";
import { now } from "../clock";

function selectOnce(ports: Slice<Lease>, writing: Slice<boolean>, micros: int32): uint32[] {
    let reads = new List<Socket>();
    let writes = new List<Socket>();
    let errors = new List<Socket>();
    for (let i: uint32 = 0; i < ports.count; i += 1) {
        const socket = fromLease(ports[i]);
        if (!errors.Contains(socket)) errors.Add(socket);
        if (writing[i]) {
            if (!writes.Contains(socket)) writes.Add(socket);
        } else if (!reads.Contains(socket)) reads.Add(socket);
    }
    Socket.Select(reads, writes, errors, micros);
    let indices: uint32[] = [];
    for (let i: uint32 = 0; i < ports.count; i += 1) {
        const socket = fromLease(ports[i]);
        if (errors.Contains(socket) || (writing[i] ? writes.Contains(socket) : reads.Contains(socket))) {
            indices.add(i);
        }
    }
    return move(indices);
}

export function selectSockets(ports: Slice<Lease>, writing: Slice<boolean>, milliseconds: int32): uint32[] {
    if (milliseconds < 0) return selectOnce(ports, writing, -1);
    if (milliseconds === 0) return selectOnce(ports, writing, 0);
    const start = now(false);
    const duration = int64(milliseconds) * 1000000;
    let remaining = duration;
    while (true) {
        const micros: int32 = remaining > 2147483647000 ? 2147483647 : int32((remaining + 999) / 1000);
        let indices = selectOnce(ports, writing, micros);
        if (indices.count !== 0) return move(indices);
        remaining = duration - (now(false) - start);
        if (remaining <= 0) return move(indices);
    }
}
