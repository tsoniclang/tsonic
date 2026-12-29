export {
    nativeRequestCreate,
    nativeRequestCreateStream,
    nativeRequestDetails,
    nativeRequestHeaderPairs,
    nativeRequestUsed,
    nativeRequestHasBody,
    nativeRequestClone,
    nativeRequestReplaceHeaders,
    nativeRequestReadAll,
    nativeRequestTakeSequence,
} from "./host.js";

export class HostHeaders {
    constructor(entries) {
        this.entries = entries;
    }
}
