import type { Symbols } from "./types.js";
import type { Projection } from "../tree/publication.js";
import { converted } from "./native.js";

export function frameParameter(shape: Projection): string {
    return shape.slot.needsFrame ? ", global::System.Action<global::Tsonic.Runtime.Root, bool> admit" : "";
}

export function sequence(symbols: Symbols, lines: mut<string[]>, shape: Projection): void {
    const slot = shape.slot;
    const item = shape.fields[0];
    const view = `${slot.spelling}<${slot.type.item}, ${slot.type.itemPolicy}, ${item.native}>`;
    const value = converted(symbols, item, "item");
    const create = slot.needsFrame ? "" : "static ";
    const capture = item.needsFrame ? "" : "static ";
    const driver = slot.spelling === "PublishedAsyncValues" ? ", admit" : "";
    lines.push(`    internal static ${slot.native} Export(${slot.type.keyword} source${frameParameter(shape)}) =>`);
    lines.push(`        source.Project(${create}input => new ${view}(input, ${capture}item => ${value}${driver}));`);
}
