// The owners and guards of the library lend the value that they hold.
import { Mutex } from "common:mutex";
import { Rc } from "common:rc";

class Account {
    count: uint32;
    readonly names: string[];
    constructor(names: owned<string[]>) {
        this.count = 0;
        this.names = move(names);
    }
}
function deposit(account: Mutex<Account>, amount: uint32): void {
    let held = account.lock();
    held.value.count += amount;
}
function remove(list: Mutex<uint32[]>, at: uint32): void {
    let held = list.lock();
    let i: uint32 = 0;
    while (i < held.value.len()) {
        if (held.value[i] === at) {
            held.value.remove(i);
        } else {
            i += 1;
        }
    }
}
export function main(): void {
    const account = new Mutex<Account>(new Account(["a"]));
    deposit(account, 3);
    deposit(account, 4);
    const list = new Mutex<uint32[]>([1, 2, 1]);
    remove(list, 1);
    const shared = new Rc<Account>(new Account(["b", "c"]));
    const second = shared.clone();
    const weak = shared.downgrade();
    const held = weak.upgrade();
    if (second.value.names.len() !== 2 || held === null || held.value.names[1] !== "c") {
        throw new Error("shared");
    }
    let count: uint32 = 0;
    {
        const guard = account.lock();
        count = guard.value.count;
    }
    const numbers = list.lock();
    if (count !== 7 || numbers.value.len() !== 1) {
        throw new Error("guarded");
    }
}
