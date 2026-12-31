import type { ClosureId } from "@core/storage/key";
import { captureCount, writeEnvironment } from "./environment.js";
import type { mut } from "@platform/core";
import { FunctionItem } from "../../tree/item.js";
import type { Routine } from "../../tree/routine.js";
import type { Link } from "../frame/link.js";

export function writeClosure(link: mut<Link>, id: ClosureId, routine: Routine | null): void {
    if (captureCount(link, id) !== 0) {
        writeEnvironment(link, id);
    }
    if (routine !== null) {
        const name = link.closure(id);
        link.item(new FunctionItem(name, routine));
    }
}
