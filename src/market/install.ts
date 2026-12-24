import { rm } from "node:fs/promises";
import { basename, join } from "node:path";
import { readSource } from "./adapters/index.ts";
import { type ConvertError, convert } from "./converter/convert.ts";
import { foldSegment } from "./converter/naming.ts";
import type { Rewrite } from "./converter/rewrite.ts";
import { verifySkills } from "./converter/verify.ts";
import { log } from "./log.ts";
import { findPack, type PackRecord, scanPackDir, upsertPack } from "./packs.ts";
import type { SettingsStore } from "./registry/settings.ts";
import { fetchSource } from "./source.ts";

/** A source identifier reduced to the one directory name its pack lives in. */
export function slugFor(source: string): string {
  const trimmed = source.replace(/^git\+/, "").replace(/\.git$/, "");
  const withoutScheme = trimmed.replace(/^[a-z]+:\/\//, "").replace(/^github\.com\//, "");
  const withoutRef = withoutScheme.replace(/@[^/]+$/, "");
  const segments = withoutRef.split(/[/\\]/).filter((part) => part.length > 0);
  const isPath =
    withoutRef.includes("\\") || withoutRef.startsWith("/") || /^[a-zA-Z]:/.test(withoutRef);
  const last = isPath ? (segments.at(-1) ?? "") : segments.slice(-2).join("-");
  return foldSegment(last.length === 0 ? basename(withoutRef) : last);
}

/** What every install needs to convert an already-materialised source tree. */
export interface InstallInput {
  /** What the user typed, normalised — recorded so `market update` can fetch it again. */
  source: string;
  /** Prefix the user configured: every artefact name starts with `<prefix>-`. Required in input. */
  prefix: string;
  /** Where the source tree is right now: a clone, or a local directory the user pointed at. */
  sourceDir: string;
  commit: string;
  ref?: string;
  /** Market root; the pack becomes `<root>/<slug>`. */
  root: string;
  settings: SettingsStore;
  adapter?: string;
  /** Only these plugins of the source; every plugin when omitted. */
  plugins?: readonly string[];
  pin?: string;
  /** Names the user already owns and no pack may take. */
  existing?: { skills?: readonly string[]; prompts?: readonly string[] };
  now?: () => Date;
}

/** The user-facing entry point: fetch the source first, then install from its tree. */
export interface InstallRequest extends Omit<InstallInput, "sourceDir" | "commit" | "ref"> {
  cacheRoot: string;
}

/** What an install produced. The rewrite log and the skipped entries are reported, not stored. */
export interface InstallOutcome {
  record: PackRecord;
  packDir: string;
  /** Where the pack's trees live, as the extension's manifest globs resolve them. */
  generated: string;
  plugins: number;
  skills: number;
  prompts: number;
  rewrites: readonly Rewrite[];
  errors: readonly ConvertError[];
}

export async function installSource(request: InstallRequest): Promise<InstallOutcome> {
  log.info("source fetch start", { source: request.source });
  const fetched = await fetchSource(request.source, request.cacheRoot);
  log.info("source fetched", { source: request.source, dir: fetched.dir, commit: fetched.commit });
  return installFromDir({
    ...request,
    sourceDir: fetched.dir,
    commit: fetched.commit,
    ...(fetched.ref === undefined ? {} : { ref: fetched.ref }),
  });
}

/**
 * Convert one source tree into one pack: read it, convert it, record it in the registry, and
 * register the bridge package in settings. A re-install keeps `installedAt` and the pin, so an
 * update reads as an update rather than a fresh install.
 */
export async function installFromDir(input: InstallInput): Promise<InstallOutcome> {
  const slug = slugFor(input.source);
  const packDir = join(input.root, slug);

  const model = await readSource(input.sourceDir, {
    ...(input.adapter === undefined ? {} : { adapter: input.adapter }),
    ...(input.plugins === undefined ? {} : { plugins: input.plugins }),
  });

  log.info("source read", {
    source: input.source,
    adapter: model.adapter,
    plugins: model.plugins.length,
    skills: model.plugins.reduce((count, plugin) => count + plugin.skills.length, 0),
    commands: model.plugins.reduce((count, plugin) => count + plugin.commands.length, 0),
  });
  const result = await convert(model, {
    prefix: input.prefix,
    skillsDir: join(packDir, "generated", "skills"),
    promptsDir: join(packDir, "generated", "prompts"),
    ...(input.existing === undefined ? {} : { existing: input.existing }),
  });

  if (result.skills.length === 0 && result.commands.length === 0) {
    throw new Error(
      `${input.source} produced no skills or commands; nothing was installed (${result.errors
        .map((error) => `${error.source}: ${error.message}`)
        .join("; ")})`,
    );
  }

  const skillsDir = join(packDir, "generated", "skills");
  const problems = verifySkills(
    skillsDir,
    result.skills.map((skill) => skill.name),
  );
  for (const problem of problems) {
    log.error("skill unreadable", { skill: problem.skill, message: problem.message });
  }
  if (problems.length > 0) {
    await rm(packDir, { recursive: true, force: true });
    throw new Error(
      `${input.source} wrote skills pi cannot load; nothing was installed (${problems
        .map((problem) => `${problem.skill}: ${problem.message}`)
        .join("; ")})`,
    );
  }
  const timestamp = (input.now?.() ?? new Date()).toISOString();
  const previous = await findPack(input.root, slug);
  const pin = input.pin ?? previous?.pin;
  const record: PackRecord = {
    slug,
    source: input.source,
    prefix: input.prefix,
    adapter: model.adapter,
    commit: input.commit,
    ...(input.ref === undefined ? {} : { ref: input.ref }),
    ...(pin === undefined ? {} : { pin }),
    installedAt: previous?.installedAt ?? timestamp,
    updatedAt: timestamp,
  };

  await upsertPack(input.root, record);
  const artifacts = await scanPackDir(packDir);
  log.info("pack installed", {
    slug,
    packDir,
    skills: artifacts.skills.length,
    prompts: artifacts.prompts.length,
  });

  return {
    record,
    packDir,
    generated: join(packDir, "generated"),
    plugins: model.plugins.length,
    skills: artifacts.skills.length,
    prompts: artifacts.prompts.length,
    rewrites: [
      ...result.skills.flatMap((skill) => skill.rewrites),
      ...result.commands.flatMap((command) => command.rewrites),
    ],
    errors: result.errors,
  };
}
