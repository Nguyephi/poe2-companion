"use client";

import { useId } from "react";
import { Panel } from "@/components/panel";
import { chooseBackdrop, FOLLOW, OFF, PORTRAIT_CLASSES, useBackdropChoice } from "@/lib/backdrop";

/** Which class stands behind the pages. */
export function BackgroundSetting() {
  const choice = useBackdropChoice();
  const id = useId();
  return (
    <section aria-labelledby="background">
      <Panel>
        <h2 id="background" className="mb-2 text-xl font-semibold text-gold">
          Background
        </h2>
        <p id={`${id}-about`} className="max-w-prose">
          Every page but the Build Planner shows a class faintly behind it. Let it follow the build
          you have open, or lock one class.
        </p>
        <label htmlFor={id} className="mt-3 block font-semibold">
          Class shown
        </label>
        <select
          id={id}
          aria-describedby={`${id}-about`}
          className="mt-1 border border-line bg-background px-2 py-1.5"
          value={choice}
          onChange={(event) => chooseBackdrop(event.target.value)}
        >
          <option value={FOLLOW}>Follow the Build Planner</option>
          <optgroup label="Always this class">
            {PORTRAIT_CLASSES.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </optgroup>
          <option value={OFF}>No class</option>
        </select>
      </Panel>
    </section>
  );
}
