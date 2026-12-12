// Test-only: runs Austin's lab scripts, unmodified, in a bare node vm context (no DOM), in the order
// time_machine.html loads them, so plot factories can be checked against direct calls of his code.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createContext, runInContext } from "node:vm";
import { LAB_SCRIPTS } from "@/tm/runtime";

const repo = join(process.cwd(), "..");

export function nodeLab(extra: string[] = []) {
  const ctx = createContext({ console });
  for (const f of [...LAB_SCRIPTS, ...extra])
    runInContext(readFileSync(join(repo, f), "utf8"), ctx, { filename: f });
  return <T = unknown>(name: string) => runInContext(name, ctx) as T;
}

export const readRepoFile = (path: string) => readFileSync(join(repo, path), "utf8");
