import { design } from "../../../design.js";
import type { Binding, SelectedBody } from "@program/targets/control/bodies";
import type { BindingRef } from "@core/bodies/structure";
import type { List } from "@platform/list";
import type { Layout } from "../../layout/layout.js";
import type { Type } from "../../tree/type.js";
import type { Routine } from "../../tree/routine.js";

/** [lld] Read the binding by its own body reference. No numbering relationship to a native local is assumed. */
export function binding(body: SelectedBody, id: BindingRef): borrow<Binding, body> {
    design();
}

/** [lld] Choose a CLR list, private array or borrowed range from storage.list and requiresBacking. A null answer keeps the standard representation. */
export function listHome(layout: Layout, binding: Binding, type: Type): Type {
    design();
}

/** [lld] Native local, parameter, retained owner or cell at each binding. */
export class Homes {
    /** [lld] Native variable index per selected binding position. No proof positions enter this table. */
    readonly variables: uint32[];
    /** [lld] Physical obligations for the single cleanup projection. */
    readonly releases: List<BindingRef>;

    /** [lld] Reserve names and representations in SelectedBody.bindings order. Read actual storage and support requirements, including captured and suspended places. */
    constructor(body: SelectedBody, layout: mut<Layout>, routine: mut<Routine>) {
        design();
    }

    /** [lld] Native variable index for the selected binding. */
    local(id: BindingRef): uint32 {
        design();
    }
}

/** [lld] Include only CLR representations with physical storage obligations, such as leased buffers. Empty for collector-only storage. Logical ends stay in either case. */
export function retained(homes: Homes): borrow<List<BindingRef>, homes> {
    design();
}
