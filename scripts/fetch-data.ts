// Downloads the AAC corpora (Vertanen and Kristensson) into data/raw and unpacks them.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const RAW = "data/raw";
const FILES = [
  { url: "https://aactext.org/imagine/aac_comm.zip", name: "aac_comm" }, // CC BY 4.0
  { url: "https://aactext.org/comm2/comm2.zip", name: "comm2" }, // CC BY-ND 3.0, used only as a second test set
];

mkdirSync(RAW, { recursive: true });
for (const f of FILES) {
  const zip = join(RAW, `${f.name}.zip`);
  if (!existsSync(zip)) {
    console.log(`downloading ${f.url}`);
    const res = await fetch(f.url);
    if (!res.ok) throw new Error(`${f.url}: HTTP ${res.status}`);
    writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
  }
  execFileSync("unzip", ["-o", "-q", zip, "-d", join(RAW, f.name)]);
}
// These two test sets are not covered by the corpus licence; we do not use them.
for (const f of ["lm_test_switch.txt", "lm_test_comm.txt"]) rmSync(join(RAW, "aac_comm/aac_comm", f), { force: true });
console.log("data/raw ready");
