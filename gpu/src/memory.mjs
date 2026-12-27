export function firstQueue() { return null; }

export function unavailable() { throw new Error("No GPU on the JavaScript target"); }
export { unavailable as countOf, unavailable as capacity, unavailable as upload, unavailable as download };

export function allQueues() { return []; }
export {
    unavailable as newQueue, unavailable as deviceLimits, unavailable as supports,
    unavailable as done, unavailable as empty, unavailable as part, unavailable as room
};
export { unavailable as writeTo, unavailable as write, unavailable as downloadInto };
