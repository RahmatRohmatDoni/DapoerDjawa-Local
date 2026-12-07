import { MemoryCache } from './cache.util';

describe('MemoryCache', () => {
  let cache: MemoryCache;

  beforeEach(() => {
    cache = new MemoryCache();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('stores and retrieves data', () => {
    cache.set('key1', { name: 'test' }, 60_000);

    expect(cache.get('key1')).toEqual({ name: 'test' });
  });

  it('returns null for non-existent key', () => {
    expect(cache.get('nope')).toBeNull();
  });

  it('expires data after TTL', () => {
    cache.set('ttl-key', 'value', 5_000);

    // Still alive at 4999ms
    jest.advanceTimersByTime(4_999);
    expect(cache.get('ttl-key')).toBe('value');

    // Dead at 5001ms
    jest.advanceTimersByTime(2);
    expect(cache.get('ttl-key')).toBeNull();
  });

  it('deletes a specific entry', () => {
    cache.set('a', 1, 60_000);
    cache.set('b', 2, 60_000);

    cache.delete('a');

    expect(cache.get('a')).toBeNull();
    expect(cache.get('b')).toBe(2);
  });

  it('clears all entries', () => {
    cache.set('x', 10, 60_000);
    cache.set('y', 20, 60_000);

    cache.clear();

    expect(cache.get('x')).toBeNull();
    expect(cache.get('y')).toBeNull();
  });

  it('overwrites existing key', () => {
    cache.set('k', 'old', 60_000);
    cache.set('k', 'new', 60_000);

    expect(cache.get('k')).toBe('new');
  });

  it('supports generic types', () => {
    cache.set<number[]>('nums', [1, 2, 3], 60_000);

    const result = cache.get<number[]>('nums');
    expect(result).toEqual([1, 2, 3]);
  });

  it('prunes expired entries before evicting live entries when at maxEntries', () => {
    const bounded = new MemoryCache(2);
    bounded.set('short', 'v1', 1_000);
    bounded.set('long', 'v2', 60_000);

    jest.advanceTimersByTime(2_000);
    bounded.set('new', 'v3', 60_000);

    expect(bounded.get('short')).toBeNull();
    expect(bounded.get('long')).toBe('v2');
    expect(bounded.get('new')).toBe('v3');
  });

  it('evicts oldest entry when full and no entries are expired', () => {
    const bounded = new MemoryCache(2);
    bounded.set('a', 1, 60_000);
    bounded.set('b', 2, 60_000);
    bounded.set('c', 3, 60_000);

    expect(bounded.get('a')).toBeNull();
    expect(bounded.get('b')).toBe(2);
    expect(bounded.get('c')).toBe(3);
  });

  it('overwriting an existing key at capacity does not evict other entries', () => {
    const bounded = new MemoryCache(2);
    bounded.set('a', 1, 60_000);
    bounded.set('b', 2, 60_000);
    bounded.set('a', 10, 60_000);

    expect(bounded.get('a')).toBe(10);
    expect(bounded.get('b')).toBe(2);
  });

  it('does not cache entries with non-positive or NaN TTL', () => {
    cache.set('k', 'old', 60_000);
    cache.set('k', 'new', 0);
    expect(cache.get('k')).toBeNull();

    cache.set('nan-key', 'val', Number.NaN);
    expect(cache.get('nan-key')).toBeNull();

    cache.set('neg-key', 'val', -100);
    expect(cache.get('neg-key')).toBeNull();
  });

  it('falls back to default bound when maxEntries is NaN', () => {
    const c = new MemoryCache(Number.NaN);
    c.set('x', 1, 60_000);
    expect(c.get('x')).toBe(1);
  });
});
