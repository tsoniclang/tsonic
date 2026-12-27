// Positions remain stable until a structural change. NONE is outside the range
// even for a full collection, whose last live index is u32::MAX - 1.
use crate::{Failure, fault, list};
use std::borrow::Borrow;
use std::hash::{BuildHasher, Hash, Hasher, RandomState};
use std::sync::LazyLock;
use std::sync::atomic::{AtomicU32, Ordering::Relaxed};

const NONE: u32 = u32::MAX;
static SEED: LazyLock<u64> = LazyLock::new(|| RandomState::new().hash_one(0u8));

struct Words(u64);

impl Words {
    #[inline]
    fn mix(&mut self, word: u64) {
        let product = u128::from(self.0 ^ word) * 0xa076_1d64_78bd_642f_u128;
        self.0 = product as u64 ^ (product >> 64) as u64;
    }
}

impl Hasher for Words {
    #[inline]
    fn finish(&self) -> u64 { self.0 }

    // Same final word as write(&value.to_ne_bytes()), even when the
    // caller cannot inline a slice copy of constant length.
    #[inline]
    fn write_u32(&mut self, value: u32) {
        self.mix(u64::from(value.to_le()) | (4 << 56));
    }

    #[inline]
    fn write(&mut self, bytes: &[u8]) {
        let mut chunks = bytes.chunks_exact(8);
        for chunk in &mut chunks {
            self.mix(u64::from_le_bytes(chunk.try_into().unwrap()));
        }
        let tail = chunks.remainder();
        let mut word = [0; 8];
        word[..tail.len()].copy_from_slice(tail);
        word[7] = tail.len() as u8;
        self.mix(u64::from_le_bytes(word));
    }
}

#[inline]
fn hash<K: Hash>(key: &K) -> usize {
    let mut state = Words(*SEED);
    key.hash(&mut state);
    state.finish() as usize
}

#[derive(Clone)]
struct Entry<K, V> {
    value: V,
    key: K,
    hash: usize,
}

pub struct Map<K, V> {
    entries: Vec<Option<Entry<K, V>>>,
    slots: Vec<u32>,
    live: u32,
    last: AtomicU32,
}

impl<K: Clone, V: Clone> Clone for Map<K, V> {
    fn clone(&self) -> Self {
        Self {
            entries: self.entries.clone(),
            slots: self.slots.clone(),
            live: self.live,
            last: AtomicU32::new(NONE),
        }
    }
}

pub type Set<K> = Map<K, ()>;

pub fn new<K, V>() -> Map<K, V> {
    Map { entries: Vec::new(), slots: Vec::new(), live: 0, last: AtomicU32::new(NONE) }
}

impl<K, V> Map<K, V> {
    #[inline]
    fn entry(&self, index: u32) -> &Entry<K, V> {
        self.entries[index as usize].as_ref().unwrap()
    }

    #[inline]
    fn probe(&self, code: usize, key: &K) -> usize where K: Eq {
        let mask = self.slots.len() - 1;
        let mut at = code & mask;
        while self.slots[at] != NONE {
            let entry = self.entry(self.slots[at]);
            if entry.hash == code && entry.key == *key { break; }
            at = (at + 1) & mask;
        }
        at
    }

    // Most changes replace an existing value. Only a miss can require
    // space for another entry. Reuse the first probe unless the table moves.
    #[inline]
    fn change(&mut self, code: usize, key: &K) -> usize where K: Eq {
        let live = self.live as usize;
        let capacity = self.slots.len();
        if capacity != 0 {
            let at = self.probe(code, key);
            if found(self.slots[at]) ||
                (live < capacity - capacity / 4 && self.entries.len() < NONE as usize) {
                return at;
            }
        }
        self.prepare(live.saturating_add(1).min(NONE as usize));
        self.probe(code, key)
    }

    fn rebuild(&mut self, capacity: usize) {
        self.slots.resize(capacity, NONE);
        self.slots.fill(NONE);
        let mask = capacity - 1;
        for (index, item) in self.entries.iter().enumerate() {
            let Some(entry) = item else { continue };
            let mut at = entry.hash & mask;
            while self.slots[at] != NONE { at = (at + 1) & mask; }
            self.slots[at] = index as u32;
        }
    }

