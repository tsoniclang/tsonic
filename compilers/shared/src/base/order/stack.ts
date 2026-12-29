import { invalidRange, type mut } from "../../platform/core.js";
import { editRow, type List, rowCount } from "../../platform/list.js";

export function editLast<Value>(rows: mut<List<Value>>): mut<Value> {
    const count = rowCount(rows);
    if (count === 0) {
        invalidRange("Empty list");
    }
    return editRow(rows, count - 1);
}
