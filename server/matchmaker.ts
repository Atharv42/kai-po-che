import type { ThemeId } from '../src/types/game.ts';
import type { PlayerLoadout } from '../src/types/multiplayer.ts';

export interface QueueEntry {
  socketId: string;
  clientId: string;
  nickname: string;
  loadout: Partial<PlayerLoadout> | undefined;
  joinedAt: number;
}

const MATCH_THEMES: ThemeId[] = ['ahmedabad', 'delhi', 'jaipur'];

export class Matchmaker {
  private queue: QueueEntry[] = [];

  public size(): number {
    return this.queue.length;
  }

  public enqueue(entry: QueueEntry): void {
    // Deduplicate by socketId or persistent guest clientId
    this.queue = this.queue.filter(
      (q) => q.socketId !== entry.socketId && q.clientId !== entry.clientId
    );
    this.queue.push(entry);
  }

  public removeBySocket(socketId: string): boolean {
    const prev = this.queue.length;
    this.queue = this.queue.filter((q) => q.socketId !== socketId);
    return this.queue.length !== prev;
  }

  public popMatchPair(): { p0: QueueEntry; p1: QueueEntry; themeId: ThemeId } | null {
    if (this.queue.length < 2) return null;
    const p0 = this.queue.shift()!;
    const p1 = this.queue.shift()!;
    const themeId = MATCH_THEMES[Math.floor(Math.random() * MATCH_THEMES.length)];
    return { p0, p1, themeId };
  }
}
