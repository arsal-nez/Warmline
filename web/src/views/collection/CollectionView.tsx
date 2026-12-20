import { type Bundle, CONDITIONS, ITEM_TYPES } from "@warmline/shared";
import { type FormEvent, useState } from "react";
import { useOptionalSession } from "../../auth.js";
import { callApi } from "../../api.js";
import { isLocal } from "../../local.js";

/** A counted item the AI intake proposes; a volunteer confirms it into stock. */
type ProposedItem = {
  type: Bundle["type"];
  count: number;
  condition: Bundle["condition"];
};

/** Local-mode photo "upload": no network, just a synthetic key to confirm with. */
async function localUpload(file: File): Promise<{ key: string }> {
  return { key: `local/${Date.now()}-${file.name}` };
}

export interface CollectionDeps {
  /** Ask the backend for a presigned PUT, then upload the photo to it. */
  uploadPhoto?: (file: File) => Promise<{ key: string }>;
  /** Confirm counted intake; the single writer creates the bundle. */
  confirm?: (input: {
    pointId: string;
    type: Bundle["type"];
    count: number;
    condition: Bundle["condition"];
    photoKey?: string;
  }) => Promise<{ bundle: Bundle }>;
}

async function defaultUpload(file: File): Promise<{ key: string }> {
  const { url, key } = await callApi<{ url: string; key: string }>(
    "/presigned-upload",
    { contentType: file.type, sizeBytes: file.size },
  );
  await fetch(url, { method: "PUT", headers: { "content-type": file.type }, body: file });
  return { key };
}

async function defaultConfirm(input: {
  pointId: string;
  type: Bundle["type"];
  count: number;
  condition: Bundle["condition"];
  photoKey?: string;
}): Promise<{ bundle: Bundle }> {
  return callApi<{ bundle: Bundle }>("/confirm-intake", input);
}

/** Collection-point view — snap a photo, confirm counted items, stock goes live. */
export function CollectionView({
  pointId: pointIdProp,
  deps,
}: {
  pointId?: string;
  deps?: CollectionDeps;
} = {}) {
  const session = useOptionalSession();
  const pointId = pointIdProp ?? session?.sub ?? "demo-point";
  const upload = deps?.uploadPhoto ?? (isLocal() ? localUpload : defaultUpload);
  const confirm = deps?.confirm ?? defaultConfirm;

  const [bundles, setBundles] = useState<Bundle[]>([]);
  const [type, setType] = useState<Bundle["type"]>("adult-jacket");
  const [count, setCount] = useState(1);
  const [condition, setCondition] = useState<Bundle["condition"]>("good");
  const [photoKey, setPhotoKey] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);

  // AI intake: describe a donation in words, Bedrock (or a local parser) proposes
  // counted items, the volunteer confirms them into stock.
  const [desc, setDesc] = useState("");
  const [proposed, setProposed] = useState<ProposedItem[] | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function suggest(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await callApi<{ items: ProposedItem[]; source: string }>(
        "/propose-intake",
        { text: desc },
      );
      setProposed(res.items);
      setSource(res.source);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not get a suggestion.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmProposed() {
    if (!proposed || proposed.length === 0) return;
    setError(null);
    try {
      const { bundles: created } = await callApi<{ bundles: Bundle[] }>(
        "/confirm-intake",
        { pointId, items: proposed },
      );
      setBundles((prev) => [...prev, ...created]);
      setProposed(null);
      setSource(null);
      setDesc("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not confirm intake.");
    }
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const { key } = await upload(file);
      setPhotoKey(key);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Photo upload failed.");
    }
  }

  async function addItem(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const tempId = `temp-${Date.now()}`;
    const optimistic: Bundle = {
      pointId,
      bundleId: tempId,
      type,
      count,
      condition,
      version: 0,
      claimStatus: "AVAILABLE",
    };
    setBundles((prev) => [...prev, optimistic]);
    try {
      const { bundle } = await confirm({ pointId, type, count, condition, photoKey });
      setBundles((prev) => prev.map((b) => (b.bundleId === tempId ? bundle : b)));
      setPhotoKey(undefined);
    } catch (err) {
      setBundles((prev) => prev.filter((b) => b.bundleId !== tempId));
      setError(err instanceof Error ? err.message : "Could not confirm intake.");
    }
  }

  return (
    <section aria-labelledby="view-title">
      <h1 id="view-title">Collection point</h1>
      <p className="muted">
        Snap a photo of a new donation, confirm the counted items, and your
        stock goes live for every shelter and runner.
      </p>

      <form className="stack" onSubmit={addItem}>
        <label>
          Photo
          <input type="file" accept="image/*" onChange={onPhoto} aria-label="Donation photo" />
        </label>
        {photoKey && <p className="muted">Photo attached ✓</p>}
        <label>
          Item
          <select value={type} onChange={(e) => setType(e.target.value as Bundle["type"])}>
            {ITEM_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          Count
          <input
            type="number"
            min={1}
            value={count}
            onChange={(e) => setCount(Math.max(1, Number(e.target.value)))}
          />
        </label>
        <label>
          Condition
          <select
            value={condition}
            onChange={(e) => setCondition(e.target.value as Bundle["condition"])}
          >
            {CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <button type="submit">Confirm intake</button>
      </form>

      <form className="stack" onSubmit={suggest} aria-label="AI intake">
        <label>
          Or describe the donation — AI logs it
          <textarea
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="e.g. 4 adult jackets good, 2 kids blankets new"
            rows={2}
          />
        </label>
        <button type="submit" disabled={busy || !desc.trim()}>
          {busy ? "Reading…" : "Suggest items"}
        </button>
      </form>

      {proposed && (
        <div className="stack">
          <p className="muted">
            Suggested by{" "}
            {source === "bedrock"
              ? "Bedrock Nova"
              : "the local parser (Bedrock unavailable on this account)"}
            :
          </p>
          <ul aria-label="Suggested items" className="cards">
            {proposed.map((p, i) => (
              <li key={`${p.type}-${i}`} className="card">
                <strong>{`${p.count}× ${p.type}`}</strong>
                <span className="muted">{p.condition}</span>
              </li>
            ))}
            {proposed.length === 0 && (
              <li className="muted">Nothing recognized — try naming item types.</li>
            )}
          </ul>
          {proposed.length > 0 && (
            <button type="button" onClick={() => void confirmProposed()}>
              {`Confirm ${proposed.length} item${proposed.length > 1 ? "s" : ""} → stock`}
            </button>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <ul aria-label="Stock" className="cards">
        {bundles.map((b) => (
          <li key={b.bundleId} className="card">
            <strong>{`${b.count}× ${b.type}`}</strong>
            <span className="muted">{b.condition}</span>
            <span key={b.claimStatus} className={`badge status-${b.claimStatus}`}>
              {b.claimStatus}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
