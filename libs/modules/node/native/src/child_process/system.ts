import { NativeChild, takePipe } from "common:process/launch";
import { NativeStream, pipeStream, NativePort } from "common:stream/port";

export {
    NativeChild,
    NativePlan,
    prepare,
    configure,
    useEnvironment,
    startChild,
    processId,
    status,
    problem,
    killed,
    sendSignal,
    expired,
    childReady,
    waitStatus,
    closeInput,
    outputReady,
    readOutput,
    collect,
    collectSync,
    referenceChild,
} from "common:process/launch";

export function childPipe(child: NativeChild, index: int32): NativeStream | null {
    const endpoint = takePipe(child, index);
    return endpoint === null ? null : pipeStream(endpoint);
}

export function streamFor(child: NativeChild, index: int32): NativeStream {
    return pipeStream(takePipe(child, index));
}

export function endUnread(stream: NativeStream): void {
    new NativePort(stream, true).close();
}
