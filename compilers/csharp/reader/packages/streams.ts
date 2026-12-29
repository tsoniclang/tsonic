import { Bytes } from "./bytes";
import { Image } from "./image";

export class Streams {
    private starts: Map<string, uint32>;
    private ends: Map<string, uint32>;
    constructor(b: Bytes) {
        this.starts = new Map<string, uint32>();
        this.ends = new Map<string, uint32>();
        const image = new Image(b);
        const length = b.long(image.start + 12);
        if (length > image.length - 20) {
            throw new Error("Invalid version string");
        }
        const count = b.word(image.start + 18 + length);
        let at = image.start + 20 + length;
        const end = image.start + image.length;
        for (let i: uint32 = 0; i < count; i += 1) {
            if (at > end || end - at < 9) {
                throw new Error("Invalid stream header");
            }
            const offset = b.long(at);
            const size = b.long(at + 4);
            const name = b.text(at + 8, end - at > 40 ? at + 40 : end);
            if (offset > image.length || size > image.length - offset || this.starts.containsKey(name)) {
                throw new Error("Invalid stream " + name);
            }
            this.starts.set(name, image.start + offset);
            this.ends.set(name, image.start + offset + size);
            at += 9 + name.byteCount();
            while (at % 4 !== 0) {
                at += 1;
            }
        }
    }
    start(name: string): uint32 {
        if (!this.starts.containsKey(name)) {
            throw new Error("Missing stream " + name);
        }
        return this.starts.get(name) ?? 0;
    }
    end(name: string): uint32 {
        return this.ends.get(name) ?? 0;
    }
}
