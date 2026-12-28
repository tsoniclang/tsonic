import { ImplicitlyCopyable, Plain } from "lang:capabilities";
import type { NativeBuffer, NativeRoom } from "platform:gpu";
import { subview, viewRange } from "platform:gpu";
import { Staging, copyTo, fill, download, downloadInto, writeTo } from "./transfer";

export class Buffer<T extends Plain> implements ImplicitlyCopyable {
    readonly native: NativeBuffer<T>;
    readonly count: uint32;

    constructor(native: NativeBuffer<T>) {
        this.native = native;
        this.count = viewRange<T>(native).count;
    }

    part(start: uint32, count: uint32): Buffer<T> {
        if (start > this.count || count > this.count - start) throw new Error("GPU part exceeds the buffer");
        return new Buffer<T>(subview<T>(this.native, start, count));
    }

    write(values: Slice<T>): void {
        writeTo<T>(viewRange<T>(this.native).home, this.native, values);
    }

    write(values: Staging<T>): void {
        values.issue(this.native);
    }

    fill(value: T): void {
        fill<T>(this.native, value);
    }

    copyTo(other: Buffer<T>): void {
        copyTo<T>(this.native, other.native);
    }

    readInto(values: owned<T[]>): Task<T[]> {
        return downloadInto<T>(this.native, move(values));
    }

    readInto(values: owned<Staging<T>>): Task<Staging<T>> {
        return Staging.receive<T>(this.native, move(values));
    }

    read(): Task<T[]> {
        return download<T>(this.native);
    }
}

export class Room<T extends Plain> implements ImplicitlyCopyable {
    readonly native: NativeRoom<T>;

    constructor(native: NativeRoom<T>) {
        this.native = native;
    }
}
