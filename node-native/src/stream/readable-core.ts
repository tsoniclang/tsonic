import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { Completion } from "./completion";
import { ReadableSource, StreamCompletion } from "./contracts";
import { ReadableEndpoint } from "./endpoint";
import {
    busyReadMessage,
    chooseError,
    destroyedMessage,
    isPrematureClose,
    prematureCloseMessage
} from "./state";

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
            let text = copy(this.errorText);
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

export class ReadableCore implements ReadableSource, StreamCompletion, Copyable {
    private readonly state: Shared<Mutex<ReadState>>;
    private readonly endpoint: Shared<ReadableEndpoint>;
    private readonly completion: Completion;

    constructor(source: owned<ReadableSource>, completion: Completion) {
        this.state = new Shared<Mutex<ReadState>>(new Mutex<ReadState>(new ReadState()));
        this.endpoint = new Shared<ReadableEndpoint>(new ReadableEndpoint(move(source)));
        this.completion = copy(completion);
    }

    async read(): Task<uint8[] | null> {
        const state = copy(this.state);
        const endpoint = copy(this.endpoint);
        const completion = copy(this.completion);
        {
            using guard = state.value.lock();
            if (!guard.value.begin()) return null;
        }
        let result: uint8[] | null = null;
        let eof = false;
        let failureText: string | null = null;
        try {
            result = await endpoint.value.read();
            {
                using guard = state.value.lock();
                if (guard.value.errorText !== null) {
                    failureText = copy(guard.value.errorText);
                } else if (result === null) {
                    guard.value.eof = true;
                    eof = true;
                }
            }
        } catch (error) {
            const message = copy(error.message);
            let chosen = message;
            {
                using guard = state.value.lock();
                chosen = chooseError(guard.value.errorText, message);
                guard.value.errorText = copy(chosen);
            }
            failureText = chosen;
        } finally {
            {
                using guard = state.value.lock();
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
        const state = copy(this.state);
        const endpoint = copy(this.endpoint);
        const completion = copy(this.completion);
        let errorText: string | null = null;
        {
            using guard = state.value.lock();
            if (guard.value.closed) {
                return;
            }
            guard.value.closed = true;
            guard.value.disturbed = true;
            if (guard.value.errorText === null && !guard.value.eof) {
                guard.value.errorText = prematureCloseMessage();
            }
            if (guard.value.errorText !== null) {
                errorText = copy(guard.value.errorText);
            }
        }
        if (errorText !== null) {
            completion.fail(errorText);
        }
        try {
            endpoint.value.close();
        } catch (error) {
            const message = copy(error.message);
            let chosen = message;
            {
                using guard = state.value.lock();
                chosen = chooseError(guard.value.errorText, message);
                guard.value.errorText = copy(chosen);
            }
            completion.fail(chosen);
            throw new Error(move(chosen));
        }
    }

    finished(): Task<void> {
        const completion = copy(this.completion);
        return completion.finished();
    }

    isClosed(): boolean {
        const state = copy(this.state);
        using guard = state.value.lock();
        return guard.value.closed;
    }

    disturbed(): boolean {
        const state = copy(this.state);
        using guard = state.value.lock();
        return guard.value.disturbed;
    }
}
