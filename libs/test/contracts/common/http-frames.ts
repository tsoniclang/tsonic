import { NativeSession, nativeFeed, nativeOutput, nativeSettings, nativeSubmit } from "common:http2/engine";

export function main(): void {
    const client = new NativeSession(false, 16, 65536);
    const server = new NativeSession(true, 16, 65536);
    const settings: uint32[] = [3, 25];
    const empty: uint32[] = [];
    nativeSubmit(client, settings);
    nativeSubmit(server, empty);
    const request = nativeOutput(client);
    const response = nativeOutput(server);
    if (request.len() !== 39 || response.len() !== 9) {
        throw new Error("preface and settings");
    }
    nativeFeed(server, request.slice(0, 26));
    nativeFeed(server, request.slice(26));
    nativeFeed(client, response);
    const remote = nativeSettings(server, true);
    if (remote[2] !== 25) {
        throw new Error("remote setting");
    }
    const ack = nativeOutput(server);
    if (ack.len() !== 9 || ack[3] !== 4 || ack[4] !== 1) {
        throw new Error("settings acknowledgement");
    }
    nativeFeed(client, ack);
    const local = nativeSettings(client, false);
    if (local[2] !== 25) {
        throw new Error("acknowledged setting");
    }
}
