export function observeQueryCalls(database) {
  const started = [];
  const requests = [];
  const definitions = new WeakMap();
  const observe = query => {
    let wrapped = definitions.get(query);
    if (wrapped !== undefined) return wrapped;
    wrapped = new Proxy({}, { get(_target, field) {
      const original = Reflect.get(query, field);
      if (field !== "compute") return original;
      return (context, key) => {
        started.push(context.fact);
        return original({ ...context, get(dependency, requested, options, resume) {
          requests.push({ from: context.fact, query: dependency.name, key: requested });
          return context.get(observe(dependency), requested, options, resume);
        } }, key);
      };
    } });
    definitions.set(query, wrapped);
    return wrapped;
  };
  return { ...database, database, started, requests, count: name => started.filter(fact => fact.query === name).length,
    run: (query, key) => database.run(observe(query), key),
    readCompleted: (query, key) => database.readCompleted(observe(query), key) };
}

export function computations(observed) {
  const grouped = new Map();
  for (const { query } of observed.started) grouped.set(query, (grouped.get(query) ?? 0) + 1);
  return [...grouped.keys()].sort().map(name => ({ name, computed: grouped.get(name) }));
}
