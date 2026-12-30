"""Exact 160 nearest neighbours (cosine) for every exported image. Runs on this PC only.

  python knn.py <export folder>

Writes neighbors_idx.i32 (N x 160, row numbers) and neighbors_sim.f32 (N x 160)
next to the export. Resumable: finished blocks are recorded in knn_progress.txt.
"""
import os, sys, time
import numpy as np
from concurrent.futures import ThreadPoolExecutor

K = 160
BLOCK = 512
DIM = 768

folder = sys.argv[1]
emb_path = os.path.join(folder, "embeddings.f32")
n = os.path.getsize(emb_path) // (4 * DIM)
print(f"{n} images", flush=True)

X = np.fromfile(emb_path, dtype=np.float32).reshape(n, DIM)
X /= np.linalg.norm(X, axis=1, keepdims=True).clip(1e-12)
XT = np.ascontiguousarray(X.T)

idx_path = os.path.join(folder, "neighbors_idx.i32")
sim_path = os.path.join(folder, "neighbors_sim.f32")
prog_path = os.path.join(folder, "knn_progress.txt")
mode = "r+" if os.path.exists(idx_path) and os.path.getsize(idx_path) == n * K * 4 else "w+"
IDX = np.memmap(idx_path, dtype=np.int32, mode=mode, shape=(n, K))
SIM = np.memmap(sim_path, dtype=np.float32, mode=mode, shape=(n, K))
done = set(map(int, open(prog_path).read().split())) if mode == "r+" and os.path.exists(prog_path) else set()

def work(start):
    stop = min(start + BLOCK, n)
    S = X[start:stop] @ XT                      # (B, n) cosine similarities
    S[np.arange(stop - start), np.arange(start, stop)] = -2.0   # never your own neighbour
    part = np.argpartition(S, n - K, axis=1)[:, n - K:]          # K best, unordered
    vals = np.take_along_axis(S, part, axis=1)
    order = np.argsort(-vals, axis=1)
    IDX[start:stop] = np.take_along_axis(part, order, axis=1)
    SIM[start:stop] = np.take_along_axis(vals, order, axis=1)
    return start

starts = [s for s in range(0, n, BLOCK) if s not in done]
t0 = time.time()
with ThreadPoolExecutor(max_workers=4) as pool, open(prog_path, "a") as prog:
    for i, s in enumerate(pool.map(work, starts)):
        prog.write(f"{s}\n"); prog.flush()
        if i % 20 == 0:
            rate = (i + 1) / (time.time() - t0)
            print(f"block {i+1}/{len(starts)}  ~{(len(starts)-i-1)/rate/60:.1f} min left", flush=True)
IDX.flush(); SIM.flush()
print(f"done in {(time.time()-t0)/60:.1f} min", flush=True)
