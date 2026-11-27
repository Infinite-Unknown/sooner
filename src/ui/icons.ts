// Lucide icons (ISC licence), inlined at build time.
import del from "lucide-static/icons/delete.svg?raw";
import volume from "lucide-static/icons/volume-2.svg?raw";
import play from "lucide-static/icons/play.svg?raw";
import pause from "lucide-static/icons/pause.svg?raw";
import shuffle from "lucide-static/icons/shuffle.svg?raw";
import flag from "lucide-static/icons/flag.svg?raw";
import rotate from "lucide-static/icons/rotate-ccw.svg?raw";
import check from "lucide-static/icons/check.svg?raw";
import circleDot from "lucide-static/icons/circle-dot.svg?raw";
import gauge from "lucide-static/icons/gauge.svg?raw";
import info from "lucide-static/icons/info.svg?raw";

const ICONS: Record<string, string> = {
  delete: del,
  "volume-2": volume,
  play,
  pause,
  shuffle,
  flag,
  "rotate-ccw": rotate,
  check,
  "circle-dot": circleDot,
  gauge,
  info,
};

export function icon(name: string): string {
  const svg = ICONS[name] ?? "";
  return svg
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace("<svg", '<svg class="icon" aria-hidden="true" focusable="false"')
    .replace(/\s(width|height)="24"/g, "");
}
