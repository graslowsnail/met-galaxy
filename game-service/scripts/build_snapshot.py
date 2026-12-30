"""Freeze the sample game data: cards, 72 nearest neighbours each, and puzzle pairs.

  python build_snapshot.py <export folder with neighbours> <output json>

Edge i -> j means j is among i's 72 nearest. Puzzles are pairs with an exact par of
5 or 6 clicks, both ends in the main strongly connected group.

Also writes vectors.i8 next to the output: every image vector as small whole numbers, in the same
order as the cards. The game service uses it to rank the collection by closeness to a target.
"""
import json, sys, os
import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components, shortest_path

K = 72
folder, out_path = sys.argv[1], sys.argv[2]
meta = [json.loads(l) for l in open(os.path.join(folder, "meta.jsonl"), encoding="utf8")]
n = len(meta)
IDX = np.memmap(os.path.join(folder, "neighbors_idx.i32"), dtype=np.int32, mode="r", shape=(n, 160))[:, :K]

G = csr_matrix((np.ones(n * K, np.int8), (np.repeat(np.arange(n), K), IDX.ravel())), shape=(n, n))
_, lab = connected_components(G, directed=True, connection="strong")
big = np.bincount(lab).argmax()
main = lab == big

def graph_url(m):
    u = m.get("localImageUrl")
    return u.replace("/full.webp", "/graph.webp") if u else (m.get("primaryImageSmall") or m.get("primaryImage"))

def card(m):
    return {"id": m["artworkId"], "title": m["title"], "artist": m["artist"], "date": m["date"],
            "medium": m["medium"], "department": m["department"], "classification": m["classification"],
            "culture": m["culture"], "objectId": m["objectId"],
            "highlight": bool(m["isHighlight"]), "hasDescription": bool(m["hasDescription"]),
            "img": graph_url(m), "full": m.get("localImageUrl")}

cards = [card(m) for m in meta]
rng = np.random.default_rng(2026)

def readable(c):
    """Easy to recognise: a short English title, no mixed-language 'a|b|c' strings, a named or at least
    not 'Unidentified' maker, and no leading non-Latin text."""
    t = c["title"] or ""
    a = (c["artist"] or "").lower()
    return (3 <= len(t) <= 60 and "|" not in t and "&" not in t and "<" not in t and t.isascii()
            and not a.startswith(("unidentified", "anonymous")))

def good(i):  # a fair, interesting endpoint: in the main group, has a readable title and a picture
    return main[i] and cards[i]["img"] and readable(cards[i])

# Start points: highlights with a description first, then anything with a description.
pri = [i for i in range(n) if good(i) and cards[i]["highlight"] and cards[i]["hasDescription"]]
sec = [i for i in range(n) if good(i) and cards[i]["hasDescription"] and i not in set(pri)]
rng.shuffle(sec)
starts = (pri + sec)[:150]
D = shortest_path(G, method="D", directed=True, unweighted=True, indices=starts)

puzzles, used = [], set()
for r, s in enumerate(starts):
    cand = [t for t in np.flatnonzero((D[r] >= 5) & (D[r] <= 6)) if good(t) and t not in used
            and cards[t]["hasDescription"] and cards[t]["classification"] != cards[s]["classification"]]
    if not cand:
        continue
    cand.sort(key=lambda t: (not cards[t]["highlight"], rng.random()))
    t = int(cand[0])
    used.add(t); used.add(s)
    puzzles.append({"start": cards[s]["id"], "target": cards[t]["id"], "par": int(D[r][t])})
    if len(puzzles) >= 60:
        break
rng.shuffle(puzzles)

snap = {"k": K, "cards": cards, "neighbors": IDX.tolist(), "puzzles": puzzles}
json.dump(snap, open(out_path, "w"), separators=(",", ":"))
E = np.fromfile(os.path.join(folder, "embeddings.f32"), dtype=np.float32).reshape(n, -1)
E /= np.linalg.norm(E, axis=1, keepdims=True).clip(1e-12)
np.round(E / np.abs(E).max() * 127).astype(np.int8).tofile(os.path.join(os.path.dirname(out_path), "vectors.i8"))
print(f"{n} cards, {len(puzzles)} puzzles, main group {main.sum()} ({100*main.mean():.1f}%), "
      f"{os.path.getsize(out_path)/1e6:.1f} MB")
print("par counts:", {p: sum(1 for x in puzzles if x['par'] == p) for p in (5, 6)})
