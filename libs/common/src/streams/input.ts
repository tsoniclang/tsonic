// The caller supplies the bytes for each pull and releases them after consumed.
export class CodecInput {
    offset: uint32;
    private length: uint32;
    final: boolean;
    private pending: boolean;
    private ended: boolean;
    private failure: string | null;

    constructor() {
        this.offset = 0;
        this.length = 0;
        this.final = false;
        this.pending = false;
        this.ended = false;
        this.failure = null;
    }

    ready(): boolean {
        const error = this.failure;
        if (error !== null) {
            throw new Error(error);
        }
        return this.pending;
    }

    begin(this: mut<CodecInput>, size: uint32, finish: boolean): void {
        if (this.ready()) {
            throw new Error("Still processing the previous input");
        }
        if (this.ended) {
            if (size === 0) {
                return;
            }
            this.fail("Unexpected bytes after compressed data");
            throw new Error("Unexpected bytes after compressed data");
        }
        this.offset = 0;
        this.length = size;
        this.final = finish;
        this.pending = size > 0 || finish;
    }

    advance(this: mut<CodecInput>, count: uint32): void {
        if (!this.ready() || count > this.length - this.offset) {
            this.fail("Invalid codec input count");
            throw new Error("Invalid codec input count");
        }
        this.offset += count;
    }

    consumed(this: mut<CodecInput>, ended: boolean): void {
        this.pending = false;
        this.ended = this.ended || ended;
    }

    fail(this: mut<CodecInput>, message: string): void {
        if (this.failure === null) {
            this.failure = message;
        }
        this.consumed(true);
    }
}
