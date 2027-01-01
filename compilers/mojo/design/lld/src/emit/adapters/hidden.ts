import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import { type mut } from "@platform/core";
import { type Statement } from "../../tree/statement.js";
import type { Step } from "../releases/stepped.js";

/** [lld] A host closure with nonempty signature.captures owns exactly one environment. Take its typed record on the selected consuming end, including a record containing loans alone. A zero-capture alternative holds no object. Schedule the block free before enqueueing typed capture or object steps so that it runs last. */
export function hidden(step: mut<Step>): IdList<Statement> {
    design();
}
