type Producer<T> = () => T;
type Action = Producer<void>;
function apply(f: mut<Action>): void { f(); }
export function run(n: int32): int32 {
    let total = n;
    let add: Action = () => { total += 3; };
    apply(add);
    return total;
}