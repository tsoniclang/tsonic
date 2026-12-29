// A weak owner sees when the last owner ends, also while loans of other things are in use.
import { Rc, Weak } from "common:rc";
import { print } from "./console.js";

class Name {
    text: string;
    constructor(text: string) {
        this.text = text;
    }
}
class Holder {
    name: Rc<Name>;
    constructor(name: owned<Rc<Name>>) {
        this.name = move(name);
    }
}

function first(rows: Name[]): borrow<Name, rows> {
    return rows[0];
}
function there(weak: Weak<Name>): string {
    return weak.upgrade() === null ? "gone" : "there";
}

export function main(): void {
    const rows: Name[] = [new Name("one"), new Name("two")];
    const lent = first(rows);
    const owner = new Rc<Name>(new Name("shared"));
    const weak = owner.downgrade();
    print(`${there(weak)} ${lent.text}`);
    {
        const holder = new Holder(move(owner));
        print(`${there(weak)} ${first(rows).text} ${holder.name.value.text}`);
    }
    print(`${there(weak)} ${lent.text}`);
    let second: Rc<Name> | null = new Rc<Name>(new Name("second"));
    const other = second === null ? null : second.downgrade();
    print(`${other === null ? "none" : there(other)} ${lent.text}`);
    second = null;
    print(`${other === null ? "none" : there(other)} ${lent.text}`);
    let many: Rc<Name>[] = [new Rc<Name>(new Name("a")), new Rc<Name>(new Name("b"))];
    const last = many[1].downgrade();
    const popped = many.pop();
    print(`${there(last)} ${lent.text}`);
    many = [];
    print(`${there(last)} ${lent.text} ${popped === null ? "" : popped.value.text}`);
}
