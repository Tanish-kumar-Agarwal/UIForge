import type { RegistryCacheKey, RegistryCacheScope } from '@uiforge/contracts';
import { deepFreeze, sha256 } from '../shared/security.js';

export interface CacheEntry<T = unknown> {
  cacheId: string;
  schemaVersion: string;
  key: RegistryCacheKey;
  payloadHash: string;
  payload: T;
  createdOrder: number;
  lastAccessOrder: number;
  invalidated: boolean;
  invalidationReason?: string;
}

export type InvalidationTrigger =
  | 'source-changed'
  | 'license-policy-changed'
  | 'dependencies-changed'
  | 'typography-or-theme-changed'
  | 'verification-policy-changed'
  | 'browser-env-changed'
  | 'fixture-changed'
  | 'irrelevant-metadata-changed'
  | 'manual-invalidation';

/**
 * Selective dependency-aware invalidation matrix (PH10.6-09).
 * Prevents both stale reuse AND unnecessary global cache clearing.
 */
export const INVALIDATION_SCOPES_BY_TRIGGER: Readonly<
  Record<InvalidationTrigger, ReadonlyArray<RegistryCacheScope>>
> = Object.freeze({
  'source-changed': [
    'source-retrieval',
    'metadata-extraction',
    'dependency-graph',
    'registry-index',
    'discovery-result',
    'ranking-result',
    'composition-result',
    'build-verification',
    'type-verification',
    'browser-render',
    'responsive-verification',
    'accessibility-verification',
    'screenshot-evidence',
    'visual-regression',
  ],
  'license-policy-changed': [
    'license-evaluation',
    'registry-index',
    'discovery-result',
    'ranking-result',
    'composition-result',
  ],
  'dependencies-changed': [
    'dependency-graph',
    'build-verification',
    'type-verification',
    'browser-render',
    'responsive-verification',
    'accessibility-verification',
    'screenshot-evidence',
    'visual-regression',
    'ranking-result',
    'composition-result',
  ],
  'typography-or-theme-changed': [
    'browser-render',
    'responsive-verification',
    'screenshot-evidence',
    'visual-regression',
    'composition-result',
  ],
  'verification-policy-changed': [
    'build-verification',
    'type-verification',
    'responsive-verification',
    'accessibility-verification',
    'visual-regression',
    'ranking-result',
    'composition-result',
  ],
  'browser-env-changed': [
    'browser-render',
    'responsive-verification',
    'accessibility-verification',
    'screenshot-evidence',
    'visual-regression',
  ],
  'fixture-changed': [
    'browser-render',
    'responsive-verification',
    'accessibility-verification',
    'screenshot-evidence',
    'visual-regression',
  ],
  'irrelevant-metadata-changed': [],
  'manual-invalidation': [
    'source-retrieval',
    'metadata-extraction',
    'license-evaluation',
    'dependency-graph',
    'registry-index',
    'discovery-result',
    'ranking-result',
    'composition-result',
    'build-verification',
    'type-verification',
    'browser-render',
    'responsive-verification',
    'accessibility-verification',
    'screenshot-evidence',
    'visual-regression',
  ],
});

export function computeCompositeCacheId(key: RegistryCacheKey): string {
  // Never cache verification by component ID alone — include every relevant fingerprint!
  return sha256(key);
}

/**
 * Bounded, content-addressed, corruption-detecting, dependency-aware registry cache.
 */
export class DependencyAwareRegistryCache {
  private readonly entries = new Map<string, CacheEntry>();
  private readonly schemaVersion: string;
  private readonly maxEntries: number;
  private sequence = 0;
  private hits = 0;
  private misses = 0;
  private corruptRejections = 0;
  private evictions = 0;

  constructor(options: { schemaVersion?: string; maxEntries?: number } = {}) {
    this.schemaVersion = options.schemaVersion ?? '1.0.0';
    this.maxEntries = Math.max(1, options.maxEntries ?? 512);
  }

  set<T>(key: RegistryCacheKey, payload: T): CacheEntry<T> {
    const cacheId = computeCompositeCacheId(key);
    const cloned = structuredClone(payload);
    const payloadHash = sha256(cloned);
    const entry: CacheEntry<T> = {
      cacheId,
      schemaVersion: this.schemaVersion,
      key: structuredClone(key),
      payloadHash,
      payload: cloned,
      createdOrder: ++this.sequence,
      lastAccessOrder: this.sequence,
      invalidated: false,
    };
    this.entries.set(cacheId, entry);
    this.evictIfNeeded();
    return deepFreeze(structuredClone(entry)) as CacheEntry<T>;
  }

