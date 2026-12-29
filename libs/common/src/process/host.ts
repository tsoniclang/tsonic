import type { Endpoint } from "platform:io";
import {
    fileMask as hostFileMask,
    replaceMask as hostReplaceMask,
    signalSource as hostSignalSource,
    releaseSignal as hostReleaseSignal,
} from "platform:process";

export function fileMask(): uint32 {
    return hostFileMask();
}

export function replaceMask(mask: uint32): uint32 {
    return hostReplaceMask(mask);
}

export function signalSource(number: int32, nativeCode: (error: Error) => int32 | null): Endpoint {
    return hostSignalSource(number, nativeCode);
}

export function releaseSignal(number: int32): void {
    hostReleaseSignal(number);
}
