import type { OutgoingMessage as NodeOutgoingMessage } from "http";
import { Headers, snapshotOutgoingHeaders, validateHeaderNameStrict, validateHeaderValueText } from "./headers";
import {
    readOutgoingFields,
    setOutgoingHeader,
    appendOutgoingHeader,
    removeOutgoingHeader,
    outgoingHeaderValues,
    addTrailers,
} from "./handles";

export function checkHeaderWritable(message: NodeOutgoingMessage): void {
    if (readOutgoingFields(message).headersSent) {
        throw new Error("ERR_HTTP_HEADERS_SENT: Cannot set headers after they are sent to the client");
    }
}

export function applyHeaderValue(message: NodeOutgoingMessage, name: string, value: string): void {
    validateHeaderNameStrict(name);
    validateHeaderValueText(name, value);
    checkHeaderWritable(message);
    let values: string[] = [];
    values.push(value.clone());
    setOutgoingHeader(message, name, move(values));
}

export function applyHeaderValues(message: NodeOutgoingMessage, name: string, values: string[]): void {
    validateHeaderNameStrict(name);
    for (const value of values) {
        validateHeaderValueText(name, value);
    }
    checkHeaderWritable(message);
    setOutgoingHeader(message, name, values);
}

export function applyAppendHeader(message: NodeOutgoingMessage, name: string, value: string): void {
    validateHeaderNameStrict(name);
    validateHeaderValueText(name, value);
    checkHeaderWritable(message);
    appendOutgoingHeader(message, name, value);
}

export function readHeaderFirst(message: NodeOutgoingMessage, name: string): string | null {
    validateHeaderNameStrict(name);
    const values = outgoingHeaderValues(message, name);
    if (values.len() === 0) {
        return null;
    }
    return values[0];
}

export function readHeaderValues(message: NodeOutgoingMessage, name: string): string[] {
    validateHeaderNameStrict(name);
    return outgoingHeaderValues(message, name);
}

export function removeHeaderValue(message: NodeOutgoingMessage, name: string): void {
    validateHeaderNameStrict(name);
    checkHeaderWritable(message);
    removeOutgoingHeader(message, name);
}

export function applyTrailers(message: NodeOutgoingMessage, headers: Headers): void {
    const snapshot = snapshotOutgoingHeaders(headers);
    const { names, values } = move(snapshot);
    addTrailers(message, names, values);
}
