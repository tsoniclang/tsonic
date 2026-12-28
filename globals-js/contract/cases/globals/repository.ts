import { Copyable } from "lang:capabilities";

// A generic class with rules that are functions: a bound of two parts, a map of values, a change through a function, and copies of what is found.
import { console } from "js:globals";

interface Entity { id(): int32; }

class User implements Entity, Copyable {
    private readonly number: int32;
    name: string;
    constructor(number: int32, name: string) { this.number = number; this.name = name; }
    id(): int32 { return this.number; }
}

class Repository<T extends Entity & Copyable> {
    private rows: Map<int32, T>;
    private checks: Check<T>[];
    constructor(checks: owned<Check<T>[]>) { this.rows = new Map<int32, T>(); this.checks = move(checks); }

    save(this: mut<Repository<T>>, row: owned<T>): string | null {
        for (const check of this.checks) {
            if (!check.test(row)) return check.text;
        }
        const id = row.id();
        this.rows.set(id, move(row));
        return null;
    }

    change(this: mut<Repository<T>>, id: int32, edit: (row: mut<T>) => void): boolean {
        if (!this.rows.has(id)) return false;
        edit(this.rows[id]);
        return true;
    }

    where(test: (row: T) => boolean): origins<T[], this> {
        let found: T[] = [];
        for (const { value } of this.rows) if (test(value)) found.add(copy(value));
        return move(found);
    }

    find(id: int32): origins<T | null, this> {
        return this.rows.has(id) ? copy(this.rows[id]) : null;
    }
}

class Check<T> {
    readonly text: string;
    readonly test: origins<(row: T) => boolean, test>;
    constructor(text: string, test: owned<(row: T) => boolean>) { this.text = text; this.test = move(test); }
}

function users(): Repository<User> {
    return new Repository<User>([
        new Check<User>("a name is needed", user => !user.name.isEmpty),
        new Check<User>("the number is wrong", user => user.id() > 0)
    ]);
}

export function main(): void {
    let all = users();
    for (const user of [new User(1, "ann"), new User(0, "zero"), new User(2, ""), new User(3, "cleo")]) {
        console.log(all.save(copy(user)) ?? `saved ${user.name}`);
    }
    console.log(`${all.change(3, user => { user.name = "Cleo"; })} ${all.change(9, user => {})}`);
    for (const user of all.where(user => user.name.characterCount >= 3)) console.log(`${user.id()} ${user.name}`);
    const one = all.find(3);
    console.log(one === null ? "none" : one.name);
}
