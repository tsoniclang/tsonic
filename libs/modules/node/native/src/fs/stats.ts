export class Stats {
    readonly size: int64;
    readonly mtimeMs: float64;
    private readonly file: boolean;
    private readonly folder: boolean;
    private readonly link: boolean;

    constructor(size: int64, mtimeMs: float64, file: boolean, folder: boolean, link: boolean) {
        this.size = size;
        this.mtimeMs = mtimeMs;
        this.file = file;
        this.folder = folder;
        this.link = link;
    }

    isFile(): boolean {
        return this.file;
    }
    isDirectory(): boolean {
        return this.folder;
    }
    isSymbolicLink(): boolean {
        return this.link;
    }
}

export class Dirent {
    readonly name: string;
    readonly parentPath: string;
    private readonly file: boolean;
    private readonly folder: boolean;
    private readonly link: boolean;
    private readonly fifo: boolean;
    private readonly socket: boolean;
    private readonly blockDevice: boolean;
    private readonly characterDevice: boolean;

    constructor(
        name: owned<string>,
        parentPath: owned<string>,
        file: boolean,
        folder: boolean,
        link: boolean,
        fifo: boolean,
        socket: boolean,
        blockDevice: boolean,
        characterDevice: boolean,
    ) {
        this.name = name;
        this.parentPath = parentPath;
        this.file = file;
        this.folder = folder;
        this.link = link;
        this.fifo = fifo;
        this.socket = socket;
        this.blockDevice = blockDevice;
        this.characterDevice = characterDevice;
    }

    isFile(): boolean {
        return this.file;
    }
    isDirectory(): boolean {
        return this.folder;
    }
    isSymbolicLink(): boolean {
        return this.link;
    }
    isFIFO(): boolean {
        return this.fifo;
    }
    isSocket(): boolean {
        return this.socket;
    }
    isBlockDevice(): boolean {
        return this.blockDevice;
    }
    isCharacterDevice(): boolean {
        return this.characterDevice;
    }
}

export class WatchEvent {
    readonly eventType: string;
    readonly filename: string | null;

    constructor(eventType: string, filename: string | null) {
        this.eventType = eventType;
        this.filename = filename;
    }
}

export class StatFs {
    readonly type: int64;
    readonly bsize: int64;
    readonly blocks: int64;
    readonly bfree: int64;
    readonly bavail: int64;
    readonly files: int64;
    readonly ffree: int64;

    constructor(type: int64, bsize: int64, blocks: int64, bfree: int64, bavail: int64, files: int64, ffree: int64) {
        this.type = type;
        this.bsize = bsize;
        this.blocks = blocks;
        this.bfree = bfree;
        this.bavail = bavail;
        this.files = files;
        this.ffree = ffree;
    }
}
