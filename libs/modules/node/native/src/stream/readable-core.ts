import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";

import { Completion } from "./completion";
import { ReadableSource, StreamCompletion } from "./contracts";
import { ReadableEndpoint } from "./endpoint";
import { busyReadMessage, chooseError, destroyedMessage, isPrematureClose, prematureCloseMessage } from "./state";

class ReadState {
    busy: boolean;
    closed: boolean;
    eof: boolean;
    errorText: string | null;
    disturbed: boolean;

    constructor() {
        this.busy = false;
        this.closed = false;
        this.eof = false;
        this.errorText = null;
        this.disturbed = false;
    }

    begin(this: mut<ReadState>): boolean {
        if (this.busy) {
            throw new Error(busyReadMessage());
        }
        if (this.errorText !== null) {
            let text = this.errorText.clone();
            if (this.closed && isPrematureClose(text)) {
                text = destroyedMessage();
            }
            throw new Error(move(text));
        }
        if (this.eof) {
            this.disturbed = true;
            return false;
        }
        this.busy = true;
        this.disturbed = true;
        return true;
    }
}

export class ReadableCore implements ReadableSource, StreamCompletion, Clone {
    private readonly state: Rc<Mutex<ReadState>>;
    private readonly endpoint: Rc<ReadableEndpoint>;
    private readonly completion: Completion;

    constructor(source: owned<ReadableSource>, completion: Completion) {
        this.state = new Rc<Mutex<ReadState>>(new Mutex<ReadState>(new ReadState()));
        this.endpoint = new Rc<ReadableEndpoint>(new ReadableEndpoint(move(source)));
        this.completion = completion.clone();
    }

    async read(): Task<uint8[] | null> {
        const state = this.state.clone();
        const endpoint = this.endpoint.clone();
        const completion = this.completion.clone();
        {
            let guard = state.value.lock();
            if (!guard.value.begin()) {
                return null;
            }
        }
        let result: uint8[] | null = null;
        let eof = false;
        let failureText: string | null = null;
        try {
            result = await endpoint.value.read();
            {
                let guard = state.value.lock();
                if (guard.value.errorText !== null) {
                    failureText = guard.value.errorText.clone();
                } else if (result === null) {
                    guard.value.eof = true;
                    eof = true;
                }
            }
        } catch (error) {
            const message = error.message;
            let chosen = message;
            {
                let guard = state.value.lock();
                chosen = chooseError(guard.value.errorText, message);
                guard.value.errorText = chosen.clone();
            }
            failureText = chosen;
        } finally {
            {
                let guard = state.value.lock();
                guard.value.busy = false;
            }
        }
        if (failureText !== null) {
            completion.fail(failureText);
            throw new Error(move(failureText));
        }
        if (eof) {
            completion.completeRead();
            return null;
        }
        return move(result);
    }

    close(): void {
        const state = this.state.clone();
        const endpoint = this.endpoint.clone();
        const completion = this.completion.clone();
        let errorText: string | null = null;
        {
            let guard = state.value.lock();
            if (guard.value.closed) {
                return;
            }
            guard.value.closed = true;
            guard.value.disturbed = true;
            if (guard.value.errorText === null && !guard.value.eof) {
                guard.value.errorText = prematureCloseMessage();
            }
            if (guard.value.errorText !== null) {
                errorText = guard.value.errorText.clone();
            }
        }
        if (errorText !== null) {
            completion.fail(errorText);
        }
        try {
            endpoint.value.close();
        } catch (error) {
            const message = error.message;
            let chosen = message;
            {
                let guard = state.value.lock();
                chosen = chooseError(guard.value.errorText, message);
                guard.value.errorText = chosen.clone();
            }
            completion.fail(chosen);
            throw new Error(move(chosen));
        }
    }

    finished(): Task<void> {
        const completion = this.completion.clone();
        return completion.finished();
    }

    isClosed(): boolean {
        const state = this.state.clone();
        let guard = state.value.lock();
        return guard.value.closed;
    }

    disturbed(): boolean {
        const state = this.state.clone();
        let guard = state.value.lock();
        return guard.value.disturbed;
    }
}
