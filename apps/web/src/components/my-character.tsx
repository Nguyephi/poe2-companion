"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { useCharacter } from "./character-provider";
import { Equipment } from "./equipment";
import { Panel } from "./panel";
import { sourceLabel } from "@/lib/synced-label";
import { useEquipped } from "@/lib/use-equipped";

function ImportForm({ onDone, onCancel }: { onDone(): void; onCancel?: () => void }) {
  const { importCode } = useCharacter();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const id = useId();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await importCode(code);
      onDone();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The import failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label htmlFor={id} className="font-semibold">
        PoB2 code
      </label>
      {/* No name, so a submit before the script runs cannot put the code in the address. */}
      <textarea
        id={id}
        rows={3}
        value={code}
        onChange={(event) => setCode(event.target.value)}
        autoComplete="off"
        spellCheck={false}
        className="w-full border border-line bg-background p-2 text-sm break-all"
      />
      <p className="text-sm text-muted">
        In PoB2, import your character, then open Import/Export Build and choose Generate. The code
        is read in your browser and is not sent anywhere.{" "}
        <Link href="/#pob2" className="text-gold underline">
          New to PoB2?
        </Link>
      </p>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <p className="flex gap-3">
        <button type="submit" className="btn" disabled={busy}>
          Import
        </button>
        {onCancel && (
          <button type="button" className="btn btn-quiet" onClick={onCancel}>
            Cancel
          </button>
        )}
      </p>
    </form>
  );
}

export function MyCharacter() {
  const { character, remove } = useCharacter();
  const [replacing, setReplacing] = useState(false);
  const { build, importedAt, source } = character ?? {};
  const equipped = useEquipped(build);

  const facts = build
    ? [
        ["Class", build.className],
        ["Ascendancy", build.ascendancy],
        ["Level", build.level],
        ["League", build.league],
        ["Main skill", build.mainSkill],
        ["Passive nodes", build.passiveNodeIds.length],
      ].filter(([, value]) => value !== null)
    : [];

  return (
    <section aria-labelledby="my-character" className="mt-12">
      <Panel>
        <h2 id="my-character" className="mb-4 text-xl font-semibold text-gold">
          My character
        </h2>
        {!build || !importedAt || replacing ? (
          <ImportForm
            onDone={() => setReplacing(false)}
            onCancel={character ? () => setReplacing(false) : undefined}
          />
        ) : (
          <>
            <dl className="mb-5 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
              {facts.map(([name, value]) => (
                <div key={name}>
                  <dt className="text-sm text-muted">{name}</dt>
                  <dd className="font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <Equipment equipped={equipped} />
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">
                {source ? sourceLabel(source, importedAt) : null}
              </p>
              <p className="flex gap-3">
                <button type="button" className="btn btn-quiet" onClick={() => setReplacing(true)}>
                  Replace
                </button>
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => {
                    setReplacing(false);
                    remove();
                  }}
                >
                  Remove
                </button>
              </p>
            </div>
          </>
        )}
      </Panel>
    </section>
  );
}
