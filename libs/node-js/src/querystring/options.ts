export class ParseOptions {
    maxKeys: uint32 | null;
    decodeURIComponent: boolean | null;

    constructor() {
        this.maxKeys = null;
        this.decodeURIComponent = null;
    }
}

export class StringifyOptions {
    encodeURIComponent: boolean | null;

    constructor() {
        this.encodeURIComponent = null;
    }
}
