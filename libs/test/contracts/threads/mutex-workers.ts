import { Mutex } from "common:mutex";
import { scope } from "common:threads";
class Account {
    count: uint32;
    amount: uint32;
    constructor() {
        this.count = 0;
        this.amount = 0;
    }
}

function deposit(account: Mutex<Account>, amount: uint32): void {
    for (let i: uint32 = 0; i < 1000; i += 1) {
        let held = account.lock();
        held.value.count += 1;
        held.value.amount += amount;
    }
}

export function main(): void {
    const account = new Mutex<Account>(new Account());
    scope(group => {
        group.spawn(() => deposit(account, 1));
        group.spawn(() => deposit(account, 3));
        group.spawn(() => deposit(account, 7));
        group.spawn(() => deposit(account, 11));
    });
    let held = account.lock();
    if (held.value.count !== 4000 || held.value.amount !== 22000) {
        throw new Error("lost deposit");
    }
}
