import { NativeBuffer, NativeRoom, countOf, download, downloadInto, part, write } from "./memory";
import { Staging, stageWrite, stageRead, copyTo, fill } from "./transfer";

export class Buffer<T extends Plain> implements ImplicitlyCopyable {
    readonly native: NativeBuffer<T>;
    readonly count: uint32;

    constructor(native: NativeBuffer<T>) {
        this.native = native;
        this.count = countOf<T>(native);
    }

    part(start: uint32, count: uint32): Buffer<T> {
        return new Buffer<T>(part<T>(this.native, start, count));
    }

    write(values: Slice<T>): void {
        write<T>(this.native, values);
    }

    write(values: Staging<T>): void {
        stageWrite<T>(this.native, values);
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
        return stageRead<T>(this.native, move(values));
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
