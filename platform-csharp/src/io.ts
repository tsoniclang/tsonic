import { Console } from "System";
import { FileStream, RandomAccess, Stream } from "System.IO";
import { Socket, SocketFlags } from "System.Net.Sockets";

export type Endpoint = Socket | Stream;

export function standard(fd: int32): Endpoint {
    if (fd === 0) return Console.OpenStandardInput();
    if (fd === 1) return Console.OpenStandardOutput();
    if (fd === 2) return Console.OpenStandardError();
    throw new Error("EBADF: Not a standard descriptor");
}

export function close(port: Endpoint): void {
    if (is<Socket>(port)) port.Close();
    else port.Dispose();
}

function positioned(port: Endpoint): FileStream {
    if (!is<FileStream>(port)) throw new Error("ESPIPE: Endpoint has no file position");
    return port;
}

export function read(port: Endpoint, count: uint32, position: int64 | null): uint8[] | null {
    const bytes: uint8[] = [];
    if (count === 0) return move(bytes);
    const size: uint32 = count > 2147483647 ? 2147483647 : count;
    bytes.resize(size, 0);
    let readCount: int32 = 0;
    if (position !== null) {
        readCount = RandomAccess.Read(positioned(port).SafeFileHandle(), bytes, position);
    } else if (is<Socket>(port)) {
        readCount = port.Receive(bytes, SocketFlags.None());
    } else {
        readCount = port.Read(bytes);
    }
    bytes.resize(uint32(readCount), 0);
    return move(bytes);
}

export function write(port: Endpoint, data: Slice<uint8>, position: int64 | null): uint32 | null {
    const size: uint32 = data.count > 2147483647 ? 2147483647 : data.count;
    if (size === 0) return 0;
    const part = data.slice(0, size);
    if (position !== null) {
        RandomAccess.Write(positioned(port).SafeFileHandle(), part, position);
    } else if (is<Socket>(port)) {
        return uint32(port.Send(part, SocketFlags.None()));
    } else {
        port.Write(part);
    }
    return size;
}
