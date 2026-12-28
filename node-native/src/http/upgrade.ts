import { Connection } from "common:network/connection";
import { Socket } from "../net";
import { SocketHandle, Wire } from "../net/socket";
import { Duplex } from "../stream";

export function asDuplex(socket: SocketHandle): Duplex {
    return new Duplex(new Socket(copy(socket)), new Socket(copy(socket)));
}

export function upgraded(wire: owned<Connection>): Duplex {
    const state = new Shared<Wire>(new Wire(move(wire), null, true, false));
    state.value.online.store(true);
    return asDuplex(new SocketHandle(move(state)));
}
