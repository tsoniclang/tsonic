import type { ICU } from "../intl/icu";

export declare class LegacyDecoder implements ImplicitlyCopyable {
}

export declare function converter(uc: ICU, label: string, fatal: boolean): LegacyDecoder;
export declare function convert(converter: LegacyDecoder, data: Slice<uint8>, stream: boolean): string;
