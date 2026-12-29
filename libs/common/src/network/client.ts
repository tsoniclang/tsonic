import { Connection } from "./connection";
import { Decoder, fieldLimit } from "./framing";
import { Head } from "./headers";

export interface Observer {
    read(): void;
    inform(head: Head): void;
    ended(): void;
}

export interface Upload {
    check(final: boolean): void;
}

export class Received {
    readonly head: Head;
    readonly decoder: Decoder;

    constructor(head: owned<Head>, decoder: owned<Decoder>) {
        this.head = move(head);
        this.decoder = move(decoder);
    }
}

export async function readResponse(
    connection: owned<Connection>,
    method: string,
    observer: owned<Observer | null>,
    upload: owned<Upload | null>,
): Task<Received> {
    let decoder = new Decoder(true, method, fieldLimit);
    try {
        while (true) {
            const head = decoder.head();
            if (head !== null) {
                if (decoder.informational()) {
                    if (observer !== null) {
                        observer.inform(head);
                    }
                    continue;
                }
                if (upload !== null) {
                    upload.check(true);
                }
                return new Received(move(head), move(decoder));
            }
            const bytes = await connection.read(16384);
            if (bytes === null) {
                if (observer !== null) {
                    observer.ended();
                }
                decoder.end();
            } else {
                if (observer !== null) {
                    observer.read();
                }
                decoder.put(move(bytes));
            }
        }
    } catch (error) {
        if (upload !== null) {
            upload.check(false);
        }
        throw move(error);
    }
}
