import { normalizeEncoding } from "./buffer/encoding";

declare class NativeDecoder {
    constructor(encoding: string);
    read(this: mut<NativeDecoder>, data: Slice<uint8>, final: boolean): string;
}

export class StringDecoder {
    private decoder: NativeDecoder;

    constructor() {
        this.decoder = new NativeDecoder("utf8");
    }

    constructor(encoding: string) {
        this.decoder = new NativeDecoder(encoding === "" ? "utf8" : normalizeEncoding(encoding));
    }

    write(this: mut<StringDecoder>, data: Slice<uint8>): string {
        return this.decoder.read(data, false);
    }

    end(this: mut<StringDecoder>): string {
        const empty: uint8[] = [];
        return this.decoder.read(empty, true);
    }

    end(this: mut<StringDecoder>, data: Slice<uint8>): string {
        return this.decoder.read(data, true);
    }
}
