import type { WorkerSnapRequest, WorkerSnapResponse } from './SnapWorker';
import type { MagneticSnapEngine } from './MagneticSnapEngine';

class SnapWorkerManager {
  private worker: Worker | null = null;
  private pendingResolve: ((response: WorkerSnapResponse) => void) | null = null;
  private lastRequestTime = 0;
  private minIntervalMs = 50;
  private pendingRequest: WorkerSnapRequest | null = null;
  private running = false;

  public init(): void {
    if (this.worker) return;
    try {
      this.worker = new Worker(
        new URL('./SnapWorker.ts', import.meta.url),
        { type: 'module', name: 'snap-worker' }
      );
      this.worker.onmessage = (event: MessageEvent<WorkerSnapResponse>) => {
        if (this.pendingResolve) {
          this.pendingResolve(event.data);
          this.pendingResolve = null;
        }
        this.running = false;
        this.trySendPending();
      };
      this.worker.onerror = (err) => {
        console.error('[SnapWorker] Worker error:', err);
        if (this.pendingResolve) {
          this.pendingResolve({
            type: 'find-closest-result',
            sourceId: this.pendingRequest?.sourceId ?? '',
            result: null,
            computeTimeMs: 0,
          });
          this.pendingResolve = null;
        }
        this.running = false;
      };
    } catch (e) {
      console.warn('[SnapWorker] Worker creation failed, will fallback to main thread:', e);
    }
  }

  public requestSnapCheck(
    engine: MagneticSnapEngine,
    sourceId: string,
    candidateIds: string[],
    threshold: number
  ): Promise<WorkerSnapResponse> {
    return new Promise((resolve) => {
      if (!this.worker) {
        resolve(this.fallbackMainThread(engine, sourceId, candidateIds, threshold));
        return;
      }

      const sourceData = engine.getWorldEdgeData(sourceId);
      if (!sourceData) {
        resolve({
          type: 'find-closest-result',
          sourceId,
          result: null,
          computeTimeMs: 0,
        });
        return;
      }

      const candidateData = new Map<string, Float32Array>();
      const candidateBoundingSpheres = new Map<string, { cx: number; cy: number; cz: number; r: number } | null>();
      const candidatePositions = new Map<string, { x: number; y: number; z: number }>();
      const candidateLODs = new Map<string, number>();

      for (const cid of candidateIds) {
        const data = engine.getWorldEdgeData(cid);
        if (data) candidateData.set(cid, data);
      }

      const req: WorkerSnapRequest = {
        type: 'find-closest',
        sourceId,
        candidateIds,
        threshold,
        sourceData,
        candidateData,
        sourceBoundingSphere: null,
        candidateBoundingSpheres,
        sourcePosition: { x: 0, y: 0, z: 0 },
        candidatePositions,
        sourceLOD: 32,
        candidateLODs,
      };

      this.pendingRequest = req;
      this.pendingResolve = resolve;
      this.trySendPending();
    });
  }

  private trySendPending(): void {
    if (!this.pendingRequest || !this.worker || this.running) return;

    const now = performance.now();
    if (now - this.lastRequestTime < this.minIntervalMs) return;

    this.running = true;
    this.lastRequestTime = now;
    const req = this.pendingRequest;
    this.pendingRequest = null;

    this.worker.postMessage(req, this.collectTransferables(req));
  }

  private collectTransferables(req: WorkerSnapRequest): Transferable[] {
    const transferables: Transferable[] = [];
    if (req.sourceData.buffer.byteLength > 0) {
      transferables.push(req.sourceData.buffer);
    }
    for (const data of req.candidateData.values()) {
      if (data.buffer.byteLength > 0) {
        transferables.push(data.buffer);
      }
    }
    return transferables;
  }

  private fallbackMainThread(
    engine: MagneticSnapEngine,
    sourceId: string,
    candidateIds: string[],
    threshold: number
  ): WorkerSnapResponse {
    const start = performance.now();
    const candidate = engine.findClosestCandidate(sourceId, candidateIds, threshold);
    const computeTimeMs = performance.now() - start;

    if (!candidate) {
      return { type: 'find-closest-result', sourceId, result: null, computeTimeMs };
    }

    return {
      type: 'find-closest-result',
      sourceId,
      result: {
        targetId: candidate.targetId,
        minDistance: candidate.minDistance,
        closestSourcePoint: [candidate.closestSourcePoint.x, candidate.closestSourcePoint.y, candidate.closestSourcePoint.z],
        closestTargetPoint: [candidate.closestTargetPoint.x, candidate.closestTargetPoint.y, candidate.closestTargetPoint.z],
        matchedEdgeIndex: candidate.matchedEdgeIndex,
      },
      computeTimeMs,
    };
  }

  public destroy(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.pendingResolve = null;
    this.pendingRequest = null;
    this.running = false;
  }
}

export const snapWorkerManager = new SnapWorkerManager();
