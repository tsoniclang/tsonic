import { next, code as textCode, Position, end as textEnd, slice, start } from "common:text";
// The root at the front of a Windows path: a drive, a share of a server or a device.

export class Root {
    // "C:", "\\server\share", "\\." or "\\?", and empty for a path without one.
    readonly device: string;
    // Where the rest of the path begins.
    readonly end: Position;
    readonly absolute: boolean;

    constructor(device: string, end: Position, absolute: boolean) {
        this.device = device;
        this.end = end;
        this.absolute = absolute;
    }
}

// The two names of a path that begins with two separators, such as "\\server\share\file".
export class Share {
    readonly server: string;
    readonly name: string;
    readonly end: Position;

    constructor(server: string, name: string, end: Position) {
        this.server = server;
        this.name = name;
        this.end = end;
    }
}

export function isSeparator(code: uint32 | null): boolean {
    const found = code ?? 0;
    return found === char("/").code || found === char("\\").code;
}

export function isDriveLetter(code: uint32 | null): boolean {
    const found = code ?? 0;
    return (found >= char("A").code && found <= char("Z").code) || (found >= char("a").code && found <= char("z").code);
}

// The place behind the first character, or the end.
export function after(path: string, place: Position): Position {
    return path.next(place) ?? path.textEnd();
}

export function startsWithDrive(path: string): boolean {
    return (
        isDriveLetter(path.textCode(path.start())) && (path.textCode(after(path, path.start())) ?? 0) === char(":").code
    );
}

export function shareOf(path: string): Share | null {
    if (!isSeparator(path.textCode(path.start())) || !isSeparator(path.textCode(after(path, path.start())))) {
        return null;
    }
    const server = after(path, after(path, path.start()));
    const behindServer = skip(path, server, false);
    if (behindServer.compare(path.textEnd()) === 0 || behindServer.compare(server) === 0) {
        return null;
    }
    const name = skip(path, behindServer, true);
    if (name.compare(path.textEnd()) === 0) {
        return null;
    }
    const end = skip(path, name, false);
    return new Share(path.slice(server, behindServer), path.slice(name, end), end);
}

export function rootOf(path: string): Root {
    const first = path.textCode(path.start());
    const second = after(path, path.start());
    if (second.compare(path.textEnd()) === 0) {
        const single = isSeparator(first);
        return new Root("", single ? path.textEnd() : path.start(), single);
    }
    if (isSeparator(first)) {
        if (!isSeparator(path.textCode(second))) {
            return new Root("", second, true);
        }
        const share = shareOf(path);
        if (share === null) {
            return new Root("", second, true);
        }
        if (share.server !== "." && share.server !== "?") {
            return new Root("\\\\" + share.server + "\\" + share.name, share.end, true);
        }
        // Behind "\\.\".
        const device = after(path, after(path, after(path, second)));
        return new Root("\\\\" + share.server, device, true);
    }
    if (!startsWithDrive(path)) {
        return new Root("", path.start(), false);
    }
    const rest = after(path, second);
    const device = path.slice(path.start(), rest);
    if (isSeparator(path.textCode(rest))) {
        return new Root(device, after(path, rest), true);
    }
    return new Root(device, rest, false);
}

// The place of the first character from `place` on that is a separator, or with `separators` that is none.
function skip(path: string, place: Position, separators: boolean): Position {
    let at = place;
    while (at.compare(path.textEnd()) !== 0 && isSeparator(path.textCode(at)) === separators) {
        at = after(path, at);
    }
    return at;
}
