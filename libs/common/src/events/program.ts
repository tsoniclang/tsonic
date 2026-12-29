import { slot } from "../threads/slot";
import { executor } from "platform:loop";
import { Owner } from "./registry";

function create(): Owner {
    return new Owner();
}

function owner(): Owner {
    const state = slot<Owner>(executor, create);
    return state.value.clone();
}

export function eventOwner(): Owner {
    return owner();
}

export function offer(error: owned<Error>, task: boolean): void {
    owner().offer(move(error), task);
}
