import {z} from "zod";

import type {Project, ReviewMode} from "@/api/client";

/** One canonical settings destination inside the Artifact Server application. */
export type SettingsRoute =
  | {readonly kind: "projects"}
  | {readonly kind: "project"; readonly projectId: string}
  | {readonly kind: "mcp"}
  | {readonly kind: "webmcp"}
  | {readonly kind: "members"}
  | {readonly kind: "apiKeys"}
  | {readonly kind: "publicLinks"}
  | {readonly kind: "notFound"};

/** Return whether the current document path belongs to the settings mode. */
export function isSettingsPath(pathname: string): boolean {
  return pathname === "/review/settings"
    || pathname.startsWith("/review/settings/");
}

/** Parse one refresh-safe settings URL without guessing a missing identity. */
export function parseSettingsRoute(pathname: string): SettingsRoute {
  if (pathname === "/review/settings" || pathname === "/review/settings/") {
    return {kind: "projects"};
  }
  const segments = pathname.split("/").filter((segment) => segment !== "");
  if (segments[0] !== "review" || segments[1] !== "settings") {
    return {kind: "notFound"};
  }
  if (segments.length === 3) {
    switch (segments[2]) {
      case "projects":
        return {kind: "projects"};
      case "mcp":
        return {kind: "mcp"};
      case "webmcp":
        return {kind: "webmcp"};
      case "members":
        return {kind: "members"};
      case "api-keys":
        return {kind: "apiKeys"};
      case "public-links":
        return {kind: "publicLinks"};
      default:
        return {kind: "notFound"};
    }
  }
  if (segments.length === 4 && segments[2] === "projects") {
    const projectId = parsePathSegment(segments[3]);
    return projectId === null
      ? {kind: "notFound"}
      : {kind: "project", projectId};
  }
  return {kind: "notFound"};
}

/** Build the canonical settings URL for one project. */
export function projectSettingsHref(projectId: string): string {
  return `/review/settings/projects/${encodeURIComponent(projectId)}`;
}

function parsePathSegment(segment: string | undefined): string | null {
  if (segment === undefined || segment === "") return null;
  try {
    const decoded = decodeURIComponent(segment);
    return decoded === "" || decoded.includes("/") ? null : decoded;
  } catch {
    return null;
  }
}

interface ReviewLocation {
  readonly artifactId: string | null;
  /** Follow the artifact's current version instead of one saved version. */
  readonly live?: boolean;
  /** Open read-only: no comments, no annotation. */
  readonly noComments?: boolean;
  readonly mode: ReviewMode | null;
  readonly path: string | null;
  readonly projectId: string | null;
  readonly versionId: string | null;
  readonly view: "focus" | null;
}

/** The `version` value of a Review link that follows the current version. */
export const liveVersion = "latest";

/** The artifact link path a signed-out visitor is shown Review at. */
const artifactLinkPathPattern = /^\/artifacts\/(art_[0-9a-f-]{36})$/iu;

/** The artifact id when the document is the stable artifact link, else null. */
export function artifactLinkId(pathname = window.location.pathname): string | null {
  return artifactLinkPathPattern.exec(pathname)?.[1] ?? null;
}

export function readReviewLocation(query = window.location.search): ReviewLocation {
  const search = new URLSearchParams(query);
  const mode = search.get("mode");
  const version = search.get("version");
  const live = version === liveVersion;
  return {
    artifactId: search.get("artifact"),
    live,
    mode: mode === "annotate" || mode === "interact" ? mode : null,
    noComments: search.get("comments") === "off",
    path: search.get("path"),
    projectId: search.get("project"),
    versionId: live ? null : version,
    view: search.get("view") === "focus" ? "focus" : null,
  };
}

export function reviewHref(location: ReviewLocation): string {
  const search = new URLSearchParams();
  if (location.projectId !== null && location.projectId !== "") {
    search.set("project", location.projectId);
  }
  if (location.artifactId !== null) search.set("artifact", location.artifactId);
  if (location.mode !== null) search.set("mode", location.mode);
  if (location.live === true) search.set("version", liveVersion);
  else if (location.versionId !== null) search.set("version", location.versionId);
  if (location.path !== null) search.set("path", location.path);
  if (location.noComments === true) search.set("comments", "off");
  if (location.view !== null) search.set("view", location.view);
  return search.size === 0 ? "/review" : `/review?${search}`;
}

const returnKey = "artifact-review-return-url";
const reviewReturn = z.object({
  href: z.string(),
  principalId: z.string(),
  file: z.string().nullable(),
  number: z.number().int().positive().nullable(),
});

/** Keep one checked Review destination per tab. Never store arbitrary query parameters. */
export function rememberReview(destination: z.infer<typeof reviewReturn>): void {
  try {
    window.sessionStorage.setItem(returnKey, JSON.stringify(destination));
  } catch {
    // The address bar still tracks Review when site storage is disabled.
  }
}

export function forgetReview(): void {
  try {
    window.sessionStorage.removeItem(returnKey);
  } catch {
    // A sign-out must still complete when site storage is disabled.
  }
}

export function reviewDestination(principalId: string, projects: readonly Project[]) {
  const home = {href: "/review", context: null};
  try {
    const stored = window.sessionStorage.getItem(returnKey);
    if (stored === null) return home;
    const saved = reviewReturn.parse(JSON.parse(stored));
    if (saved.principalId !== principalId) return home;
    const location = readReviewLocation(new URL(saved.href, window.location.origin).search);
    const project = projects.find(({id}) => id === location.projectId);
    // Accept only exact URLs Review itself can construct.
    const href = reviewHref(location);
    if (project === undefined || href !== saved.href) return home;
    const context = saved.number === null || saved.file === null
      ? project.name
      : `v${saved.number} · ${saved.file}`;
    return {href, context};
  } catch {
    return home;
  }
}
