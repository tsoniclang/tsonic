export const owners = `use std::sync::{Arc, Condvar};
use std::sync::atomic::{AtomicUsize, Ordering};

const SHARDS: usize = 32;
const CLOSED: u32 = 5;

#[derive(Clone, Copy)]
struct Token { slot: u64, turn: u64 }

impl Token {
    fn read(bytes: &[u8]) -> Checked<Self> {
        if bytes.len() != 16 { return Err(BAD); }
        let slot = u64::from_le_bytes(bytes[..8].try_into().map_err(|_| BAD)?);
        let turn = u64::from_le_bytes(bytes[8..].try_into().map_err(|_| BAD)?);
        if slot == 0 || turn == 0 { return Err(BAD); }
        Ok(Self { slot, turn })
    }
}

struct Cell<T> {
    turn: u64,
    owner: Option<Arc<T>>,
    visible: Option<Arc<std::sync::atomic::AtomicBool>>,
}

impl<T> Cell<T> {
    fn published(&self) -> bool {
        self.visible.as_ref().is_none_or(|gate| gate.load(Ordering::Acquire))
    }
}

struct Shard<T> {
    cells: Mutex<Vec<Cell<T>>>,
    idle: Condvar,
}

struct Lease<'a, T> {
    shard: &'a Shard<T>,
    owner: Option<Arc<T>>,
}

impl<T> Lease<'_, T> {
    fn get(&self) -> Checked<&T> { self.owner.as_deref().ok_or(INTERNAL) }
}

impl<T> Drop for Lease<'_, T> {
    fn drop(&mut self) {
        let _guard = self.shard.cells.lock().unwrap_or_else(|p| p.into_inner());
        drop(self.owner.take());
        self.shard.idle.notify_all();
    }
}

struct Owners<T> {
    part: u64,
    next: AtomicUsize,
    shards: [Shard<T>; SHARDS],
}

impl<T> Owners<T> {
    const fn new(part: u64) -> Self {
        Self {
            part, next: AtomicUsize::new(0),
            shards: [const { Shard { cells: Mutex::new(Vec::new()), idle: Condvar::new() } }; SHARDS],
        }
    }

    fn lookup(&self, key: Token) -> Checked<(&Shard<T>, usize)> {
        let raw = key.slot.checked_sub(1).ok_or(BAD)?;
        if raw % KINDS != self.part { return Err(BAD); }
        let index = usize::try_from(raw / KINDS).map_err(|_| BAD)?;
        Ok((&self.shards[index % SHARDS], index / SHARDS))
    }

    fn insert(&self, value: T) -> Checked<Token> {
        self.place(value, None)
    }

    fn place(&self, value: T, visible: Option<Arc<std::sync::atomic::AtomicBool>>) -> Checked<Token> {
        let part = self.next.fetch_add(1, Ordering::Relaxed) % SHARDS;
        let owner = Arc::new(value);
        let mut cells = self.shards[part].cells.lock().map_err(|_| INTERNAL)?;
        let index = match cells.iter().position(|cell| cell.owner.is_none() && cell.turn < u64::MAX) {
            Some(index) => index,
            None => {
                cells.try_reserve(1).map_err(|_| INTERNAL)?;
                cells.push(Cell { turn: 0, owner: None, visible: None });
                cells.len() - 1
            }
        };
        let raw = index.checked_mul(SHARDS).and_then(|n| n.checked_add(part)).ok_or(INTERNAL)?;
        let slot = u64::try_from(raw).map_err(|_| INTERNAL)?.checked_mul(KINDS)
            .and_then(|n| n.checked_add(self.part + 1)).ok_or(INTERNAL)?;
        let cell = &mut cells[index];
        cell.turn = cell.turn.checked_add(1).ok_or(INTERNAL)?;
        cell.visible = visible;
        cell.owner = Some(owner);
        Ok(Token { slot, turn: cell.turn })
    }

    fn acquire(&self, key: Token) -> Checked<Lease<'_, T>> {
        let (shard, index) = self.lookup(key)?;
        let cells = shard.cells.lock().map_err(|_| INTERNAL)?;
        let cell = cells.get(index).filter(|c| c.turn == key.turn && c.published()).ok_or(CLOSED)?;
        let owner = cell.owner.as_ref().ok_or(CLOSED)?.clone();
        Ok(Lease { shard, owner: Some(owner) })
    }

    fn acquire_many(&self, bytes: &[u8]) -> Checked<(Vec<Lease<'_, T>>, Vec<T>)> where T: Clone {
        let (head, tail) = bytes.split_at_checked(8).ok_or(BAD)?;
        let count = u64::from_le_bytes(head.try_into().map_err(|_| BAD)?);
        let n = usize::try_from(u32::try_from(count).map_err(|_| BAD)?).map_err(|_| BAD)?;
        if n.checked_mul(16) != Some(tail.len()) { return Err(BAD); }
        let mut leases = Vec::new();
        let mut handles = Vec::new();
        leases.try_reserve_exact(n).map_err(|_| INTERNAL)?;
        handles.try_reserve_exact(n).map_err(|_| INTERNAL)?;
        for bytes in tail.chunks_exact(16) {
            let lease = self.acquire(Token::read(bytes)?)?;
            handles.push(lease.get()?.clone());
            leases.push(lease);
        }
        Ok((leases, handles))
    }

    fn retire(&self, key: Token) -> Checked<T> {
        self.remove(key, true)
    }

    fn remove(&self, key: Token, published: bool) -> Checked<T> {
        let (shard, index) = self.lookup(key)?;
        let mut cells = shard.cells.lock().map_err(|_| INTERNAL)?;
        let cell = cells.get_mut(index).filter(|c| c.turn == key.turn && c.published() == published).ok_or(CLOSED)?;
        let owner = cell.owner.take().ok_or(CLOSED)?;
        cell.visible = None;
        // Removal closes acquisition. Only this reference and outstanding leases remain.
        while Arc::strong_count(&owner) > 1 {
            cells = shard.idle.wait(cells).unwrap_or_else(|p| p.into_inner());
        }
        drop(cells);
        Arc::try_unwrap(owner).map_err(|_| INTERNAL)
    }
}`;

export function publishOwner(type) {
    return [
        "output.fill(0);",
        "let key = " + type.table + ".insert(value)?;",
        "output[..8].copy_from_slice(&key.slot.to_le_bytes());",
        "output[8..16].copy_from_slice(&key.turn.to_le_bytes());",
        "Ok(0)",
    ];
}
