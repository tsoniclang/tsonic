import type { InstanceId } from "@core/storage/key";
import type { Layout } from "../layout/layout.js";
import { Start } from "../tree/item.js";

export function startModule(main: InstanceId, layout: Layout): Start {
    const entry = layout.selection.driver.start ?? main;
    const item = layout.routines.at(entry);
    const body = layout.selection.bodies.instance(entry);
    return new Start(item.scope(), item.name, layout.selection.failures.body(body));
}
