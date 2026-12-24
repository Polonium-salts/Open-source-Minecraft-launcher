import { Service, type Context } from "@cordisjs/core";
import type { DownloadHistoryRecord } from "../../lib/types.ts";
import { Snapshot } from "./snapshot.ts";
import "../types.ts";

const HISTORY_STORAGE_KEY = "cobble.download-history.v1";

function loadDownloadHistory(): DownloadHistoryRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DownloadHistoryRecord[]).slice(0, 40) : [];
  } catch {
    return [];
  }
}

export class HistoryService extends Service {
  readonly records = new Snapshot(loadDownloadHistory());

  constructor(ctx: Context) { super(ctx, "downloadHistory", true); }

  private save(records: DownloadHistoryRecord[]) {
    try { localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(records)); }
    catch { /* In-memory history remains available without storage. */ }
    this.records.publish(records);
  }

  add(record: DownloadHistoryRecord) {
    const prev = this.records.read().filter(entry =>
      entry.status !== "paused" || entry.versionId !== record.versionId);
    this.save([record, ...prev].slice(0, 40));
  }

  remove(id: string) { this.save(this.records.read().filter(entry => entry.id !== id)); }
  clear() { this.save([]); }
}
