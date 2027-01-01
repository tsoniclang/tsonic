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
class Endpoint {
    readonly account: borrow<Account, account>;
    constructor(account: Account) {
        this.account = account;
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
    const plain = new Account(["d"]);
    const lent = new Rc<Endpoint>(new Endpoint(plain));
    if (second.names.len() !== 2 || held === null || held.names[1] !== "c" || lent.account.names[0] !== "d") {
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
