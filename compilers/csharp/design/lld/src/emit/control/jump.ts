import { design } from "../../../design.js";
import { type Destination } from "@core/bodies/release";
import type { Routine } from "../../tree/routine.js";

export function jump(to: Destination, routine: mut<Routine>): void {
    design();
}
