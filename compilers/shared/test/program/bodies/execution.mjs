import assert from "node:assert/strict";
import { selectedFlow } from "./selected-flow.mjs";
import { verifiedFlow } from "./verified-flow.mjs";

// Resolve each call at its own target. The two readers share explicit inputs
// and the native first-request protocol, but never a frame or an end decision.
export function execution(api, assembly, selection) {
    const { instances, constants, externals, cleanups } = assembly.program.rows;
    const names = instances.facts.map(instance => instance.name);

    function run(id, script) {
        const literal = ref => {
            const row = constants.rows[ref.position].value;
            const value = row.value;
            if (value === undefined) {
                // AbsentConstant is the sole constant with just a type and no payload.
                assert.deepEqual(Object.keys(row), ["type"]);
                script.absent = row.type;
                return null;
            }
            return typeof value === "string" ? value : value.bits.word3;
        };

        if (selection === null) {
            return verifiedFlow(api, instances.facts[id.position].code, literal, script);
        }
        const body = api.textInstance(selection, id);
        assert.deepEqual(body.id.value, id);
        return selectedFlow(api, body, literal, script);
    }

    function call(id, inputs, observeEnd, log = [], receiver) {
        const script = {
            inputs,
            receiver,
            log,
            pauseOnOffer: true,
            invoke(target, args) {
                if (names[target.position] === "pending") {
                    log.push("pending");
                    return {
                        start() {
                            let first = true;
                            return run(target, {
                                ...script,
                                inputs: args,
                                request() {
                                    if (!first) {
                                        return false;
                                    }
                                    first = false;
                                    return true;
                                },
                            });
                        },
                    };
                }
                const result = call(target, args, observeEnd, log);
                assert.ok("returned" in result, "unexpected failure in " + names[target.position]);
                return result.returned;
            },
            external(target, args) {
                assert.equal(externals.facts[target.position].name, "started");
                assert.equal(args.length, 1);
                log.push("started");
                const generator = args[0].start();
                assert.equal(typeof generator.close, "function");
                return generator;
            },
            end(value, type, hook) {
                if (value.fields) {
                    log.push("end file");
                    observeEnd?.(value);
                    return endFile(value, type, hook, log);
                }
                assert.equal(typeof value.close, "function");
                log.push("end items");
                const result = value.close();
                if (result.raised) {
                    return result;
                }
                assert.ok(result.closed);
                return null;
            },
        };
        return run(id, script);
    }

    function endFile(value, type, hook, log = []) {
        let id;
        if (selection === null) {
            const plans = cleanups.rows.filter(plan => plan.type.position === type.position);
            assert.equal(plans.length, 1);
            id = plans[0].hook;
        } else {
            assert.equal(api.variantTarget(hook), "Instance");
            id = hook.value;
        }
        assert.equal(names[id.position], "close");
        const result = call(id, [value], undefined, log, value);
        return result?.raised ? result : null;
    }
    return { run, call, endFile, names };
}
