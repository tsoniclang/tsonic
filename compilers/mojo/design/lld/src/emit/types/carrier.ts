import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { mut } from "@platform/core";
import { type Carrier } from "@types/rows/carrier";
import type { Type } from "../../tree/type.js";
import type { Link } from "../frame/link.js";

export function carrierType(link: mut<Link>, carrier: Carrier, element: Id<Type>): Id<Type> {
    design();
}
