# Review mode

HTML artifacts have two Review modes. **Annotate** captures clicks for comments. **Interact** lets clicks reach the artifact so people can use a prototype. The existing mode toggle and Escape shortcut remain available.

Every artifact has a default `reviewMode`: `annotate` or `interact`. New artifacts without an explicit choice default to `interact`. Artifacts created before Interact became the default keep the `annotate` value they stored. The default belongs to the artifact and remains through publication and restore of immutable versions.

## Review a file

Open a Review link to work on the version and file the sender selected. In full screen, open **Comments** to see the discussion. On a phone, **More** also gives you access to files and downloads. Use **Exit full screen** to return to the workspace.

- In **Annotate**, select text or a page element. Check the excerpt, add another target if needed and select **Post comment**. A numbered marker opens its thread. Use **Add a comment** in **Comments** for a note about the version as a whole.
- Use **Cancel** on an unfinished reply to keep a local draft. Select **Resume reply** on that thread to continue. **Discard** removes the draft.
- In **Files**, choose the file you want to preview. You can download that file or download the version as a ZIP when it contains several files.
- In **History**, select **Versions** to compare two versions or **Activity** to see what happened. Opening an older version leaves the current release alone. **Make current** requires confirmation.
- Drag a panel divider to change its width. Shift-click it to restore the default. With the divider focused, use the left and right arrows to resize it or **Shift+Enter** to reset it. A plain click or **Enter** closes the panel.

Open **Keyboard shortcuts** in the catalog footer to see the available keys or turn off single-key shortcuts. When those shortcuts are enabled, **?** opens the same list.

## Share a review

Open **Share**. The first row shows who can open the artifact and **Copy private link** (**Copy link** once it is public). Select the audience to change access; **Allow comments** (on by default) decides whether the link opens with comments or read-only. Links always open in the artifact's default mode, Interact unless the artifact was created in Annotate.

**Other links** holds the exact-version Review link, which keeps opening the selected version and its discussion after newer versions, and the raw entry file without Review. For a private version, first open the raw artifact from Review to authorize the browser. **Review with an agent** prepares a prompt for an agent.

Even while viewing an older version, a public link serves the current release. Check its version before saving access. If the version or the audience changed, review the refreshed details and choose again.

## The live link

`/artifacts/<artifact-id>` is the one link to give people. It is private unless the artifact is public:

| Visitor | Private or restricted artifact | Public artifact |
| --- | --- | --- |
| Signed in, may read it | Full-screen Review of the current version | Full-screen Review of the current version |
| Not signed in | Sign in, then full-screen Review | A viewer showing the current version, without comments |
| Signed in, may not read it | Not found, as for an unknown id | A viewer showing the current version |

`?comments=off` (the **Allow comments** switch) opens the same live view read-only: no comment list, markers or annotation. A browser on the link stays on the newest version. Review asks every 7 seconds while the tab is visible and nothing while it is hidden. A new version replaces the page in place, at the same section, and the version chip changes. While a comment draft is open the switch waits and shows **vN ready · Update**. Opening an older version from History leaves live mode; **Back to live** returns. In Review the address reads `version=latest`, so a refresh stays live.

The public viewer polls `GET /artifacts/<artifact-id>/current`, which answers only for public artifacts. It starts each new version at the top of the page. Scripts and agents that fetch the link without asking for a page still get a redirect to the raw current version of a public artifact.

## Choose a default when publishing

With the CLI:

```sh
artifactserver publish ./dist --name "Design review" --review-mode annotate
```

`--review-mode` applies only to a new artifact. It cannot be combined with `--artifact` when publishing a new version.

With MCP, include `reviewMode` in the `new_artifact` target of `artifact_commit_upload`:

```json
{
  "kind": "new_artifact",
  "name": "Design review",
  "reviewMode": "annotate"
}
```

The HTTP upload-commit request accepts the same field in `target`. A `new_version` target does not accept it.

## Change an existing default

Read the artifact to obtain its current version ID. Call `artifact_set_review_mode` with `artifactId`, `reviewMode`, `expectedCurrentVersionId`, a new `idempotencyKey`, and, when needed, `projectId`.

The HTTP equivalent is:

```http
PATCH /api/v1/artifacts/art_example/review-mode?projectId=prj_example
Idempotency-Key: example-review-mode-change
Content-Type: application/json

{"reviewMode":"interact","expectedCurrentVersionId":"ver_example"}
```

The project query is optional. The operation requires artifact-management permission and checks that the current version still matches `expectedCurrentVersionId`. Reuse the idempotency key only for an exact retry. Changing the default records a `change_review_mode` action; it creates no version and changes no stored file bytes or version IDs.

## Override a mode in a link

Add `mode=interact` or `mode=annotate` to a Review URL. For example, add `&mode=interact` to the returned `links.review` URL, which already has query parameters.

The initial mode is chosen in this order: a valid link override, the artifact's stored default, then `interact`. An invalid mode value is ignored. Review navigation preserves a valid override, and browser back and forward restore it. Changing the mode with the toggle or Escape does not change the stored default. Refreshing Review data or changing the selected version does not reset a manual choice.

Mode selection changes HTML Review interaction only. It does not change artifact access, sandboxing, raw-content links, or the presentation of image and video previews.
