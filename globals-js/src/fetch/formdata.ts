// Owns FormData over its native entry handle and form-data parsing.
import { FetchInput } from "./handles";
import type { NativeFormData, NativeBlob } from "./handles";
import type { Blob, File } from "./entities";
import { FormDataEntry } from "./model";

type FormMeta = { name: string, text: string | null, fileName: string | null };

declare function nativeFormDataEmpty(): NativeFormData;
declare function nativeFormDataAppendText(form: NativeFormData, name: string, text: string): void;
declare function nativeFormDataSetText(form: NativeFormData, name: string, text: string): void;
declare function nativeFormDataAppendBytes(form: NativeFormData, name: string, data: Slice<uint8>, fileName: string): void;
declare function nativeFormDataSetBytes(form: NativeFormData, name: string, data: Slice<uint8>, fileName: string): void;
declare function nativeFormDataAppendBlob(form: NativeFormData, name: string, blob: NativeBlob, fileName: string): void;
declare function nativeFormDataSetBlob(form: NativeFormData, name: string, blob: NativeBlob, fileName: string): void;
declare function nativeFormDataDelete(form: NativeFormData, name: string): void;
declare function nativeFormDataEntries(form: NativeFormData): FormMeta[];
declare function nativeFormDataBytesAt(form: NativeFormData, index: uint32): uint8[];
declare function nativeParseFormData(bytes: owned<uint8[]>, contentType: string): Task<NativeFormData>;

export function nativeFormFromPublic(form: FormData): NativeFormData {
    let target = new FetchInput<NativeFormData>();
    form.prepare(target);
    return target.get();
}

function blobOf(value: Blob | File): NativeBlob {
    let target = new FetchInput<NativeBlob>();
    if (is<File>(value)) value.blob().prepare(target);
    else value.prepare(target);
    return target.get();
}

export async function parseFormData(bytes: owned<uint8[]>, contentType: string): Task<FormData> {
    const parsed = await nativeParseFormData(move(bytes), contentType);
    return new FormData(parsed);
}

export class FormData implements Copyable {
    private readonly handle: NativeFormData;

    constructor() { this.handle = nativeFormDataEmpty(); }
    constructor(handle: NativeFormData) { this.handle = handle; }
    prepare(target: mut<FetchInput<NativeFormData>>): void { target.value = this.handle; }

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
        for (let i: uint32 = 0; i < metas.count; i += 1) {
            if (metas[i].name === name) return metas[i].text;
        }
        return null;
    }

    getBytes(name: string): uint8[] | null {
        const metas = nativeFormDataEntries(this.handle);
        for (let i: uint32 = 0; i < metas.count; i += 1) {
            if (metas[i].name === name) {
                if (metas[i].text === null) return nativeFormDataBytesAt(this.handle, i);
                return null;
            }
        }
        return null;
    }

    getAll(name: string): (string | uint8[])[] {
        let result: (string | uint8[])[] = [];
        const metas = nativeFormDataEntries(this.handle);
        for (let i: uint32 = 0; i < metas.count; i += 1) {
            const meta = metas[i];
            if (meta.name !== name) continue;
            if (meta.text !== null) {
                let item: string | uint8[] = meta.text;
                result.add(move(item));
            } else {
                let item: string | uint8[] = nativeFormDataBytesAt(this.handle, i);
                result.add(move(item));
            }
        }
        return move(result);
    }

    has(name: string): boolean {
        for (const meta of nativeFormDataEntries(this.handle)) {
            if (meta.name === name) return true;
        }
        return false;
    }

    delete(this: mut<FormData>, name: string): void {
        nativeFormDataDelete(this.handle, name);
    }

    entries(): FormDataEntry[] {
        let result: FormDataEntry[] = [];
        const metas = nativeFormDataEntries(this.handle);
        for (let i: uint32 = 0; i < metas.count; i += 1) {
            const meta = metas[i];
            if (meta.text !== null) {
                result.add(new FormDataEntry(meta.name, meta.text, null, null));
            } else {
                const bytes = nativeFormDataBytesAt(this.handle, i);
                result.add(new FormDataEntry(meta.name, null, bytes, meta.fileName));
            }
        }
        return move(result);
    }

    count(): uint32 {
        return nativeFormDataEntries(this.handle).count;
    }

    forEach(callback: (entry: FormDataEntry) => void): void {
        for (const entry of this.entries()) callback(entry);
    }
}
