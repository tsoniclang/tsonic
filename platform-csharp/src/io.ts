import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { RandomAccess } from "System.IO";
import { Socket, SocketFlags } from "System.Net.Sockets";
import { selectSockets } from "./network/select";

export class Endpoint implements ImplicitlyCopyable {
    private readonly resource: Socket | SafeFileHandle;

    constructor(resource: Socket | SafeFileHandle) {
        this.resource = resource;
    }

    socket(): Socket {
        const resource = this.resource;
        if (!is<Socket>(resource)) throw new Error("ENOTSOCK: Expected socket");
        return resource;
    }

    file(): SafeFileHandle {
        const resource = this.resource;
        if (!is<SafeFileHandle>(resource)) throw new Error("ESPIPE: Endpoint has no file position");
        return resource;
    }

    close(): void {
        const resource = this.resource;
        if (is<Socket>(resource)) resource.Dispose();
        else resource.Dispose();
    }
}

export function close(port: Endpoint): void {
    port.close();
}

export function read(port: Endpoint, count: uint32, position: int64 | null): uint8[] | null {
    let bytes: uint8[] = [];
    if (count === 0) return move(bytes);
    const size: uint32 = count > 2147483647 ? 2147483647 : count;
    bytes.resize(size, 0);
    const length = position === null
        ? port.socket().Receive(bytes, SocketFlags.None())
        : RandomAccess.Read(port.file(), bytes, position);
    bytes.resize(uint32(length), 0);
    return move(bytes);
}

export function write(port: Endpoint, data: Slice<uint8>, position: int64 | null): uint32 | null {
    const size: uint32 = data.count > 2147483647 ? 2147483647 : data.count;
    if (size === 0) return 0;
    const part = data.slice(0, size);
    if (position === null) return uint32(port.socket().Send(part, SocketFlags.None()));
    RandomAccess.Write(port.file(), part, position);
    return size;
}

export function waitReady(ports: Slice<Endpoint>, writing: Slice<boolean>, milliseconds: int32): uint32[] {
    if (ports.count === 0 || ports.count !== writing.count) throw new Error("EINVAL: Invalid wait set");
    return selectSockets(ports, writing, milliseconds);
}

export declare function ready(port: Endpoint, writing: boolean): Task<void>;
export declare function reference(port: Endpoint, enabled: boolean): void;
