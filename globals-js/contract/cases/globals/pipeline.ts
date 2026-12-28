import { Copyable } from "lang:capabilities";

// A list of functions, each of which takes the value and gives the next one, and a value that is made at its first use.
import { console } from "js:globals";

class Pipeline<T> {
    private steps: Step<T>[];
    constructor(steps: owned<Step<T>[]>) { this.steps = move(steps); }

    run(value: owned<T>, trace: mut<string[]>): origins<T, this | value> {
        let current = move(value);
        for (const step of this.steps) {
            current = step.apply(move(current));
            trace.add(step.name);
        }
        return move(current);
    }

    names(): string {
        let names: string[] = [];
        for (const { name } of this.steps) names.add(name);
        return names.join(" | ");
    }
}

class Step<T> {
    readonly name: string;
    readonly apply: (value: owned<T>) => T;
    constructor(name: owned<string>, apply: owned<(value: owned<T>) => T>) { this.name = move(name); this.apply = move(apply); }
}

function replace(from: owned<string>, to: owned<string>): Step<string> {
    return new Step<string>(`${from}->${to}`, move((text: owned<string>): string => text.split(from).join(to)));
}

function slug(): Pipeline<string> {
    return new Pipeline<string>([
        new Step<string>("trim", text => text.trim()),
        new Step<string>("lower", text => text.lower()),
        replace(" ", "-")
    ]);
}

class Lazy<T extends Copyable> {
    private value: T | null;
    private readonly make: () => T;
    constructor(make: owned<() => T>) { this.value = null; this.make = move(make); }
    get(this: mut<Lazy<T>>): borrow<T> {
        if (this.value === null) this.value = this.make();
        return this.value;
    }
}

export function main(): void {
    const steps = slug();
    let trace: string[] = [];
    console.log(steps.run("  Hello Big World ", trace));
    console.log(`${steps.names()} (${trace.count})`);
    const numbers = new Pipeline<int32[]>([
        new Step<int32[]>("add", list => { let own = move(list); own.add(4); return move(own); }),
        new Step<int32[]>("double", list => {
            let own = move(list);
            for (let i: uint32 = 0; i < own.count; i += 1) own[i] *= 2;
            return move(own);
        })
    ]);
    const result = numbers.run([1, 2], trace);
    console.log(`${result[0]} ${result[1]} ${result[2]} ${trace.count}`);
    let greeting = new Lazy<string>(() => { console.log("made"); return "hello"; });
    console.log(greeting.get());
    console.log(greeting.get());
}