    // Move the hole along its probe cluster. Only shift a slot when a
    // lookup from its home bucket would cross the hole before reaching it.
    fn erase(&mut self, mut hole: usize) {
        let mask = self.slots.len() - 1;
        let mut next = (hole + 1) & mask;
        while self.slots[next] != NONE {
            let home = self.entry(self.slots[next]).hash & mask;
            if (hole.wrapping_sub(home) & mask) < (next.wrapping_sub(home) & mask) {
                self.slots[hole] = self.slots[next];
                hole = next;
            }
            next = (next + 1) & mask;
        }
        self.slots[hole] = NONE;
    }

    fn prepare(&mut self, total: usize) {
        let live = self.live as usize;
        let gaps = self.entries.len() - live;
        let compact = gaps > live || total + gaps > NONE as usize;
        if compact { self.entries.retain(Option::is_some); }
        let needed = total.max(live) + self.entries.len() - live;
        list::reserve(&mut self.entries, list::count(needed));
        let mut capacity = self.slots.len().max(8);
        while capacity - capacity / 4 < total { capacity *= 2; }
        if compact || capacity != self.slots.len() { self.rebuild(capacity); }
    }
}

pub fn reserve<K, V>(map: &mut Map<K, V>, total: u32) {
    map.prepare(total as usize);
}

#[inline]
pub fn length<K, V>(map: &Map<K, V>) -> u32 { map.live }

fn detach<K, V>(map: &mut Map<K, V>) -> impl Iterator<Item = Entry<K, V>> {
    map.live = 0;
    map.slots.fill(NONE);
    map.entries.drain(..).rev().flatten()
}

pub fn clear<K, V>(map: &mut Map<K, V>) {
    detach(map).for_each(drop);
}

impl<K, V> Drop for Map<K, V> {
    fn drop(&mut self) {
        while self.entries.pop().is_some() {}
    }
}

#[inline]
pub fn find<K: Eq + Hash, V>(map: &Map<K, V>, key: &K) -> u32 {
    if map.live == 0 { return NONE; }
    map.slots[map.probe(hash(key), key)]
}

#[inline]
pub fn require<K: Eq + Hash, V>(map: &Map<K, V>, key: &K, site: &'static str) -> Result<u32, Failure> {
    let index = find(map, key);
    if found(index) { Ok(index) } else { Err(fault::missingkey(site)) }
}

#[inline]
pub fn found(index: u32) -> bool { index != NONE }

// A single traversal gives the checked position and both loans from one live slot.
#[inline]
pub fn entries<K, V>(map: &Map<K, V>) -> impl Iterator<Item = (u32, &K, &V)> {
    map.entries.iter().enumerate().filter_map(|(index, slot)| {
        slot.as_ref().map(|entry| (index as u32, &entry.key, &entry.value))
    })
}

/// # Safety
/// The map is live and the selected entry remains present throughout the loan.
#[inline]
pub unsafe fn key<K, V>(map: *const Map<K, V>, index: u32) -> *const K {
    &raw const unsafe { &*map }.entry(index).key
}

/// # Safety
/// The map is live and the selected entry remains present throughout the loan.
#[inline]
pub unsafe fn value<K, V>(map: *const Map<K, V>, index: u32) -> *const V {
    &raw const unsafe { &*map }.entry(index).value
}

/// # Safety
/// The map is writable and the selected entry cannot move during the loan.
#[inline]
pub unsafe fn value_mut<K, V>(map: *mut Map<K, V>, index: u32) -> *mut V {
    let entries = unsafe { &mut (*map).entries };
    assert!((index as usize) < entries.len());
    let slot = entries.as_mut_ptr().wrapping_add(index as usize);
    let entry = unsafe { &*slot }.as_ref().unwrap();
    crate::place::project(slot, &entry.value).cast_mut()
}

#[inline]
pub fn get<K: Eq + Hash, V: Clone>(map: &Map<K, V>, key: impl Borrow<K>) -> Option<V> {
    let index = find(map, key.borrow());
    if !found(index) { return None; }
    // This publishes no data. Concurrent readers may leave any index.
    map.last.store(index, Relaxed);
    Some(map.entry(index).value.clone())
}

#[inline]
pub fn replace<K: Eq + Hash, V>(map: &mut Map<K, V>, key: K, value: V) -> Option<V> {
    install(map, key, value, std::convert::identity)
}

