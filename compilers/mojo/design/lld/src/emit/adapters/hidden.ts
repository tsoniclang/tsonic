import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import { type mut } from "@platform/core";
import { type Statement } from "../../tree/statement.js";
import type { Step } from "../releases/stepped.js";

export function hidden(step: mut<Step>): IdList<Statement> {
    design();
}
