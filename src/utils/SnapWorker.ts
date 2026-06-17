export interface WorkerSnapRequest {
  type: 'find-closest';
  sourceId: string;
  candidateIds: string[];
  threshold: number;
  sourceData: Float32Array;
  candidateData: Map<string, Float32Array>;
  sourceBoundingSphere: { cx: number; cy: number; cz: number; r: number } | null;
  candidateBoundingSpheres: Map<string, { cx: number; cy: number; cz: number; r: number } | null>;
  sourcePosition: { x: number; y: number; z: number };
  candidatePositions: Map<string, { x: number; y: number; z: number }>;
  sourceLOD: number;
  candidateLODs: Map<string, number>;
}

export interface WorkerSnapResponse {
  type: 'find-closest-result';
  sourceId: string;
  result: {
    targetId: string;
    minDistance: number;
    closestSourcePoint: [number, number, number];
    closestTargetPoint: [number, number, number];
    matchedEdgeIndex: number;
  } | null;
  computeTimeMs: number;
}

const ctx = self as unknown as Worker;

ctx.onmessage = (event: MessageEvent<WorkerSnapRequest>) => {
  const req = event.data;

  if (req.type === 'find-closest') {
    const start = performance.now();

    const sourceArr = req.sourceData;
    const srcMaxVerts = req.sourceLOD;
    const srcVertCount = Math.min(srcMaxVerts, sourceArr.length / 3);
    const srcStep = Math.max(1, Math.floor((sourceArr.length / 3) / srcVertCount));

    let bestTarget: WorkerSnapResponse['result'] = null;
    let bestDist = req.threshold * req.threshold;

    const srcPos = req.sourcePosition;

    for (const targetId of req.candidateIds) {
      const tgtBs = req.candidateBoundingSpheres.get(targetId);
      const srcBs = req.sourceBoundingSphere;
      if (tgtBs && srcBs) {
        const tgtPos = req.candidatePositions.get(targetId);
        if (tgtPos) {
          const dx = (srcBs.cx + srcPos.x) - (tgtBs.cx + tgtPos.x);
          const dy = (srcBs.cy + srcPos.y) - (tgtBs.cy + tgtPos.y);
          const dz = (srcBs.cz + srcPos.z) - (tgtBs.cz + tgtPos.z);
          const centerDist = Math.sqrt(dx * dx + dy * dy + dz * dz);
          const minPossible = centerDist - srcBs.r - tgtBs.r;
          if (minPossible > req.threshold) continue;
        }
      }

      const targetArr = req.candidateData.get(targetId);
      if (!targetArr) continue;

      const tgtMaxVerts = req.candidateLODs.get(targetId) ?? 16;
      const tgtVertCount = Math.min(tgtMaxVerts, targetArr.length / 3);
      const tgtStep = Math.max(1, Math.floor((targetArr.length / 3) / tgtVertCount));

      let localMinD = bestDist;
      let localSrcIdx = 0;
      let localTgtIdx = 0;

      let earlyExit = false;
      for (let si = 0; si < srcVertCount && !earlyExit; si++) {
        const sIdx = si * srcStep * 3;
        if (sIdx + 2 >= sourceArr.length) break;
        const sx = sourceArr[sIdx];
        const sy = sourceArr[sIdx + 1];
        const sz = sourceArr[sIdx + 2];

        for (let ti = 0; ti < tgtVertCount; ti++) {
          const tIdx = ti * tgtStep * 3;
          if (tIdx + 2 >= targetArr.length) break;
          const dx = sx - targetArr[tIdx];
          const dy = sy - targetArr[tIdx + 1];
          const dz = sz - targetArr[tIdx + 2];
          const d = dx * dx + dy * dy + dz * dz;
          if (d < localMinD) {
            localMinD = d;
            localSrcIdx = si * srcStep;
            localTgtIdx = ti * tgtStep;
            if (d < 0.01) {
              earlyExit = true;
              break;
            }
          }
        }
      }

      if (localMinD < bestDist) {
        const realDist = Math.sqrt(localMinD);
        if (realDist < req.threshold) {
          bestDist = localMinD;
          const sBase = localSrcIdx * 3;
          const tBase = localTgtIdx * 3;
          bestTarget = {
            targetId,
            minDistance: realDist,
            closestSourcePoint: [sourceArr[sBase], sourceArr[sBase + 1], sourceArr[sBase + 2]],
            closestTargetPoint: [targetArr[tBase], targetArr[tBase + 1], targetArr[tBase + 2]],
            matchedEdgeIndex: 0,
          };
        }
      }
    }

    const computeTimeMs = performance.now() - start;

    const response: WorkerSnapResponse = {
      type: 'find-closest-result',
      sourceId: req.sourceId,
      result: bestTarget,
      computeTimeMs,
    };

    ctx.postMessage(response);
  }
};
