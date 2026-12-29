import { design } from "../../design.js";
import { Id } from "@base/identity/id";
import type { InstanceId } from "@core/storage/key";
import { type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { OutputModule } from "../selection/modules.js";
import type { Binding } from "../tree/binding.js";
import type { Tree } from "../tree/tree.js";
import type { Link } from "./frame/link.js";
import type { Source } from "./frame/source.js";

export function functionNote(tree: mut<Tree>, program: Program, id: InstanceId, binding: Id<Binding>): void {
    design();
}

/** [lld] Use the parameter binding of the selected signature and its original declaration site. */
export function inputNote(tree: mut<Tree>, source: Source, position: uint32, binding: Id<Binding>): void {
    design();
}

export function typeNotes(link: mut<Link>, program: Program, module: OutputModule): void {
    design();
}
