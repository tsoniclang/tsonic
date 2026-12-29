import type { NativeBlob, NativeFormData } from "./host.js";

export interface HostFormMeta {
    name: string;
    text: string | null;
    fileName: string | null;
}

export declare function nativeFormDataEmpty(): NativeFormData;
export declare function nativeFormDataAppendText(form: NativeFormData, name: string, text: string): void;
export declare function nativeFormDataSetText(form: NativeFormData, name: string, text: string): void;
export declare function nativeFormDataAppendBytes(
    form: NativeFormData,
    name: string,
    data: Uint8Array,
    fileName: string,
): void;
export declare function nativeFormDataSetBytes(
    form: NativeFormData,
    name: string,
    data: Uint8Array,
    fileName: string,
): void;
export declare function nativeFormDataAppendBlob(
    form: NativeFormData,
    name: string,
    blob: NativeBlob,
    fileName: string,
): void;
export declare function nativeFormDataSetBlob(
    form: NativeFormData,
    name: string,
    blob: NativeBlob,
    fileName: string,
): void;
export declare function nativeFormDataDelete(form: NativeFormData, name: string): void;
export declare function nativeFormDataEntries(form: NativeFormData): HostFormMeta[];
export declare function nativeFormDataBytesAt(form: NativeFormData, index: number): Uint8Array;
export declare function nativeParseFormData(bytes: Uint8Array, contentType: string): Promise<NativeFormData>;
