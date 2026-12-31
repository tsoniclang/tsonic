import * as api from "@tsonic/mojo";
const frameFunctions = new Set(["registerFrame", "wakeFrame", "stopFrame"]);
export const driverSite = site =>
    site.instance === "driver" &&
    (site.name === "Executor" || site.declaringClass === "Executor" || frameFunctions.has(site.name));

export function linkDriver(program, options) {
    const linked = new Set();
    for (const site of api.externalClasses(program)) {
        if (driverSite(site)) {
            api.linkClass(options, site.id, "native.loop", "Executor");
            linked.add(site.id);
        }
    }
    for (const site of api.externals(program)) {
        if (driverSite(site)) {
            if (site.declaringClass === "Executor" || site.constructs) {
                api.linkFunction(options, site.id, "native.loop", "Executor", site.constructs ? "__init__" : site.name);
            } else {
                api.linkFunction(options, site.id, "support", "", site.name);
            }
            if (site.name === "registerFrame") {
                api.linkCallback(options, 0, "support", "CasePoll");
                api.linkCallback(options, 1, "support", "CaseEnd");
            }
            api.linkNeeds(options, site.fails);
            linked.add(site.id);
        }
    }
    return linked;
}

const { caseFrame, addFrame, addExecutor } = await import(
    new URL("../test/program/entry/executor.mjs", import.meta.resolve("@tsonic/host/build"))
);

// The one-turn queue has no external subscription to detach. A queued delivery
// can outlive a closed task. Its ticket has already been retired in that case.
const subscription = `
type Delivery = (error: owned<Error | null>) => void;
type Register = (resume: owned<Delivery>) => void;
type Action = () => void;
type Live = () => boolean;
export function attach(register: owned<Register>, detach: owned<Action>, question: owned<Live | null>, deliver: owned<Delivery>): origins<Action, never> {
    register(move(deliver));
    return (): void => {};
}`;

export const caseApi = {
    ...api,
    installCaseDriver(project, refuseStart = false, installer = subscription) {
        if (refuseStart) {
            addFrame(api, project, caseFrame, null, true);
        } else {
            addFrame(api, project, caseFrame);
        }
        api.addModule(project, "driver", "install.ts", Buffer.from(installer));
        api.addDriver(project, "install", "driver", "install.ts", "attach");
        addExecutor(api, project);
    },
};
