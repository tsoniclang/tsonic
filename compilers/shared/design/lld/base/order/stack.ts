import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
export function editLast<Value>(rows: mut<List<Value>>): mut<Value> {
    design();
}
