import { detach, Ticket } from "platform:events/registry";
export {
    stdinIsRaw, setStdinRawMode, endProgram, eventOwner, endingListener, failureListener, warningListener,
    streamListener, prepareSignal, signalListener, nextSignal, waitSignal, dispatchSignal, reportStream,
    privateKey, privateListener, dispatchPrivate, endPrivate, Owner, Ticket
} from "platform:events/registry";

export function removal(ticket: owned<Ticket>): () => void {
    return move((): void => { detach(ticket); });
}
