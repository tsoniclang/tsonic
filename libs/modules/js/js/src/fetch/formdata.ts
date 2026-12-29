import { Clone } from "lang:capabilities";
import {
    HostFormMeta_Object,
    nativeFormDataAppendBlob,
    nativeFormDataAppendBytes,
    nativeFormDataAppendText,
    nativeFormDataBytesAt as jsNativeFormDataBytesAt,
    nativeFormDataDelete,
    nativeFormDataEmpty,
    nativeFormDataEntries as jsNativeFormDataEntries,
    nativeFormDataSetBlob,
    nativeFormDataSetBytes,
    nativeFormDataSetText,
    nativeParseFormData,
} from "./formdata-host.js";
// Owns FormData over its native entry handle and form-data parsing.
import { FetchInput } from "./handles";
import type { NativeFormData, NativeBlob } from "./handles";
import type { Blob, File } from "./entities";
import { FormDataEntry } from "./model";

type FormMeta = { name: string; text: string | null; fileName: string | null };

function nativeFormDataEntries(form: NativeFormData): FormMeta[] {
    return readFormMetaList(jsNativeFormDataEntries(form));
}
function nativeFormDataBytesAt(form: NativeFormData, index: uint32): uint8[] {
    return jsNativeFormDataBytesAt(form, float64(index));
}

export function nativeFormFromPublic(form: FormData): NativeFormData {
    let target = new FetchInput<NativeFormData>();
    form.prepare(target);
    return target.get();
}

function blobOf(value: Blob | File): NativeBlob {
    let target = new FetchInput<NativeBlob>();
    if (is<File>(value)) {
        value.blob().prepare(target);
    } else {
        value.prepare(target);
    }
    return target.get();
}

export async function parseFormData(bytes: owned<uint8[]>, contentType: string): Task<FormData> {
    const parsed = await nativeParseFormData(move(bytes), contentType);
    return new FormData(parsed);
}

export class FormData implements Clone {
    private readonly handle: NativeFormData;

    constructor() {
        this.handle = nativeFormDataEmpty();
    }
    constructor(handle: NativeFormData) {
        this.handle = handle;
    }
    prepare(target: mut<FetchInput<NativeFormData>>): void {
        target.value = this.handle;
    }

    append(this: mut<FormData>, name: string, value: string): void {
        nativeFormDataAppendText(this.handle, name, value);
    }

    append(this: mut<FormData>, name: string, value: Slice<uint8>, fileName: string): void {
        nativeFormDataAppendBytes(this.handle, name, value, fileName);
    }

    append(this: mut<FormData>, name: string, value: Blob): void {
        nativeFormDataAppendBlob(this.handle, name, blobOf(value), "blob");
    }

    append(this: mut<FormData>, name: string, value: Blob, fileName: string): void {
        nativeFormDataAppendBlob(this.handle, name, blobOf(value), fileName);
    }

    append(this: mut<FormData>, name: string, value: File): void {
        nativeFormDataAppendBlob(this.handle, name, blobOf(value), value.name);
    }

    append(this: mut<FormData>, name: string, value: File, fileName: string): void {
        nativeFormDataAppendBlob(this.handle, name, blobOf(value), fileName);
    }

    set(this: mut<FormData>, name: string, value: string): void {
        nativeFormDataSetText(this.handle, name, value);
    }

    set(this: mut<FormData>, name: string, value: Slice<uint8>, fileName: string): void {
        nativeFormDataSetBytes(this.handle, name, value, fileName);
    }

    set(this: mut<FormData>, name: string, value: Blob): void {
        nativeFormDataSetBlob(this.handle, name, blobOf(value), "blob");
    }

    set(this: mut<FormData>, name: string, value: Blob, fileName: string): void {
        nativeFormDataSetBlob(this.handle, name, blobOf(value), fileName);
    }

    set(this: mut<FormData>, name: string, value: File): void {
        nativeFormDataSetBlob(this.handle, name, blobOf(value), value.name);
    }

    set(this: mut<FormData>, name: string, value: File, fileName: string): void {
        nativeFormDataSetBlob(this.handle, name, blobOf(value), fileName);
    }

    get(name: string): string | null {
        const metas = nativeFormDataEntries(this.handle);
        for (let i: uint32 = 0; i < metas.len(); i += 1) {
            if (metas[i].name === name) {
                return metas[i].text;
            }
        }
        return null;
    }

    getBytes(name: string): uint8[] | null {
        const metas = nativeFormDataEntries(this.handle);
        for (let i: uint32 = 0; i < metas.len(); i += 1) {
            if (metas[i].name === name) {
                if (metas[i].text === null) {
                    return nativeFormDataBytesAt(this.handle, i);
                }
                return null;
            }
        }
        return null;
    }

    getAll(name: string): (string | uint8[])[] {
        let result: (string | uint8[])[] = [];
        const metas = nativeFormDataEntries(this.handle);
        for (let i: uint32 = 0; i < metas.len(); i += 1) {
            const meta = metas[i];
            if (meta.name !== name) {
                continue;
            }
            if (meta.text !== null) {
                let item: string | uint8[] = meta.text;
                result.push(move(item));
            } else {
                let item: string | uint8[] = nativeFormDataBytesAt(this.handle, i);
                result.push(move(item));
            }
        }
        return move(result);
    }

    has(name: string): boolean {
        for (const meta of nativeFormDataEntries(this.handle)) {
            if (meta.name === name) {
                return true;
            }
        }
        return false;
    }

    delete(this: mut<FormData>, name: string): void {
        nativeFormDataDelete(this.handle, name);
    }

    entries(): FormDataEntry[] {
        let result: FormDataEntry[] = [];
        const metas = nativeFormDataEntries(this.handle);
        for (let i: uint32 = 0; i < metas.len(); i += 1) {
            const meta = metas[i];
            if (meta.text !== null) {
                result.push(new FormDataEntry(meta.name, meta.text, null, null));
            } else {
                const bytes = nativeFormDataBytesAt(this.handle, i);
                result.push(new FormDataEntry(meta.name, null, bytes, meta.fileName));
            }
        }
        return move(result);
    }

    count(): uint32 {
        return nativeFormDataEntries(this.handle).len();
    }

    forEach(callback: (entry: FormDataEntry) => void): void {
        for (const entry of this.entries()) {
            callback(entry);
        }
    }
}

function readFormMeta(item: HostFormMeta_Object): FormMeta {
    return {
        name: item.name(),
        text: item.text(),
        fileName: item.fileName(),
    };
}

function readFormMetaList(items: HostFormMeta_Object[]): FormMeta[] {
    let result: FormMeta[] = [];
    result.reserve(items.len());
    for (const item of items) {
        result.push(readFormMeta(item));
    }
    return move(result);
}
