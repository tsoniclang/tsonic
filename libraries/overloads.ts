import { Assembly } from "./packages/assemblies";
import { Signature } from "./metadata/signatures";
import { Item } from "./links";
import { Omission } from "./reasons";
import { methodItem, optional, variadic, packed } from "./signatures";

export class Group {
    items: Item[];
    omissions: Omission[];
    private keys: Map<string, uint32>;
    constructor() {
        this.keys = new Map<string, uint32>();
        this.items = [];
        this.omissions = [];
    }

    add(this: mut<Group>, item: owned<Item>): void {
        const old = this.keys.get(item.key);
        if (old !== null) {
            const reason = "Overloads collapse to " + item.key + " from " + this.items[old].link.signature + " and " + item.link.signature;
            if (this.items[old].rank <= item.rank) { item.reason = reason; }
            if (this.items[old].rank >= item.rank) { this.items[old].reason = reason; }
            if (this.items[old].rank < item.rank) {
                this.items.add(move(item));
                return;
            }
        }
        this.keys.set(item.key, this.items.count);
        this.items.add(move(item));
    }

    read(this: mut<Group>, source: Assembly, owner: string, method: uint32): void {
        const name = source.doc.text(6, method, 3);
        try {
            const sig = new Signature(source.doc, method);
            const count = optional(source, method, sig.inputs.count);
            for (let n: uint32 = 0; n <= count; n += 1) { this.add(methodItem(source, owner, method, sig, n)); }
            if (variadic(source, method, sig)) {
                for (let n: uint32 = 0; n <= 9; n += 1) { this.add(packed(source, owner, method, sig, n)); }
            }
        } catch (error) {
            const id = source.id + "::" + owner;
            this.omissions.add(new Omission(`${id}::${name}#${method}`, id, name, error.message));
        }
    }
}
