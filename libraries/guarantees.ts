import { Assembly } from "./packages/assemblies";
import { Fact, Item } from "./links";

export function operation(item: mut<Item>, source: Assembly, risky: boolean): void {
    item.whole("thread", "program");
    item.whole("fails", "yes");
    item.whole("reenters", "yes");
    const owner = item.link.owner;
    const unsafe = source.attrs.has(item.link.method * 32, "System.Runtime.CompilerServices.RequiresUnsafeAttribute");
    if (source.framework && !unsafe && !risky && !owner.contains("Unsafe") && !owner.contains("Marshal") &&
        !owner.contains("Memory") && !owner.contains("Pointer") && !owner.contains("InteropServices")) {
        item.whole("requires", "nothing");
    } else {
        const message = item.id + " requires safe memory access during the call, for retained inputs and on later uses of returned objects.";
        item.facts.add(new Fact("whole", 0, "requires", "text", message));
    }
    if (item.link.instance) { item.facts.add(new Fact("receiver", 0, "escapes", "no", "")); }
}
