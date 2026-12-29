import { CodecInput } from "../streams/input";

export function corrupt(reason: string): never {
    throw new Error("Z_DATA_ERROR: " + reason);
}

export class Input {
    private data: uint8[];
    private cursor: CodecInput;
    private bits: uint32;
    private width: uint32;

    constructor() {
        this.data = [];
        this.cursor = new CodecInput();
        this.bits = 0;
        this.width = 0;
    }

    begin(this: mut<Input>, data: owned<uint8[]>, final: boolean): void {
        this.cursor.begin(data.len(), final);
        this.data = move(data);
    }

    ready(): boolean {
        return this.cursor.ready();
    }
    final(): boolean {
        return this.cursor.final;
    }
    left(): uint32 {
        return this.data.len() - this.cursor.offset;
    }
    peek(): uint8 {
        return this.data[this.cursor.offset];
    }
    at(ahead: uint32): uint8 {
        return this.data[this.cursor.offset + ahead];
    }

    byte(this: mut<Input>): uint8 {
        const value = this.peek();
        this.cursor.advance(1);
        return value;
    }

    // DEFLATE fields need at most sixteen bits. Never prefetch past a field.
    read(this: mut<Input>, count: uint32): uint32 | null {
        while (this.width < count) {
            if (this.left() === 0) {
                return null;
            }
            const next = this.byte();
            this.bits |= uint32(next) << this.width;
            this.width += 8;
        }
        const mask: uint32 = (uint32(1) << count) - 1;
        const value = this.bits & mask;
        this.bits = this.bits >> count;
        this.width -= count;
        return value;
    }

    align(this: mut<Input>): void {
        this.width = 0;
        this.bits = 0;
    }

    drain(this: mut<Input>, ended: boolean): void {
        this.cursor.consumed(ended);
        this.data = [];
    }

    fail(this: mut<Input>, reason: string): void {
        this.cursor.fail(reason);
        this.data = [];
    }
}
