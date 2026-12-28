import { TextDecoder as Standard, TextDecoderOptions, TextDecodeOptions } from "../text/codecs";
import { encodingOf } from "../text/label";
import { common } from "../intl/icu";
import { converter, convert } from "./decoder";
import type { LegacyDecoder } from "./decoder";
import { legacyLabel } from "./labels";

type Decoder = Standard | LegacyDecoder;

function prepare(name: string, fatal: boolean, ignoreBOM: boolean): Decoder {
    if (encodingOf(name) !== null) {
        let options = new TextDecoderOptions();
        options.fatal = fatal;
        options.ignoreBOM = ignoreBOM;
        return new Standard(name, options);
    }
    return converter(common(), name, fatal);
}

export class TextDecoder {
    private decoder: Decoder;
    readonly encoding: string;
    readonly fatal: boolean;
    readonly ignoreBOM: boolean;

    constructor(label: string | null, fatal: boolean | null, ignoreBOM: boolean | null) {
        const supplied = label ?? "utf-8";
        const name = encodingOf(supplied) ?? legacyLabel(supplied);
        this.encoding = name;
        this.fatal = fatal ?? false;
        this.ignoreBOM = ignoreBOM ?? false;
        this.decoder = prepare(name, this.fatal, this.ignoreBOM);
    }

    decode(this: mut<TextDecoder>): string {
        const empty: uint8[] = [];
        return this.decode(empty, false);
    }

    decode(this: mut<TextDecoder>, data: Slice<uint8>): string {
        return this.decode(data, false);
    }

    decode(this: mut<TextDecoder>, data: Slice<uint8>, stream: boolean): string {
        if (is<Standard>(this.decoder)) {
            let options = new TextDecodeOptions();
            options.stream = stream;
            try {
                return this.decoder.decode(data, options);
            } catch (error) {
                if (!error.message.startsWith("ERR_ENCODING_INVALID:")) throw move(error);
                throw new Error("ERR_ENCODING_INVALID_ENCODED_DATA: The encoded data was not valid");
            }
        }
        return convert(this.decoder, data, stream);
    }
}