  get<T>(key: RegistryCacheKey): { hit: boolean; reason: string; value?: T } {
    const cacheId = computeCompositeCacheId(key);
    const entry = this.entries.get(cacheId);
    if (!entry) {
      this.misses++;
      return { hit: false, reason: 'CACHE_MISS' };
    }
    if (entry.invalidated) {
      this.misses++;
      return { hit: false, reason: `INVALIDATED:${entry.invalidationReason ?? 'stale'}` };
    }
    if (entry.schemaVersion !== this.schemaVersion) {
      this.entries.delete(cacheId);
      this.misses++;
      return { hit: false, reason: 'SCHEMA_VERSION_MISMATCH' };
    }
    // Corruption check: verify payload SHA-256 integrity on read
    let actualHash = '';
    try {
      actualHash = sha256(entry.payload);
    } catch {
      this.entries.delete(cacheId);
      this.corruptRejections++;
      this.misses++;
      return { hit: false, reason: 'CORRUPT_ENTRY_UNSERIALIZABLE' };
    }
    if (actualHash !== entry.payloadHash) {
      this.entries.delete(cacheId);
      this.corruptRejections++;
      this.misses++;
      return { hit: false, reason: 'CORRUPT_ENTRY_HASH_MISMATCH' };
    }
    entry.lastAccessOrder = ++this.sequence;
    this.hits++;
    return {
      hit: true,
      reason: 'CACHE_HIT',
      value: deepFreeze(structuredClone(entry.payload)) as T,
    };
  }

  /**
   * Selectively invalidates only entries belonging to the target implementation (optional)
   * and scopes impacted by the trigger. Unrelated entries stay warm.
   */
  invalidateByTrigger(
    trigger: InvalidationTrigger,
    implementationId?: string,
  ): { invalidatedCount: number; impactedScopes: ReadonlyArray<RegistryCacheScope> } {
    const impactedScopes = INVALIDATION_SCOPES_BY_TRIGGER[trigger];
    if (impactedScopes.length === 0) {
      return { invalidatedCount: 0, impactedScopes };
    }
    const scopeSet = new Set(impactedScopes);
    let invalidatedCount = 0;
    for (const entry of this.entries.values()) {
      if (entry.invalidated) continue;
      if (implementationId && entry.key.implementationId !== implementationId) continue;
      if (!scopeSet.has(entry.key.scope)) continue;
      entry.invalidated = true;
      entry.invalidationReason = trigger;
      invalidatedCount++;
    }
    return { invalidatedCount, impactedScopes };
  }

  /**
   * Simulates corrupting or reloading an untrusted serialized snapshot safely.
   */
  loadSnapshot(rawJson: string): { loaded: number; rejected: number } {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      this.corruptRejections++;
      return { loaded: 0, rejected: 1 };
    }
    if (!Array.isArray(parsed)) {
      this.corruptRejections++;
      return { loaded: 0, rejected: 1 };
    }
    let loaded = 0;
    let rejected = 0;
    for (const raw of parsed) {
      if (!raw || typeof raw !== 'object') {
        rejected++;
        this.corruptRejections++;
        continue;
      }
      const item = raw as Partial<CacheEntry>;
      if (
        typeof item.cacheId !== 'string' ||
        typeof item.payloadHash !== 'string' ||
        item.schemaVersion !== this.schemaVersion ||
        !item.key ||
        typeof item.key !== 'object'
      ) {
        rejected++;
        this.corruptRejections++;
        continue;
      }
      try {
        if (
          computeCompositeCacheId(item.key) !== item.cacheId ||
          sha256(item.payload) !== item.payloadHash
        ) {
          rejected++;
          this.corruptRejections++;
          continue;
        }
      } catch {
        rejected++;
        this.corruptRejections++;
        continue;
      }
      this.entries.set(item.cacheId, {
        cacheId: item.cacheId,
        schemaVersion: item.schemaVersion,
        key: structuredClone(item.key),
        payloadHash: item.payloadHash,
        payload: structuredClone(item.payload),
        createdOrder: ++this.sequence,
        lastAccessOrder: this.sequence,
        invalidated: Boolean(item.invalidated),
        ...(item.invalidationReason ? { invalidationReason: item.invalidationReason } : {}),
      });
      loaded++;
    }
    this.evictIfNeeded();
    return { loaded, rejected };
  }

  /**
   * Test/audit helper injecting a tampered raw entry to verify read-time corruption rejection.
   */
  exportSnapshotJson(): string {
    return JSON.stringify([...this.entries.values()]);
  }

  getStats(): Readonly<{
    size: number;
    maxEntries: number;
    hits: number;
    misses: number;
    hitRate: number;
    corruptRejections: number;
    evictions: number;
  }> {
    const total = this.hits + this.misses;
    return deepFreeze({
      size: this.entries.size,
      maxEntries: this.maxEntries,
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? Math.round((this.hits / total) * 10000) / 10000 : 0,
      corruptRejections: this.corruptRejections,
      evictions: this.evictions,
    });
  }

  private evictIfNeeded(): void {
    while (this.entries.size > this.maxEntries) {
      let oldestKey: string | undefined;
      let oldestAccess = Number.POSITIVE_INFINITY;
      for (const [k, v] of this.entries.entries()) {
        if (v.lastAccessOrder < oldestAccess) {
          oldestAccess = v.lastAccessOrder;
          oldestKey = k;
        }
      }
      if (!oldestKey) break;
      this.entries.delete(oldestKey);
      this.evictions++;
    }
  }
}
