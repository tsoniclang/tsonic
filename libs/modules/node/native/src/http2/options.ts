export class Settings {
    headerTableSize: uint32 | null;
    enablePush: boolean | null;
    maxConcurrentStreams: uint32 | null;
    initialWindowSize: uint32 | null;
    maxFrameSize: uint32 | null;
    maxHeaderListSize: uint32 | null;

    constructor() {
        this.headerTableSize = null;
        this.enablePush = null;
        this.maxConcurrentStreams = null;
        this.initialWindowSize = null;
        this.maxFrameSize = null;
        this.maxHeaderListSize = null;
    }
}

export class ServerOptions {
    settings: Settings | null;
    peerMaxConcurrentStreams: uint32 | null;

    constructor() {
        this.settings = null;
        this.peerMaxConcurrentStreams = null;
    }
}

export class ClientSessionOptions {
    settings: Settings | null;
    peerMaxConcurrentStreams: uint32 | null;

    constructor() {
        this.settings = null;
        this.peerMaxConcurrentStreams = null;
    }
}

export class ClientSessionRequestOptions {
    endStream: boolean | null;
    exclusive: boolean | null;
    waitForTrailers: boolean | null;
    timeout: uint32 | null;

    constructor() {
        this.endStream = null;
        this.exclusive = null;
        this.waitForTrailers = null;
        this.timeout = null;
    }
}

export type SettingsSnapshot = {
    headerTableSize: uint32 | null;
    enablePush: boolean | null;
    maxConcurrentStreams: uint32 | null;
    initialWindowSize: uint32 | null;
    maxFrameSize: uint32 | null;
    maxHeaderListSize: uint32 | null;
};

export function settingsOf(input: SettingsSnapshot): Settings {
    let settings = new Settings();
    settings.headerTableSize = input.headerTableSize;
    settings.enablePush = input.enablePush;
    settings.maxConcurrentStreams = input.maxConcurrentStreams;
    settings.initialWindowSize = input.initialWindowSize;
    settings.maxFrameSize = input.maxFrameSize;
    settings.maxHeaderListSize = input.maxHeaderListSize;
    return move(settings);
}

export function snapshot(settings: Settings | null): SettingsSnapshot | null {
    if (settings === null) {
        return null;
    }
    return {
        headerTableSize: settings.headerTableSize,
        enablePush: settings.enablePush,
        maxConcurrentStreams: settings.maxConcurrentStreams,
        initialWindowSize: settings.initialWindowSize,
        maxFrameSize: settings.maxFrameSize,
        maxHeaderListSize: settings.maxHeaderListSize,
    };
}

function invalidSetting(name: string): void {
    throw new Error("ERR_HTTP2_INVALID_SETTING_VALUE: Invalid value for setting " + name);
}

function validateSettings(settings: Settings | null): void {
    if (settings === null) {
        return;
    }
    const initialWindowSize = settings.initialWindowSize;
    if (initialWindowSize !== null && initialWindowSize > 2147483647) {
        invalidSetting("initialWindowSize");
    }
    const maxFrameSize = settings.maxFrameSize;
    if (maxFrameSize !== null && (maxFrameSize < 16384 || maxFrameSize > 16777215)) {
        invalidSetting("maxFrameSize");
    }
}

export function validateServerOptions(options: ServerOptions): void {
    validateSettings(options.settings);
}

export function validateClientSessionOptions(options: ClientSessionOptions): void {
    validateSettings(options.settings);
}