// A release returns its error as data. Finish the replacement before the
// caller can observe the error, retaining the old key and its order.
#[inline]
fn install<K: Eq + Hash, V, R>(map: &mut Map<K, V>, key: K, value: V, displaced: impl FnOnce(V) -> R) -> Option<R> {
    let live = map.live as usize;
    if map.entries.len() - live > live { map.prepare(live); }
    // An intervening call could have erased, moved or replaced the entry.
    let hint = *map.last.get_mut();
    let index = if map.entries.get(hint as usize).and_then(Option::as_ref).is_some_and(|e| e.key == key) {
        hint
    } else {
        let code = hash(&key);
        let at = map.change(code, &key);
        let index = map.slots[at];
        if !found(index) {
            insert_at(map, at, code, key, value);
            return None;
        }
        index
    };
    drop(key);
    let slot = &mut map.entries[index as usize];
    let entry = slot.take().unwrap();
    let result = displaced(entry.value);
    *slot = Some(Entry { key: entry.key, hash: entry.hash, value });
    Some(result)
}

fn insert_at<K, V>(map: &mut Map<K, V>, at: usize, code: usize, key: K, value: V) {
    map.live = list::count(map.live as usize + 1);
    map.slots[at] = list::count(map.entries.len());
    map.entries.push(Some(Entry { value, key, hash: code }));
}

#[inline]
pub fn put<K: Eq + Hash, V>(map: &mut Map<K, V>, key: K, value: V) {
    install(map, key, value, drop);
}

pub fn take<K: Eq + Hash, V>(map: &mut Map<K, V>, key: impl Borrow<K>) -> Option<V> {
    if map.live == 0 { return None; }
    let live = map.live as usize;
    if map.entries.len() - live > live { map.prepare(live); }
    let key = key.borrow();
    let at = map.probe(hash(key), key);
    let index = map.slots[at];
    if !found(index) { return None; }
    map.erase(at);
    map.live -= 1;
    Some(map.entries[index as usize].take().unwrap().value)
}

pub fn include<K: Eq + Hash>(set: &mut Set<K>, key: K) -> bool {
    replace(set, key, ()).is_none()
}

