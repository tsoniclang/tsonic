// An unpublished batch owns its members. Releasing a batch never calls a supplier under a table lock.
export const pending = `struct Pending {
    token: Token,
    cancel: fn(Token) -> Checked<()>,
}

struct Batch {
    visible: Arc<std::sync::atomic::AtomicBool>,
    owners: Vec<Pending>,
}

impl Batch {
    fn new() -> Self {
        Self { visible: Arc::new(std::sync::atomic::AtomicBool::new(false)), owners: Vec::new() }
    }

    fn insert<T>(&mut self, table: &Owners<T>, value: T, cancel: fn(Token) -> Checked<()>) -> Checked<Token> {
        self.owners.try_reserve(1).map_err(|_| INTERNAL)?;
        let token = table.place(value, Some(self.visible.clone()))?;
        self.owners.push(Pending { token, cancel });
        Ok(token)
    }

    fn commit(mut self) {
        self.visible.store(true, Ordering::Release);
        self.owners.clear();
    }

    fn abandon(&mut self) -> Checked<()> {
        let mut failed = false;
        for entry in self.owners.drain(..).rev() {
            let outcome = protect(|| (entry.cancel)(entry.token).map(|_| 0));
            if outcome != 0 { failed = true; }
        }
        if failed { Err(INTERNAL) } else { Ok(()) }
    }
}

impl Drop for Batch {
    fn drop(&mut self) {
        // During an unwind the outer protection already returns the internal failure.
        if self.abandon().is_err() && !std::thread::panicking() {
            panic!("Failed to abandon an unpublished service result");
        }
    }
}`;

export function cancel(owner, operations) {
    const row = operations.find(item => item.key === owner.retire);
    const access = row.inputs[0].rust.startsWith("&") ? "&" : "";
    const call = row.call + "(" + access + "value)";
    return [
        "fn cancel_" + owner.index + "(token: Token) -> Checked<()> {",
        "    let value = " + owner.table + ".remove(token, false)?;",
        "    " + (row.fails ? call + ".map_err(|_| INTERNAL)" : call + ";\n    Ok(())"),
        "}"
    ].join("\n");
}

export function hasOwners(type) {
    if (type.kind === "resource") return true;
    if (type.item) return hasOwners(type.item);
    if (type.fields) return type.fields.some(field => hasOwners(field.value));
    if (type.cases) return type.cases.some(arm => arm.value && hasOwners(arm.value));
    return false;
}
