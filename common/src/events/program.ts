import { slot } from "platform:loop";
import { Owner } from "./registry";

function create(): Owner { return new Owner(); }

export function eventOwner(): Owner {
    const state = slot<Owner>(create);
    return copy(state.value);
}
