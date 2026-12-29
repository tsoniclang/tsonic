import { Rc } from "../../rc";
import { Address } from "../address";
import {
    Port,
    openSocket,
    closeSocket,
    bindSocket,
    selectPeer,
    sendPacket,
    receivePacket,
    waitPort,
    connectTo,
    writeTo,
    readFrom,
} from "../socket";
import { deadline, cancellable } from "../turns";
import { Request, ResolverState, currentResolver } from "./resolver";
import { Question, addWord } from "./question";
import { Response, decode } from "./response";
import { malformed } from "./reader";
import type { AnyRecord } from "./records";

function samePeer(actual: Address, server: Address): boolean {
    return (
        actual.family === server.family &&
        actual.port === server.port &&
        actual.text === server.text &&
        actual.scope === server.scope
    );
}

async function datagram(server: Address, local: Address | null, question: owned<Rc<Question>>): Task<Response> {
    const socket = openSocket(server.family, true);
    try {
        if (local !== null) {
            bindSocket(socket, local);
        }
        selectPeer(socket, server);
        while (!sendPacket(socket, question.value.bytes, null)) {
            await waitPort(socket, true);
        }
        let data: uint8[] = [];
        data.resize(65535, 0);
        while (true) {
            const packet = receivePacket(socket, data);
            if (packet === null) {
                await waitPort(socket, false);
                continue;
            }
            if (!samePeer(packet.source, server)) {
                continue;
            }
            const reply = decode(data.slice(0, packet.count), question.value);
            if (reply !== null) {
                return move(reply);
            }
        }
    } finally {
        closeSocket(socket);
    }
}

async function exact(socket: Port, length: uint32): Task<uint8[]> {
    let bytes: uint8[] = [];
    bytes.reserve(length);
    while (bytes.len() < length) {
        const part = await readFrom(socket, length - bytes.len());
        if (part === null) {
            throw malformed();
        }
        for (const byte of part) {
            bytes.push(byte);
        }
    }
    return move(bytes);
}

async function stream(server: Address, local: Address | null, question: owned<Rc<Question>>): Task<Response> {
    const socket = openSocket(server.family, false);
    try {
        if (local !== null) {
            bindSocket(socket, local);
        }
        await connectTo(socket, server);
        let frame: uint8[] = [];
        addWord(frame, question.value.bytes.len());
        for (const byte of question.value.bytes) {
            frame.push(byte);
        }
        await writeTo(socket, move(frame));
        const prefix = await exact(socket, 2);
        const length = (uint32(prefix[0]) << 8) | uint32(prefix[1]);
        const body = await exact(socket, length);
        const reply = decode(body, question.value);
        if (reply === null || reply.truncated) {
            throw malformed();
        }
        return move(reply);
    } finally {
        closeSocket(socket);
    }
}

async function exchange(server: Address, local: Address | null, question: owned<Rc<Question>>): Task<Response> {
    const reply = await datagram(server, local, question.clone());
    if (reply.truncated) {
        return await stream(server, local, move(question));
    }
    return move(reply);
}

async function query(request: owned<Request>, name: string, kind: uint32): Task<AnyRecord[]> {
    for (let round: uint32 = 0; round < request.tries; round += 1) {
        for (let i: uint32 = 0; i < request.servers.value.len(); i += 1) {
            const server = request.servers.value[i];
            const local = server.family === 4 ? request.local4 : request.local6;
            const last = round + 1 === request.tries && i + 1 === request.servers.value.len();
            const question = new Rc<Question>(new Question(name, kind));
            let response: Response | null = null;
            try {
                const work = exchange(server, local, move(question));
                response = await deadline<Response>(move(work), request.timeout);
            } catch (error) {
                if (last) {
                    throw move(error);
                }
                continue;
            }
            if (response === null) {
                if (last) {
                    throw new Error("ETIMEOUT: DNS request timed out");
                }
                continue;
            }
            if ((response.status === 2 || response.status === 5) && !last) {
                continue;
            }
            return response.take();
        }
    }
    throw new Error("ECONNREFUSED: No DNS server available");
}

export function resolve(resolver: ResolverState | null, name: string, kind: uint32): Task<AnyRecord[]> {
    const request = resolver === null ? currentResolver().begin() : resolver.begin();
    const changed = request.group.changed.clone();
    const closed = request.group.closed.clone();
    return cancellable<AnyRecord[]>(
        query(move(request), name, kind),
        move(changed),
        move(closed),
        "ECANCELLED: DNS query cancelled",
    );
}
