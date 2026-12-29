import { Mutex } from "common:mutex";
class Account {
    balance: int64;

    constructor(initial: int64) {
        this.balance = initial;
    }
}

export function open(initial: int64): Mutex<Account> {
    return new Mutex<Account>(new Account(initial));
}

function withdraw(account: mut<Account>, amount: int64): boolean {
    if (amount <= 0 || account.balance < amount) {
        return false;
    }
    account.balance -= amount;
    return true;
}

export function pay(account: Mutex<Account>, amount: int64): boolean {
    let guard = account.lock();
    return withdraw(guard.value, amount);
}

export function available(account: Mutex<Account>): int64 {
    let guard = account.lock();
    return guard.value.balance;
}
