// A weak owner sees when the last owner ends, also while loans of other things are in use.
import { print } from "./console.js";

class Name { text: string; constructor(text: string) { this.text = text; } }
class Holder { name: Shared<Name>; constructor(name: owned<Shared<Name>>) { this.name = move(name); } }

function first(rows: Name[]): borrow<Name, rows> { return rows[0]; }
function there(weak: Weak<Name>): string { return weak.upgrade() === null ? "gone" : "there"; }

export function main(): void {
    const rows: Name[] = [new Name("one"), new Name("two")];
    const lent = first(rows);
    const owner = new Shared<Name>(new Name("shared"));
    const weak = owner.weak();
    print(`${there(weak)} ${lent.text}`);
    {
        const holder = new Holder(move(owner));
        print(`${there(weak)} ${first(rows).text} ${holder.name.value.text}`);
    }
    print(`${there(weak)} ${lent.text}`);
    let second: Shared<Name> | null = new Shared<Name>(new Name("second"));
    const other = second === null ? null : second.weak();
    print(`${other === null ? "none" : there(other)} ${lent.text}`);
    second = null;
    print(`${other === null ? "none" : there(other)} ${lent.text}`);
    let many: Shared<Name>[] = [new Shared<Name>(new Name("a")), new Shared<Name>(new Name("b"))];
    const last = many[1].weak();
    const popped = many.pop();
    print(`${there(last)} ${lent.text}`);
    many = [];
    print(`${there(last)} ${lent.text} ${popped === null ? "" : popped.value.text}`);
}
