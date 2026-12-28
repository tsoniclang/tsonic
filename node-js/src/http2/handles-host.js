export { ServerHandle } from "../net/handles-host.js";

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
