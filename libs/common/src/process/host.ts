import type { Endpoint } from "platform:io";
import {
    fileMask as hostFileMask,
    signalSource as hostSignalSource,
    releaseSignal as hostReleaseSignal,
} from "platform:process";

export function fileMask(mask: uint32 | null): uint32 {
    return hostFileMask(mask);
}

export function signalSource(number: int32, nativeCode: (error: Error) => int32 | null): Endpoint {
    return hostSignalSource(number, nativeCode);
}

export function releaseSignal(number: int32): void {
    hostReleaseSignal(number);
}
