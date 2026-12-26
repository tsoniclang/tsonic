// Positions remain stable until a structural change. NONE is outside the range
// even for a full collection, whose last live index is u32::MAX - 1.
use crate::{Failure, fault, list};
use std::borrow::Borrow;
use std::hash::{BuildHasher, Hash, Hasher, RandomState};
use std::sync::LazyLock;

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

#[derive(Clone)]
pub struct Map<K, V> {
    entries: Vec<Option<Entry<K, V>>>,
    slots: Vec<u32>,
    live: u32,
}

pub type Set<K> = Map<K, ()>;

pub fn new<K, V>() -> Map<K, V> {
    Map { entries: Vec::new(), slots: Vec::new(), live: 0 }
}

impl<K, V> Map<K, V> {
    #[inline]
    fn entry(&self, index: u32) -> &Entry<K, V> {
        self.entries[index as usize].as_ref().unwrap()
    }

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

pub fn clear<K, V>(map: &mut Map<K, V>) {
    while map.entries.pop().is_some() {}
    map.slots.fill(NONE);
    map.live = 0;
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

fn scan<K, V>(map: &Map<K, V>, start: usize) -> u32 {
    for index in start..map.entries.len() {
        if map.entries[index].is_some() { return index as u32; }
    }
    NONE
}

#[inline]
pub fn first<K, V>(map: &Map<K, V>) -> u32 { scan(map, 0) }
#[inline]
pub fn following<K, V>(map: &Map<K, V>, previous: u32) -> u32 { scan(map, previous as usize + 1) }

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
    found(index).then(|| map.entry(index).value.clone())
}

#[inline]
pub fn replace<K: Eq + Hash, V>(map: &mut Map<K, V>, key: K, value: V) -> Option<V> {
    install(map, key, value, std::convert::identity)
}

// A release returns its error as data. Finish the replacement before the
// caller can observe the error, retaining the old key and its order.
fn install<K: Eq + Hash, V, R>(map: &mut Map<K, V>, key: K, value: V, displaced: impl FnOnce(V) -> R) -> Option<R> {
    let code = hash(&key);
    let total = map.live as usize;
    map.prepare(total.saturating_add(1).min(NONE as usize));
    let at = map.probe(code, &key);
    let index = map.slots[at];
    if found(index) {
        let slot = &mut map.entries[index as usize];
        let entry = slot.take().unwrap();
        let result = displaced(entry.value);
        *slot = Some(Entry { key: entry.key, hash: entry.hash, value });
        return Some(result);
    }
    insert_at(map, at, code, key, value);
    None
}

fn insert_at<K, V>(map: &mut Map<K, V>, at: usize, code: usize, key: K, value: V) {
    map.live = list::count(map.live as usize + 1);
    map.slots[at] = list::count(map.entries.len());
    map.entries.push(Some(Entry { value, key, hash: code }));
}

// Only for a pure update of a copy value with a stable, borrowed key.
// The caller must not observe or mutate the map during the update.
#[inline]
pub fn update_copy<K: Eq + Hash + Clone, V: Copy>(
    map: &mut Map<K, V>, key: &K, update: impl FnOnce(Option<V>) -> V,
) {
    let code = hash(key);
    let capacity = map.slots.len();
    let mut at = 0;
    if capacity != 0 {
        at = map.probe(code, key);
        let index = map.slots[at];
        if found(index) {
            let entry = map.entries[index as usize].as_mut().unwrap();
            entry.value = update(Some(entry.value));
            return;
        }
    }
    let value = update(None);
    let previous = map.entries.len();
    map.prepare(map.live as usize + 1);
    // Growth or compaction can change the vacant slot.
    if capacity != map.slots.len() || previous != map.entries.len() {
        at = map.probe(code, key);
    }
    insert_at(map, at, code, key.clone(), value);
}

#[inline]
pub fn put<K: Eq + Hash, V>(map: &mut Map<K, V>, key: K, value: V) {
    install(map, key, value, drop);
}

pub fn take<K: Eq + Hash, V>(map: &mut Map<K, V>, key: impl Borrow<K>) -> Option<V> {
    if map.live == 0 { return None; }
    map.prepare(map.live as usize);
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
    fn update_after_deletion_and_growth() {
        let mut map = new();
        for i in 0..32 { update_copy(&mut map, &Collision(i), |x| x.unwrap_or(i)); }
        for i in 0..25 { take(&mut map, Collision(i)); }
        update_copy(&mut map, &Collision(26), |x| x.unwrap() + 10);
        update_copy(&mut map, &Collision(5), |x| x.unwrap_or(50));
        assert_eq!(length(&map), 8);
        assert_eq!(get(&map, Collision(26)), Some(36));
        assert_eq!(get(&map, Collision(5)), Some(50));
        assert_eq!(map.entry(first(&map)).key.0, 25);
    }

    #[test]
    fn deletion_preserves_probe_chain_and_insertion_order() {
        let mut map = new();
        for i in 0..32 { put(&mut map, Collision(i), i); }
        assert_eq!(replace(&mut map, Collision(7), 40), Some(7));
        for i in 0..25 { assert!(take(&mut map, &Collision(i)).is_some()); }
        reserve(&mut map, 100);
        put(&mut map, Collision(0), 44);
        let mut position = first(&map);
        for i in 25..32 {
            assert_eq!(map.entry(position).key.0, i);
            assert_eq!(get(&map, Collision(i)), Some(i));
            position = following(&map, position);
        }
        assert_eq!(map.entry(position).value, 44);
        assert!(!found(following(&map, position)));
        assert!(require(&map, &Collision(1), "site").is_err());
        clear(&mut map);
        assert_eq!(length(&map), 0);
        assert!(!found(first(&map)));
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
    while let Some(entry) = map.entries.pop() {
        if let Some(item) = entry { item.value.release(); }
    }
    map.live = 0;
    map.slots.fill(NONE);
}

impl<K, V: crate::Release> crate::Release for Map<K, V> {
    fn release(mut self) { clear_releasing(&mut self); }
}

pub fn put_releasing<K: Eq + Hash, V: crate::Release>(map: &mut Map<K, V>, key: K, value: V) {
    install(map, key, value, V::release);
}

pub fn clear_try<K, V: crate::TryRelease>(map: &mut Map<K, V>) -> Result<(), crate::Failure> {
    map.live = 0;
    map.slots.fill(NONE);
    let mut pending = Ok(());
    for item in map.entries.drain(..).rev().flatten() {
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

// The emitter supplies only constant operands and a wrapping integer operation.
#[inline]
pub fn add_copy<K: Eq + Hash + Clone, V: Copy>(map: &mut Map<K, V>, key: &K, missing: V, delta: V)
where
    std::num::Wrapping<V>: std::ops::Add<Output = std::num::Wrapping<V>>,
{
    use std::num::Wrapping;
    update_copy(map, key, |old| (Wrapping(old.unwrap_or(missing)) + Wrapping(delta)).0);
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