pub fn exclude<K: Eq + Hash>(set: &mut Set<K>, key: impl Borrow<K>) -> bool {
    take(set, key).is_some()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Clone, PartialEq, Eq)]
    struct Collision(u32);

    impl Hash for Collision {
        fn hash<H: Hasher>(&self, state: &mut H) { state.write_u8(0); }
    }

    #[test]
    fn replacement_at_the_load_limit_keeps_the_existing_table() {
        let mut map = new();
        for i in 0..6 { put(&mut map, Collision(i), i); }
        let before = map.slots.len();
        put(&mut map, Collision(3), 9);
        assert_eq!(map.slots.len(), before);
        assert_eq!(get(&map, Collision(3)), Some(9));
        put(&mut map, Collision(6), 7);
        assert!(map.slots.len() > before);
        assert_eq!(get(&map, Collision(6)), Some(7));
    }

    #[test]
    fn integer_hash_matches_the_native_bytes() {
        for n in [0, 1, 256, 0x1234abcd, u32::MAX] {
            let mut bytes = Words(*SEED);
            bytes.write(&n.to_ne_bytes());
            assert_eq!(hash(&n), bytes.finish() as usize);
            assert_eq!(hash(&(n as i32)), bytes.finish() as usize);
        }
    }

    #[test]
    fn a_hit_saves_one_hash_only_for_the_matching_live_entry() {
        use std::cell::Cell;
        struct Key<'a>(u32, &'a Cell<u32>);
        impl PartialEq for Key<'_> {
            fn eq(&self, other: &Self) -> bool { self.0 == other.0 }
        }
        impl Eq for Key<'_> {}
        impl Hash for Key<'_> {
            fn hash<H: Hasher>(&self, state: &mut H) {
                self.1.set(self.1.get() + 1);
                state.write_u8(0);
            }
        }
        let calls = Cell::new(0);
        let key = |n| Key(n, &calls);
        let mut m = new();
        for i in 0..3 { put(&mut m, key(i), i); }
        assert_eq!(get(&m, key(1)), Some(1));
        calls.set(0);
        assert_eq!(replace(&mut m, key(1), 11), Some(1));
        assert_eq!(calls.get(), 0);
        assert_eq!(replace(&mut m, key(2), 12), Some(2));
        assert_eq!(calls.get(), 1);
        assert_eq!(take(&mut m, key(1)), Some(11));
        assert_eq!(replace(&mut m, key(1), 21), None);
        assert_eq!(get(&m, key(1)), Some(21));
        clear(&mut m);
        assert_eq!(replace(&mut m, key(1), 31), None);
    }

    #[test]
    fn simultaneous_reads_cannot_redirect_a_replacement() {
        let mut m = new();
        for i in 0..16 { put(&mut m, Collision(i), i); }
        std::thread::scope(|scope| {
            let m = &m;
            for offset in [0, 1] {
                scope.spawn(move || {
                    for j in 0..128 {
                        let i = (j * 2 + offset) % 16;
                        assert_eq!(get(m, Collision(i)), Some(i));
                    }
                });
            }
        });
        let before = m.clone();
        for i in 0..16 {
            assert_eq!(replace(&mut m, Collision(i), i + 1), Some(i));
            assert_eq!(get(&before, Collision(i)), Some(i));
        }
    }

    #[test]
    fn update_after_deletion_and_growth() {
        let mut map = new();
        for i in 0..32 { put(&mut map, Collision(i), i); }
        for i in 0..17 { take(&mut map, Collision(i)); }
        let value = get(&map, Collision(26)).unwrap();
        put(&mut map, Collision(26), value + 10);
        assert_eq!(map.entries.len(), 15);
        for i in 17..25 { take(&mut map, Collision(i)); }
        let value = get(&map, Collision(5)).unwrap_or(50);
        put(&mut map, Collision(5), value);
        assert_eq!(length(&map), 8);
        assert_eq!(get(&map, Collision(26)), Some(36));
        assert_eq!(get(&map, Collision(5)), Some(50));
        assert_eq!(entries(&map).next().unwrap().1.0, 25);
    }

    #[test]
    fn deletion_preserves_probe_chain_and_insertion_order() {
        let mut map = new();
        for i in 0..32 { put(&mut map, Collision(i), i); }
        assert_eq!(replace(&mut map, Collision(7), 40), Some(7));
        for i in 0..25 { assert!(take(&mut map, &Collision(i)).is_some()); }
        reserve(&mut map, 100);
        put(&mut map, Collision(0), 44);
        let mut live = entries(&map);
        for i in 25..32 {
            let (at, key, value) = live.next().unwrap();
            assert_eq!(key.0, i);
            assert_eq!(find(&map, key), at);
            assert_eq!(get(&map, Collision(i)), Some(i));
            assert!(std::ptr::eq(value, &map.entry(at).value));
        }
        assert_eq!(*live.next().unwrap().2, 44);
        assert!(live.next().is_none());
        drop(live);
        assert!(require(&map, &Collision(1), "site").is_err());
        clear(&mut map);
        assert_eq!(length(&map), 0);
        assert!(entries(&map).next().is_none());
    }

    #[test]
    fn traversal_preserves_physical_positions_and_skips_holes() {
        let mut map = new();
        for i in 0..4 { put(&mut map, i, i + 10); }
        take(&mut map, 1);
        put(&mut map, 1, 21);
        let live = entries(&map).map(|(at, k, v)| (at, *k, *v)).collect::<Vec<_>>();
        assert_eq!(live, [(0, 0, 10), (2, 2, 12), (3, 3, 13), (4, 1, 21)]);
    }

    #[test]
    fn replacement_ends_duplicate_before_value_and_clear_finishes_after_failure() {
        use std::cell::RefCell;
        struct Key<'a>(u32, u32, &'a RefCell<Vec<u32>>);
        impl Hash for Key<'_> {
            fn hash<H: Hasher>(&self, state: &mut H) { self.0.hash(state); }
        }
        impl PartialEq for Key<'_> {
            fn eq(&self, other: &Self) -> bool { self.0 == other.0 }
        }
        impl Eq for Key<'_> {}
        impl Drop for Key<'_> {
            fn drop(&mut self) { self.2.borrow_mut().push(self.1); }
        }
        #[derive(Clone)]
        struct Value<'a>(u32, &'a RefCell<Vec<u32>>);
        impl crate::TryRelease for Value<'_> {
            fn try_release(self) -> Result<(), Failure> {
                self.1.borrow_mut().push(self.0);
                Err(fault::bounds(if self.0 == 5 { "last" } else { "other" }))
            }
        }
        let events = RefCell::new(Vec::new());
        let mut map = new();
        put_try(&mut map, Key(1, 1, &events), Value(2, &events)).unwrap();
        put_try(&mut map, Key(2, 3, &events), Value(4, &events)).unwrap();
        assert_eq!(get(&map, &map.entry(0).key).unwrap().0, 2);
        let err = put_try(&mut map, Key(1, 6, &events), Value(5, &events)).unwrap_err();
        assert_eq!(err.place(), "other");
        assert_eq!(*events.borrow(), [6, 2]);
        assert_eq!(entries(&map).next().unwrap().2.0, 5);
        let storage = map.entries.as_ptr();
        assert_eq!(clear_try(&mut map).unwrap_err().place(), "last");
        assert_eq!(length(&map), 0);
        assert_eq!(map.entries.as_ptr(), storage);
        assert!(entries(&map).next().is_none());
        drop(map);
        assert_eq!(*events.borrow(), [6, 2, 4, 3, 5, 1]);
    }

    #[test]
    fn set_reports_membership_changes() {
        let mut set: Set<u32> = new();
        assert!(include(&mut set, 1));
        assert!(!include(&mut set, 1));
        assert!(exclude(&mut set, 1));
        assert!(!exclude(&mut set, 1));
    }
}

