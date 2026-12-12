import type { ArchiveAddress } from "./archive-route";

/** A relation return is independent of the current note's sibling directory. */
export interface KnowledgeReadingSnapshot {
  address: ArchiveAddress;
  entryId: string;
  noteId: string;
  tab: string;
  scrollTop: number;
  focusedControlId?: string;
}

export interface KnowledgeCollectionPosition {
  selectedEntryId: string | null;
  windowStart: number;
  focusedControlId?: string;
}

const cleanOffset = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;
const readingKey = (entryId: string, noteId: string) => JSON.stringify([entryId, noteId]);
const copySnapshot = (snapshot: KnowledgeReadingSnapshot): KnowledgeReadingSnapshot => ({
  ...snapshot,
  address: { ...snapshot.address },
  scrollTop: cleanOffset(snapshot.scrollTop),
});

/**
 * Session-local navigation memory. Entries and notes have stable identities;
 * physical slots and record array positions never identify reading positions.
 * Nothing here is written to a share URL or persisted outside this page.
 */
export class KnowledgeNavigation {
  private readonly reading = new Map<string, { tab: string; positions: Map<string, number> }>();
  private readonly collections = new Map<string, KnowledgeCollectionPosition>();
  private readonly sources: KnowledgeReadingSnapshot[] = [];
  private transition = 0;
  private readonly capacity: number;
  private readonly sourceCapacity: number;

  constructor(capacity = 256, sourceCapacity = 32) {
    if (!Number.isInteger(capacity) || capacity < 1 || !Number.isInteger(sourceCapacity) || sourceCapacity < 1) {
      throw new RangeError("Navigation memory capacities must be positive integers.");
    }
    this.capacity = capacity;
    this.sourceCapacity = sourceCapacity;
  }

  rememberReading(entryId: string, noteId: string, tab: string, scrollTop: number): void {
    const key = readingKey(entryId, noteId);
    const state = this.reading.get(key) ?? { tab, positions: new Map<string, number>() };
    state.tab = tab;
    state.positions.set(tab, cleanOffset(scrollTop));
    this.reading.delete(key);
    this.reading.set(key, state);
    this.trim(this.reading);
  }

  readingPosition(entryId: string, noteId: string, tab: string): number {
    return this.reading.get(readingKey(entryId, noteId))?.positions.get(tab) ?? 0;
  }

  readingTab(entryId: string, noteId: string, fallback = "notes"): string {
    return this.reading.get(readingKey(entryId, noteId))?.tab ?? fallback;
  }

  rememberCollection(viewId: string, collectionId: string, position: KnowledgeCollectionPosition): void {
    const key = JSON.stringify([viewId, collectionId]);
    this.collections.delete(key);
    this.collections.set(key, { ...position, windowStart: Math.floor(cleanOffset(position.windowStart)) });
    this.trim(this.collections);
  }

  collectionPosition(viewId: string, collectionId: string): KnowledgeCollectionPosition | undefined {
    const position = this.collections.get(JSON.stringify([viewId, collectionId]));
    return position && { ...position };
  }

  pushRelationSource(snapshot: KnowledgeReadingSnapshot): void {
    this.rememberReading(snapshot.entryId, snapshot.noteId, snapshot.tab, snapshot.scrollTop);
    this.sources.push(copySnapshot(snapshot));
    if (this.sources.length > this.sourceCapacity) this.sources.shift();
  }

  popRelationSource(): KnowledgeReadingSnapshot | undefined {
    const source = this.sources.pop();
    return source && copySnapshot(source);
  }

  get relationSourceCount(): number { return this.sources.length; }

  clearRelationSources(): void { this.sources.length = 0; }

  /** Starting a newer intent invalidates all older asynchronous completions. */
  beginTransition(): number { return ++this.transition; }

  isCurrentTransition(token: number): boolean { return token === this.transition; }

  private trim<T>(items: Map<string, T>): void {
    while (items.size > this.capacity) items.delete(items.keys().next().value!);
  }
}
