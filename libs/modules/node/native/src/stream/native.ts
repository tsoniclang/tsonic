import { NativePort, hostTake as take, writePort } from "common:stream/port";
import { reportStream } from "../events/registry";

export { fileRequest, fileRange, NativeStream, NativePort, hostWait, hostPause, hostEnd } from "common:stream/port";

function notify(port: NativePort, drain: boolean, message: string): void {
    const fd = port.state.standardDescriptor();
    if (fd !== null) {
        reportStream(fd, drain, message);
    }
}

export function hostTake(port: NativePort): uint8[] | null {
    try {
        return take(port);
    } catch (error) {
        notify(port, false, error.message);
        throw move(error);
    }
}

export async function hostWrite(port: owned<NativePort>, data: owned<uint8[]>): Task<void> {
    let waited: boolean;
    try {
        waited = await writePort(port.clone(), move(data));
    } catch (error) {
        notify(port, false, error.message);
        throw move(error);
    }
    if (waited) {
        notify(port, true, "");
    }
}
