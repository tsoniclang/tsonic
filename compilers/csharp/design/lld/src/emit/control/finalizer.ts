import { design } from "../../../design.js";
import { type ClosingId, type RouteId, type WaitingId } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import type { Routine } from "../../tree/routine.js";
import { Passage } from "../../tree/statement.js";

export function binding(code: Verified, id: WaitingId, closing: ClosingId | null): Passage {
    design();
}

export function depart(code: Verified, route: RouteId, leaving: boolean, routine: mut<Routine>): void {
    design();
}
