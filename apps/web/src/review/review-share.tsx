import {
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  Globe02Icon,
  SecurityLockIcon,
  Share01Icon,
} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import {Popover} from "@base-ui/react/popover";
import {useEffect, useRef, useState} from "react";

import type {ArtifactDetails, ArtifactVersion, Principal, ReviewMode} from "@/api/client";
import {CopyField} from "./copy-field.tsx";
import {ShareAccess} from "./review-share-access.tsx";
import {AgentReview} from "./review-share-agent.tsx";

type ShareScreen = "access" | "agents" | "links" | "overview";

interface ReviewShareControlProps {
  readonly canManageAccess: boolean;
  readonly details: ArtifactDetails | null;
  readonly initialMode: ReviewMode | null;
  readonly onArtifactChanged: (artifact: ArtifactDetails["artifact"]) => void;
  readonly onRefresh: () => Promise<void>;
  readonly principal: Principal;
  readonly selectedPath: string | null;
  readonly selectedVersion: ArtifactVersion | null;
  readonly triggerClassName: string;
}

/** Both headers offer the same stable link, exact-version Review link and raw entry URL. */
export function ReviewShareControl({
  canManageAccess, details, initialMode, onArtifactChanged, onRefresh, principal, selectedPath,
  selectedVersion, triggerClassName,
}: ReviewShareControlProps) {
  const [open, setOpen] = useState(false);
  const [screen, setScreen] = useState<ShareScreen>("overview");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [allowComments, setAllowComments] = useState(true);
  const heading = useRef<HTMLHeadingElement>(null);
  const backTo = useRef<"agents" | "access" | "links" | null>(null);
  const manage = useRef<HTMLButtonElement>(null);
  const agents = useRef<HTMLButtonElement>(null);
  const links = useRef<HTMLButtonElement>(null);

  const updateOpen = (next: boolean): void => {
    if (busy && !next) return;
    if (next) {
      backTo.current = null;
      setScreen("overview");
      setNotice(null);
      setAllowComments(true);
    }
    setOpen(next);
  };

  useEffect(() => {
    if (screen === "overview") {
      if (backTo.current === "access") manage.current?.focus();
      if (backTo.current === "agents") agents.current?.focus();
      if (backTo.current === "links") links.current?.focus();
      return;
    }
    heading.current?.focus();
  }, [screen]);

  const release = details?.current;
  const path = selectedPath !== null && selectedVersion?.manifest.entries.some((entry) => entry.path === selectedPath)
    ? selectedPath
    : null;
  const reviewLink = selectedVersion === null ? "" : exactReviewLink(selectedVersion, path, initialMode);
  const isPublic = details?.artifact.accessSetting === "public_link";
  const restricted = details?.artifact.accessSetting === "restricted";
  const audience = isPublic ? "Anyone with the link" : restricted ? "Only the owner and admins" : "Signed-in members";
  const isCurrent = selectedVersion?.version.id === release?.version.id;
  const overview = screen === "overview";
  const showOverview = (): void => setScreen("overview");
  const openScreen = (next: "access" | "agents" | "links"): void => {
    setNotice(null);
    backTo.current = next;
    setScreen(next);
  };

  return (
    <Popover.Root modal open={open} onOpenChange={updateOpen}>
      <Popover.Trigger
        render={(
          <button
            aria-label="Share"
            className={triggerClassName}
            disabled={details === null || selectedVersion === null}
            type="button"
          />
        )}
      >
        <HugeiconsIcon aria-hidden="true" icon={Share01Icon} strokeWidth={1.8} />
        <span className="as-button__label">Share</span>
      </Popover.Trigger>
      {details === null || selectedVersion === null || release === undefined ? null : (
        <Popover.Portal>
          <Popover.Backdrop className="as-share-backdrop" />
          <Popover.Positioner align="end" className="as-share-positioner" sideOffset={8}>
            <Popover.Popup
              aria-label="Share artifact"
              className="as-share-popover"
              initialFocus={heading}
            >
              <header className="as-share-popover__header">
                {overview ? null : (
                  <button
                    aria-label="Back to Share"
                    className="as-icon-button"
                    disabled={busy}
                    onClick={showOverview}
                    type="button"
                  >
                    <HugeiconsIcon aria-hidden="true" icon={ArrowLeft01Icon} strokeWidth={1.8} />
                  </button>
                )}
                <div>
                  <h2 ref={heading} tabIndex={-1}>
                    {overview
                      ? details.artifact.name
                      : screen === "access" ? "Artifact access" : screen === "links" ? "Other links" : "Review with an agent"}
                  </h2>
                  {overview ? null : <p>{details.artifact.name}</p>}
                </div>
                <Popover.Close aria-label="Close Share" className="as-icon-button" disabled={busy}>
                  <HugeiconsIcon aria-hidden="true" icon={Cancel01Icon} strokeWidth={1.8} />
                </Popover.Close>
              </header>

              {overview ? (
                <div className="as-share-overview">
                  <section className="as-share-main">
                    <div className="as-share-main__row">
                      {canManageAccess ? (
                        <button
                          aria-label={`${audience}, manage access`}
                          className="as-share-audience-trigger"
                          onClick={() => openScreen("access")}
                          ref={manage}
                          type="button"
                        >
                          <span aria-hidden="true" className="as-share-audience-trigger__icon">
                            <HugeiconsIcon icon={isPublic ? Globe02Icon : SecurityLockIcon} size={15} strokeWidth={1.8} />
                          </span>
                          {audience}
                          <HugeiconsIcon aria-hidden="true" icon={ArrowDown01Icon} size={14} strokeWidth={1.8} />
                        </button>
                      ) : (
                        <span className="as-share-audience-trigger" data-static="true">
                          <span aria-hidden="true" className="as-share-audience-trigger__icon">
                            <HugeiconsIcon icon={isPublic ? Globe02Icon : SecurityLockIcon} size={15} strokeWidth={1.8} />
                          </span>
                          {audience}
                        </span>
                      )}
                      <CopyField
                        action={isPublic ? "Copy link" : "Copy private link"}
                        compact
                        label="Link"
                        primary
                        value={liveLink(details.links.artifact, allowComments)}
                      />
                    </div>
                    <label className="as-share-switch">
                      <input
                        checked={allowComments}
                        onChange={(event) => setAllowComments(event.currentTarget.checked)}
                        role="switch"
                        type="checkbox"
                      />
                      <span>Allow comments</span>
                    </label>
                    <p className="as-share-hint">
                      Always opens the newest version, now v{release.version.number}
                      {allowComments ? "." : ", without comments."}
                    </p>
                    {notice === null ? null : (
                      <p className="as-share-message" data-tone="notice" role="status">{notice}</p>
                    )}
                  </section>
                  <button
                    className="as-share-agents"
                    onClick={() => openScreen("links")}
                    ref={links}
                    type="button"
                  >
                    Other links
                    <HugeiconsIcon aria-hidden="true" icon={ArrowRight01Icon} size={17} />
                  </button>
                  <button
                    className="as-share-agents"
                    onClick={() => openScreen("agents")}
                    ref={agents}
                    type="button"
                  >
                    Review with an agent
                    <HugeiconsIcon aria-hidden="true" icon={ArrowRight01Icon} size={17} />
                  </button>
                </div>
              ) : screen === "links" ? (
                <section className="as-share-files">
                  <div>
                    <h4>This version (v{selectedVersion.version.number})</h4>
                    <p className="as-share-path">{path ?? selectedVersion.manifest.entryPath}</p>
                    <p>Keeps opening this version and its discussion after newer versions.</p>
                    <CopyField label="Review link" value={reviewLink} />
                  </div>
                  <div>
                    <h4>Raw version {selectedVersion.version.number}</h4>
                    <p>
                      {isCurrent && isPublic ? "Public while current" : restricted ? "Restricted" : "Private"} · {selectedVersion.manifest.entryPath} · without comments
                    </p>
                    {isPublic && isCurrent ? null : <p>Open raw from Review first to authorize this browser.</p>}
                    <CopyField label="raw link" value={selectedVersion.links.version} />
                  </div>
                </section>
              ) : screen === "agents" ? (
                <AgentReview
                  details={details}
                  path={path ?? selectedVersion.manifest.entryPath}
                  reviewLink={reviewLink}
                  selectedVersion={selectedVersion}
                />
              ) : (
                <ShareAccess
                  busy={busy}
                  details={details}
                  onCancel={showOverview}
                  onRefresh={onRefresh}
                  principal={principal}
                  onSaved={(artifact, message) => {
                    onArtifactChanged(artifact);
                    setNotice(message);
                    showOverview();
                  }}
                  setBusy={setBusy}
                  viewing={selectedVersion.version.number}
                />
              )}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      )}
    </Popover.Root>
  );
}

/** The stable artifact link; without comments it opens Review read-only. */
function liveLink(artifactLink: string, allowComments: boolean): string {
  const url = new URL(artifactLink);
  if (allowComments) url.searchParams.delete("comments");
  else url.searchParams.set("comments", "off");
  return url.toString();
}

function exactReviewLink(
  selectedVersion: ArtifactVersion,
  selectedPath: string | null,
  mode: ReviewMode | null,
): string {
  const reviewUrl = new URL(selectedVersion.links.review);
  reviewUrl.searchParams.set("view", "focus");
  if (selectedPath === null) reviewUrl.searchParams.delete("path");
  else reviewUrl.searchParams.set("path", selectedPath);
  if (mode === null) reviewUrl.searchParams.delete("mode");
  else reviewUrl.searchParams.set("mode", mode);
  return reviewUrl.toString();
}
