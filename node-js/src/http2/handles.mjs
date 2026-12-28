export { ServerHandle } from "../net/handles.mjs";

function setTimeoutOn(target, milliseconds) {
    target.setTimeout(milliseconds);
}

function destroy(target) {
    if (!target.destroyed) target.destroy();
}

export {
    setTimeoutOn as setServerTimeout,
    setTimeoutOn as setSessionTimeout,
    destroy as destroySession,
    destroy as destroyStream
};
