import {
    Settings,
    ServerOptions,
    ClientSessionOptions,
    ClientSessionRequestOptions
} from "node:http2";
import { stdout } from "node:process";

function require(ok: boolean, label: string): void {
    if (!ok) {
        throw new Error("http2opts: " + label);
    }
}

function checkFrame(value: Settings | null, expected: uint32, label: string): void {
    if (value === null) {
        throw new Error("http2opts: " + label + " settings null");
    }
    require((value.maxFrameSize ?? 0) === expected, label + " maxFrameSize update");
}

function checkDefaults(): void {
    const settings = new Settings();
    require(settings.headerTableSize === null, "Settings.headerTableSize default");
    require(settings.enablePush === null, "Settings.enablePush default");
    require(settings.maxConcurrentStreams === null, "Settings.maxConcurrentStreams default");
    require(settings.initialWindowSize === null, "Settings.initialWindowSize default");
    require(settings.maxFrameSize === null, "Settings.maxFrameSize default");
    require(settings.maxHeaderListSize === null, "Settings.maxHeaderListSize default");
    const server = new ServerOptions();
    require(server.settings === null, "ServerOptions.settings default");
    require(server.peerMaxConcurrentStreams === null, "ServerOptions.peerMaxConcurrentStreams default");
    const client = new ClientSessionOptions();
    require(client.settings === null, "ClientSessionOptions.settings default");
    require(client.peerMaxConcurrentStreams === null, "ClientSessionOptions.peerMaxConcurrentStreams default");
    const request = new ClientSessionRequestOptions();
    require(request.endStream === null, "ClientSessionRequestOptions.endStream default");
    require(request.exclusive === null, "ClientSessionRequestOptions.exclusive default");
    require(request.waitForTrailers === null, "ClientSessionRequestOptions.waitForTrailers default");
    require(request.timeout === null, "ClientSessionRequestOptions.timeout default");
}

export function main(): void {
    checkDefaults();
    let settings = new Settings();
    settings.enablePush = true;
    settings.maxConcurrentStreams = 4294967295;
    settings.maxFrameSize = 16384;
    require((settings.enablePush ?? false), "Settings.enablePush update");
    require((settings.maxConcurrentStreams ?? 0) === 4294967295, "Settings.maxConcurrentStreams update");
    settings.maxFrameSize = 16777215;
    require((settings.maxFrameSize ?? 0) === 16777215, "Settings.maxFrameSize update");
    let server = new ServerOptions();
    server.peerMaxConcurrentStreams = 4294967295;
    let serverSettings = new Settings();
    serverSettings.maxFrameSize = 16384;
    server.settings = move(serverSettings);
    require((server.peerMaxConcurrentStreams ?? 0) === 4294967295, "ServerOptions.peerMaxConcurrentStreams update");
    checkFrame(server.settings, 16384, "ServerOptions");
    let client = new ClientSessionOptions();
    client.peerMaxConcurrentStreams = 4294967295;
    let clientSettings = new Settings();
    clientSettings.maxFrameSize = 16384;
    client.settings = move(clientSettings);
    require((client.peerMaxConcurrentStreams ?? 0) === 4294967295, "ClientSessionOptions.peerMaxConcurrentStreams update");
    checkFrame(client.settings, 16384, "ClientSessionOptions");
    let request = new ClientSessionRequestOptions();
    request.endStream = true;
    request.exclusive = false;
    request.waitForTrailers = true;
    request.timeout = 4294967295;
    require((request.endStream ?? false), "ClientSessionRequestOptions.endStream update");
    require((request.exclusive ?? true) === false, "ClientSessionRequestOptions.exclusive update");
    require((request.waitForTrailers ?? false), "ClientSessionRequestOptions.waitForTrailers update");
    require((request.timeout ?? 0) === 4294967295, "ClientSessionRequestOptions.timeout update");
    stdout().write("http2opts ok\n");
}
