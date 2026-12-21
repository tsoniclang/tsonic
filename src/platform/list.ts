import { isUint32, type mut, type uint32 } from "./core.js";

export class List<Value> {
    readonly #values: Value[] = [];

    count(): uint32 {
        return this.#values.length;
    }

    append(this: mut<List<Value>>, item: Value): void {
        if (this.count() === 0xffff_ffff) throw new RangeError("No admitted row remaining");
        this.#values.push(item);
    }

    replace(this: mut<List<Value>>, position: uint32, item: Value): void {
        if (!isUint32(position) || position >= this.count()) throw new RangeError("Invalid list position");
        this.#values[position] = item;
    }

    pop(this: mut<List<Value>>): Value {
        if (this.count() === 0) throw new RangeError("Empty list");
        const value = this.#values.pop();
        if (value === undefined) throw new Error("Missing admitted item");
        return value;
    }

    at(position: uint32): Value {
        if (!isUint32(position) || position >= this.count()) throw new RangeError("Invalid list position");
        const value = this.#values[position];
        if (value === undefined) throw new Error("Missing admitted item");
        return value;
    }
}
