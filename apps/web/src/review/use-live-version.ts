import { useCallback, useEffect, useRef, useState } from "react";

import { api, ApiError, type ArtifactDetails } from "@/api/client";
import { useCommentPoll } from "@/components/comments/comment-poll";

/** What the Review shell tells the live follower on every render. */
export interface LiveVersionInput {
  readonly artifactId: string | null;
  readonly details: ArtifactDetails | null;
  /** A comment draft is open; switching now would move it off its version. */
  readonly draftOpen: boolean;
  readonly live: boolean;
  /** Keep the newer artifact details without touching the selected version. */
  readonly onDetails: (details: ArtifactDetails) => void;
  /** Show the given current version in place of the selected one. */
  readonly onSwitch: (details: ArtifactDetails) => void;
  readonly projectId: string;
  readonly selectedVersionId: string | null;
}

export interface LiveVersionState {
  /** Switch to the held version now, as the "Update" control does. */
  readonly apply: () => void;
  /** The version number held back by an open draft, if any. */
  readonly pendingNumber: number | null;
  /** The artifact is gone or no longer readable; following stopped. */
  readonly unavailable: boolean;
}

/**
 * Follow an artifact's current version while Review is live. The check rides
 * the comment poll's 7-second, visibility-aware schedule, compares version ids
 * (never numbers, so a restored older version is followed too), and holds the
 * switch while a comment draft is open.
 */
export function useLiveVersion(input: LiveVersionInput): LiveVersionState {
  const {artifactId, details, draftOpen, live, onSwitch, selectedVersionId} = input;
  const [unavailable, setUnavailable] = useState(false);
  const latest = useRef(input);
  latest.current = input;

  useEffect(() => {
    setUnavailable(false);
  }, [artifactId, live]);

  const refresh = useCallback(async (): Promise<void> => {
    const requested = latest.current;
    if (!requested.live || requested.artifactId === null || requested.projectId === "") return;
    try {
      const loaded = await api.artifact(requested.projectId, requested.artifactId);
      const now = latest.current;
      if (!now.live || now.artifactId !== loaded.artifact.id) return;
      const previous = now.details;
      if (
        previous === null
        || previous.current.version.id !== loaded.current.version.id
        || JSON.stringify(previous.artifact) !== JSON.stringify(loaded.artifact)
      ) {
        now.onDetails(loaded);
      }
    } catch (caught) {
      if (caught instanceof ApiError && [403, 404, 410].includes(caught.status)) setUnavailable(true);
    }
  }, []);

  useCommentPoll(refresh, live && artifactId !== null && details !== null && !unavailable);

  const current = details !== null && details.artifact.id === artifactId ? details : null;
  const behind = live
    && current !== null
    && selectedVersionId !== null
    && current.current.version.id !== selectedVersionId;

  useEffect(() => {
    if (behind && !draftOpen && current !== null) onSwitch(current);
  }, [behind, current, draftOpen, onSwitch]);

  return {
    apply: () => {
      if (behind && current !== null) onSwitch(current);
    },
    pendingNumber: behind && draftOpen && current !== null ? current.current.version.number : null,
    unavailable,
  };
}
