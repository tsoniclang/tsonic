# JavaScript lowering

The writer uses P0 bodies and P24 selection. A choice of representation covers every producer and consumer of the closed type. No choice changes the checked calls, native boundary, order of effects, addresses, fault sites or ends. An unknown use keeps the representation that carries the obligation.

## 1. Private classes

Use the selected constructor as the class binding for its closed owner. Name it from the class, with the ordinary module collision rule. Emit `new Ticket(id)` at a construction call. A constructor and its methods share the defining module. Distinct closed instantiations have distinct bindings. Keep records as literals and keep the data convention of part 2 for a class without a unique selected constructor, outside data, provider values and types that can lose their prototype. This includes nested values passed through clone, worker and shared-memory representations. A module export of an internal binding for another generated module does not expose a data type.

At Begin the receiver of a native constructor is `this`. Store each input at its checked position. Declare fields in layout order when a reservation is needed, including a computed key for `__proto__`. Never put input evaluations in field initializers. Preserve partial storage, completion and the original receiver through local handlers and delivery. A throw after b and a have arrived ends a before b. The whole hook runs only for a complete owner. A JS constructor returns its own receiver on ordinary completion.

A copy that needs independent storage must preserve the prototype and copy each field by its selected rule. Allocate without running the user constructor. If any construction, copy or transfer cannot keep that prototype, use the plain layout for the type throughout. Never add a class at a public entry to repair an incoming object.

## 2. Methods

Place a selected receiver body on its class when the receiver is the object, the binding can stay a receiver at its uses and no caller needs an independent function. Bind input zero to `this` and evaluate it once before the actuals. For example `p.read(n)` passes n as the first written argument. Keep the hidden result key last. An arrow can close over the receiver. A detached call must retain its evaluated receiver. Keep free functions for static and independent calls, exposed and provider conventions, address receivers and uses requiring a callable binding.

Use the selected instance identity. Allocate one stable property per specialization and overload. Reserve all field and auxiliary names. Do not introduce `then`, `constructor`, `__proto__`, inherited object hooks or runtime entry names on the prototype. Keep a conflicting operation as a separate function when its spelling cannot be used. Never let promise resolution call a source method.

## 3. Change inputs and hooks

Pass a stable class object directly for field mutation when the selected loan has no whole replacement, loss of its target, required address or incompatible caller. Apply the same decision at definition, call, reborrow and hook. For `inc(c)`, assignment to `c.n` changes the object. Assignment to c itself needs its location.

Use selected LoanFlow. Seed whole replacements, outside nodes and mandatory address conventions, including unknown calls and returned locations. Follow the supplied connections towards origins, including forwards through receivers, arms, slots, captures and calls. A reborrow of a whole referent after a target step still needs its address. Stop at independent storage. A changed field alone does not require a replaceable receiver. Keep base and key on uncertain paths. A drop hook that only reads or changes fields receives the object. Preserve the owner's remaining fields and the failure continuation after the hook.

## 4. Interface delivery

Use the concrete receiver directly when every selected delivery of the closed interface agrees on each slot's property, signature, passing convention, identity and end. Dispatch through the actual implementation on the prototype. For a unique compatible implementation the selected free function may take the concrete object directly. Drop the view allocation only when the same receiver can flow through every use. Keep borrowed and owned duties distinct.

Otherwise use part 4 §7 for the entire interface. Retain the table for exposed slots, adapters, address requirements, incompatible methods and dynamic cleanup. A free function installed in a delivery receives the explicit receiver. Never turn a member into an unbound JS function. Neither a shared spelling nor one observed call site proves agreement.
