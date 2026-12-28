import type { StringDecoder as NodeStringDecoder } from "string_decoder";

declare function createDecoder(encoding: string): NodeStringDecoder;
declare function decoderWrite(decoder: NodeStringDecoder, data: Slice<uint8>): string;
declare function decoderEnd(decoder: NodeStringDecoder): string;
declare function decoderEndWith(decoder: NodeStringDecoder, data: Slice<uint8>): string;

export class StringDecoder {
    private readonly decoder: NodeStringDecoder;

    constructor() {
        this.decoder = createDecoder("utf8");
    }

    constructor(encoding: string) {
        this.decoder = createDecoder(encoding);
    }

    write(this: mut<StringDecoder>, data: Slice<uint8>): string {
        return decoderWrite(this.decoder, data);
    }

    end(this: mut<StringDecoder>): string {
        return decoderEnd(this.decoder);
    }

    end(this: mut<StringDecoder>, data: Slice<uint8>): string {
        return decoderEndWith(this.decoder, data);
    }
}
