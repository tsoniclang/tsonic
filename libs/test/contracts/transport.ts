import { requirePlain } from "./url/endpoint";

function refused(protocol: string): void {
    try {
        requirePlain(protocol);
    } catch (error) {
        if (error.message !== "ERR_TLS_UNAVAILABLE: TLS is not part of the library") {
            throw move(error);
        }
        return;
    }
    throw new Error("accepted a secure transport");
}

function checks(): boolean {
    requirePlain("http:");
    requirePlain("ws:");
    refused("https:");
    refused("wss:");
    return true;
}

const verified = comptime(checks());
export function main(): void {
    if (!verified || !checks()) {
        throw new Error("transport check");
    }
}
