import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import { type mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Binding } from "../../tree/binding.js";
import type { Link } from "../frame/link.js";

export function writeFieldChoice(link: mut<Link>, type: TypeId, binding: Id<Binding>, name: string): void {
    design();
}
