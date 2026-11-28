import { presetA } from "./presetA";
import { presetB } from "./presetB";
import { presetC } from "./presetC";
import { presetD } from "./presetD";
import { presetE } from "./presetE";
import type { Preset } from "./types";

export type { Preset, PresetExpected } from "./types";

/** Registry: drives the preset bar, the API's presetId enum, and the test suite. */
export const PRESETS: readonly Preset[] = [presetA, presetB, presetC, presetD, presetE].sort((a, b) => a.order - b.order);

export const PRESET_IDS = PRESETS.map((p) => p.id) as [string, ...string[]];

export function getPreset(id: string): Preset | undefined {
  return PRESETS.find((p) => p.id === id);
}
