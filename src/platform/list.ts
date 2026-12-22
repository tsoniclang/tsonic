import { invalidRange, isUint32, type mut, type uint32 } from "./core.js";

class List<in out Value> {
    readonly #values: Value[] = [];

    private constructor() {}

    static createList<Value>(): List<Value> {
        return new List<Value>();
    }

    static rowCount<Value>(rows: List<Value>): uint32 {
        return rows.#values.length;
    }

    static appendRow<Value>(rows: mut<List<Value>>, item: Value): void {
        if (rows.#values.length === 0xffff_ffff) invalidRange("No admitted row remaining");
        if (item === undefined) invalidRange("Missing row");
        rows.#values.push(item);
    }

    static replaceRow<Value>(rows: mut<List<Value>>, position: uint32, item: Value): void {
        if (!isUint32(position) || position >= rows.#values.length) invalidRange("Invalid list position");
        if (item === undefined) invalidRange("Missing row");
        rows.#values[position] = item;
    }

    static exchangeRow<Value>(rows: mut<List<Value>>, position: uint32, item: Value): Value {
        const previous = rowAt(rows, position);
        if (item === undefined) invalidRange("Missing row");
        rows.#values[position] = item;
        return previous;
    }

    static swapRows<Value>(rows: mut<List<Value>>, first: uint32, second: uint32): void {
        const left = rowAt(rows, first);
        const right = rowAt(rows, second);
        rows.#values[first] = right;
        rows.#values[second] = left;
    }

    static popRow<Value>(rows: mut<List<Value>>): Value {
        if (rows.#values.length === 0) invalidRange("Empty list");
        const value = rows.#values.pop();
        if (value === undefined) throw new Error("Missing admitted item");
        return value;
    }

    static rowAt<Value>(rows: List<Value>, position: uint32): Value {
        if (!isUint32(position) || position >= rows.#values.length) invalidRange("Invalid list position");
        const value = rows.#values[position];
        if (value === undefined) throw new Error("Missing admitted item");
        return value;
    }

    static editRow<Value>(rows: mut<List<Value>>, position: uint32): mut<Value> {
        return rowAt(rows, position);
    }
}

export type { List };
export const createList = List.createList;
export const rowCount = List.rowCount;
export const appendRow = List.appendRow;
export const replaceRow = List.replaceRow;
export const exchangeRow = List.exchangeRow;
export const swapRows = List.swapRows;
export const popRow = List.popRow;
export const rowAt = List.rowAt;
export const editRow = List.editRow;
