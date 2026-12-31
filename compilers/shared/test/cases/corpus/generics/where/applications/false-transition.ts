import { comptime, where } from "lang:comptime";
function canMove(from: string, to: string): boolean {
    if (from === "draft" && to === "sent") { throw new Error("An order cannot go from draft to sent"); }
    return from !== to;
}
class Order<State extends comptime<string>> {
    go<To extends comptime<string> & where<canMove, State, To>>(this: owned<Order<State>>): Order<To> {
        return new Order<To>();
    }
    state(): string { return State; }
}
export function run(): string {
    const draft = new Order<"draft">();
    return move(draft).go<"draft">().state();
}
