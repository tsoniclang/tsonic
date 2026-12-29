import type { Id } from "@base/identity/id";
import type { ClosureKey } from "@core/storage/key";
import { is, Error, type mut } from "@platform/core";
import { rowCount } from "@platform/list";
import { FunctionItem } from "../../tree/item.js";
import { writeEnvironment } from "./environment.js";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Routine } from "../../tree/routine.js";
import type { Link } from "../frame/link.js";

export function writeClosure(link: mut<Link>, body: SelectedBody, routine: Routine): void {
    const id = body.id;
    if (!is<Id<ClosureKey>>(id)) {
        throw new Error("Expected closure declaration");
    }
    if (rowCount(body.signature.captures) !== 0) {
        writeEnvironment(link, body);
    }
    const name = link.closure(id);
    link.item(new FunctionItem(name, routine));
}
