import { type Endpoint, read as readPort, write as writePort } from "platform:io";
import { hostFailure } from "./host-failure";
import { BrokenPipe, WouldBlock } from "./failure";

export { type File, type Endpoint, type Lease, adopt, acquire, file, descriptor, standard, close } from "platform:io";

export function wouldBlock(error: Error): boolean {
    const detail = hostFailure(error);
    return detail !== null && is<WouldBlock>(detail.kind);
}

export function read(port: Endpoint, data: mut<Slice<uint8>>, position: int64 | null): uint32 | null {
    if (data.len() === 0) {
        return 0;
    }
    try {
        const count = readPort(port, data, position);
        if (count !== null && count > data.len()) {
            throw new Error("Read exceeded destination");
        }
        return count;
    } catch (error) {
        if (wouldBlock(error)) {
            return null;
        }
        throw move(error);
    }
}

export function write(port: Endpoint, data: Slice<uint8>, position: int64 | null): uint32 | null {
    try {
        return writePort(port, data, position);
    } catch (error) {
        const detail = hostFailure(error);
        if (detail !== null) {
            if (is<WouldBlock>(detail.kind)) {
                return 0;
            }
            if (is<BrokenPipe>(detail.kind)) {
                return null;
            }
        }
        throw move(error);
    }
}
