import {
    NativePort,
    StreamReader,
    closeNative
} from "../stream/platform";

export async function* tlsSocketValues(
    port: owned<NativePort>,
    reader: owned<StreamReader>
): AsyncSequence<uint8[]> {
    let complete = false;
    try {
        while (true) {
            const chunk = await reader.read();
            if (chunk === null) {
                complete = true;
                return;
            }
            yield move(chunk);
        }
    } finally {
        if (!complete) {
            closeNative(port);
        }
    }
}
