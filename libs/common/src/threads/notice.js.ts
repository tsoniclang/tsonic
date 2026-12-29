import { Send } from "lang:capabilities";
import { once } from "lang:ownership";
import { submit } from "platform:threads";
import type { Posted } from "../executor/posts";
import { posted } from "../executor/loop";
export { Condvar as Gate } from "../mutex";

type Job = once<() => void> & Send;

export function open(): Posted {
    return posted();
}

// A reached submission is unsupported. Importing threads is still valid.
export async function dispatch(run: owned<Job>): Task<void> {
    submit(move(run));
}
