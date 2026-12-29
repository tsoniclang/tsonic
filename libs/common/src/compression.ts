import { Mutex } from "./mutex";
import { Rc } from "./rc";
import { Clone } from "lang:capabilities";

import { Codec } from "./compression/codec";
import { defaults } from "./compression/options";

export class Gzip {}
export class Deflate {}
export class Raw {}
export class Brotli {}
export class Zstd {}
export type Format = Gzip | Deflate | Raw | Brotli | Zstd;

function method(format: Format, decompress: boolean): string {
    if (is<Gzip>(format)) {
        return decompress ? "gunzip" : "gzip";
    }
    if (is<Deflate>(format)) {
        return decompress ? "inflate" : "deflate";
    }
    if (is<Raw>(format)) {
        return decompress ? "inflateRaw" : "deflateRaw";
    }
    if (is<Brotli>(format)) {
        return decompress ? "brotliDecompress" : "brotliCompress";
    }
    return decompress ? "zstdDecompress" : "zstdCompress";
}

export class Compression implements Clone {
    private readonly owner: Rc<Mutex<Codec>>;

    constructor(format: Format, decompress: boolean, members: boolean) {
        const codec = new Codec(method(format, decompress), defaults(), null, members, !members);
        this.owner = new Rc<Mutex<Codec>>(new Mutex<Codec>(move(codec)));
    }

    put(bytes: owned<uint8[]>, finish: boolean): void {
        let guard = this.owner.value.lock();
        guard.value.put(move(bytes), finish);
    }

    next(): uint8[] | null {
        let guard = this.owner.value.lock();
        return guard.value.next();
    }
}
