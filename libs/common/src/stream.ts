export class Marks {
    private bytes: uint32;
    private objects: uint32;

    constructor() {
        this.bytes = 65536;
        this.objects = 16;
    }

    get(objectMode: boolean): uint32 {
        return objectMode ? this.objects : this.bytes;
    }

    set(this: mut<Marks>, objectMode: boolean, value: uint32): void {
        if (objectMode) {
            this.objects = value;
        } else {
            this.bytes = value;
        }
    }
}

export function advanceWrite(total: uint32, offset: uint32, written: uint32, regular: boolean): uint32 {
    if (offset > total || written > total - offset) {
        throw new Error("Invalid stream write count");
    }
    if (regular && written === 0 && offset < total) {
        throw new Error("File write returned zero bytes");
    }
    return offset + written;
}
