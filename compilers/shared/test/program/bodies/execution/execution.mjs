import assert from "node:assert/strict";
import { selectedFlow } from "./selected/flow.mjs";
import { verifiedFlow } from "./verified/flow.mjs";

function readConstant(constants, script, ref) {
    const row = constants.rows[ref.position].value;
    const value = row.value;
    if (value === undefined) {
        // AbsentConstant is the sole constant with just a type and no payload.
        assert.deepEqual(Object.keys(row), ["type"]);
        script.absent = row.type;
        return null;
    }
    return typeof value === "string" ? value : value.bits.word3;
}

// Resolve each call at its own target. The two readers share explicit inputs
// and the native first-request protocol, but never a frame or an end decision.
export function execution(api, assembly, selection) {
    const { instances, constants, externals, cleanups, parts, pool } = assembly.program.rows;
    const names = instances.facts.map(instance => instance.name);
    const absent = constants.rows.find(row => row.value.type && row.value.value === undefined)?.value.type;

    function run(id, script) {
        script.absent = absent;
        const literal = ref => readConstant(constants, script, ref);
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
                assert.equal(args.length, 1);
                const name = externals.facts[target.position].name;
                if (name === "record") {
                    log.push(args[0]);
                    return;
                }
                assert.equal(name, "started");
                log.push("started");
                const generator = args[0].start();
                assert.equal(typeof generator.close, "function");
                return generator;
            },
            end(value, type, hook) {
                if (value === null) {
                    return null;
                }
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

    function planFor(type) {
        const plans = cleanups.rows.filter(plan => plan.type.position === type.position);
        assert.equal(plans.length, 1);
        return plans[0];
    }

    function endFile(value, type, hook, log = []) {
        let id;
        if (selection === null || hook === null) {
            const plan = planFor(type);
            id = plan.hook;
            if (id === null) {
                // File | null has exactly one nontrivial arm. The null
                // case returned above, so follow that arm's own hook.
                assert.equal(plan.parts.count, 1);
                const arm = parts.rows[pool.positions.rows[plan.parts.first]];
                assert.ok(api.cleanupArm(arm));
                id = planFor(arm.value.type).hook;
            } else {
                assert.equal(selection, null, "selected end lost the file hook");
            }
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