pub fn clear_releasing<K, V: crate::Release>(map: &mut Map<K, V>) {
    for item in detach(map) { item.value.release(); }
}

impl<K, V: crate::Release> crate::Release for Map<K, V> {
    fn release(mut self) { clear_releasing(&mut self); }
}

pub fn put_releasing<K: Eq + Hash, V: crate::Release>(map: &mut Map<K, V>, key: K, value: V) {
    install(map, key, value, V::release);
}

pub fn clear_try<K, V: crate::TryRelease>(map: &mut Map<K, V>) -> Result<(), crate::Failure> {
    let mut pending = Ok(());
    for item in detach(map) {
        crate::remember(&mut pending, item.value.try_release());
        drop(item.key);
    }
    pending
}

impl<K, V: crate::TryRelease> crate::TryRelease for Map<K, V> {
    fn try_release(mut self) -> Result<(), crate::Failure> { clear_try(&mut self) }
}

pub fn put_try<K: Eq + Hash, V: crate::TryRelease>(
    map: &mut Map<K, V>, key: K, value: V,
) -> Result<(), crate::Failure> {
    install(map, key, value, V::try_release).unwrap_or(Ok(()))
}

// The walk owns each entry until its queued work finishes. Enqueue
// disjoint fields once, key first so the stack releases the value first.
unsafe impl<K, V: crate::Step> crate::Step for Entry<K, V> {
    unsafe fn step(at: *mut Self, steps: &mut crate::Steps) -> Result<(), crate::Failure> {
        unsafe {
            steps.native(&raw mut (*at).key);
            steps.visit(&raw mut (*at).value);
        }
        Ok(())
    }
}

// Slots and entries are distinct owned fields. The enclosing storage
// remains live for both. Entries and their children run before slots.
unsafe impl<K, V: crate::Step> crate::Step for Map<K, V> {
    unsafe fn step(at: *mut Self, steps: &mut crate::Steps) -> Result<(), crate::Failure> {
        unsafe {
            steps.native(&raw mut (*at).slots);
            steps.visit(&raw mut (*at).entries);
        }
        Ok(())
    }
}

#[test]
fn different_slots_keep_their_addresses() {
    let mut map = new();
    put(&mut map, 0, 1);
    put(&mut map, 1, 2);
    let first = find(&map, &0);
    let second = find(&map, &1);
    let base = &raw mut map;
    // Both entries stay in place and the keys select different slots.
    unsafe {
        let a = value_mut(base, first);
        *a = 4;
        let b = value_mut(base, second);
        *b += 1;
        *a += length(&*base);
        assert_eq!((*a, *b), (6, 3));
    }
}
