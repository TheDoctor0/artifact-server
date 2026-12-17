import {afterEach, beforeEach, describe, expect, test} from "vitest";
import {publishNew, publishVersion, type PublishResponse} from "../support/publishing.js";
import {
  createTestInstallation,
  issueLocalBrowserLogin,
  removeTestInstallation,
  type RunningTestServer,
  startTestServer,
  type TestInstallation,
} from "../support/runtime-harness.js";

const documentRequest = {"Accept": "text/html", "Sec-Fetch-Dest": "document"};
const unknownArtifact = "art_00000000-0000-4000-8000-000000000000";

describe("the stable artifact link follows the current version", () => {
  let installation: TestInstallation;
  let server: RunningTestServer;
  let privateArtifact: PublishResponse;
  let publicArtifact: PublishResponse;
  let memberCookie: string;

  const link = (artifactId: string, query = "") =>
    new URL(`/artifacts/${artifactId}${query}`, server.baseUrl);

  beforeEach(async () => {
    installation = await createTestInstallation();
    server = await startTestServer(installation);
    privateArtifact = (await publishNew(server, installation, {
      accessSetting: "account_required",
      content: "<p>private v1</p>",
      idempotencyKey: "live-link-private-key",
      name: "Private plan",
    })).body;
    publicArtifact = (await publishNew(server, installation, {
      accessSetting: "public_link",
      content: "<p>public v1</p>",
      idempotencyKey: "live-link-public-key",
      name: "Public plan",
    })).body;
    const token = await issueLocalBrowserLogin(server, installation);
    const login = await fetch(new URL(`/auth/local?token=${token}`, server.baseUrl), {redirect: "manual"});
    if (login.status !== 303) throw new Error(`The local login failed with ${login.status}.`);
    memberCookie = login.headers.getSetCookie()
      .map((cookie) => cookie.split(";", 1)[0])
      .join("; ");
  });

  afterEach(async () => {
    await server.stop();
    await removeTestInstallation(installation);
  });

  test("a signed-in member is sent to live Review in the artifact's project", async () => {
    const response = await fetch(link(privateArtifact.artifact.id, "?mode=annotate"), {
      headers: {...documentRequest, Cookie: memberCookie},
      redirect: "manual",
    });
    expect(response.status).toBe(302);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const location = new URL(response.headers.get("location") ?? "", server.baseUrl);
    expect(location.pathname).toBe("/review");
    expect(Object.fromEntries(location.searchParams)).toEqual({
      artifact: privateArtifact.artifact.id,
      mode: "annotate",
      project: privateArtifact.artifact.projectId,
      version: "latest",
      view: "focus",
    });
  });

  test("a link without comments opens live Review read-only", async () => {
    const response = await fetch(link(privateArtifact.artifact.id, "?comments=off"), {
      headers: {...documentRequest, Cookie: memberCookie},
      redirect: "manual",
    });
    const location = new URL(response.headers.get("location") ?? "", server.baseUrl);
    expect(location.searchParams.get("comments")).toBe("off");
    expect(location.searchParams.get("version")).toBe("latest");
  });

  test("a signed-out visitor gets the sign-in shell for private and unknown ids alike", async () => {
    const privateResponse = await fetch(link(privateArtifact.artifact.id), {
      headers: documentRequest,
      redirect: "manual",
    });
    const unknownResponse = await fetch(link(unknownArtifact), {
      headers: documentRequest,
      redirect: "manual",
    });
    expect(privateResponse.status).toBe(200);
    expect(unknownResponse.status).toBe(200);
    expect(privateResponse.headers.get("cache-control")).toBe("no-store");
    expect(await privateResponse.text()).toBe(await unknownResponse.text());
  });

  test("a signed-in member gets the same answer for an id that does not exist as for one they cannot see", async () => {
    const response = await fetch(link(unknownArtifact), {
      headers: {...documentRequest, Cookie: memberCookie},
      redirect: "manual",
    });
    expect(response.status).toBe(404);
  });

  test("a public artifact opens the live viewer for signed-out visitors and reports its current version", async () => {
    const viewer = await fetch(link(publicArtifact.artifact.id), {headers: documentRequest, redirect: "manual"});
    expect(viewer.status).toBe(200);
    expect(viewer.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(viewer.headers.get("content-security-policy")).toMatch(/script-src 'sha256-[A-Za-z0-9+/=]+'/u);
    expect(await viewer.text()).toContain("/current");

    const first = await fetch(link(publicArtifact.artifact.id, "/current"));
    expect(first.headers.get("cache-control")).toBe("no-store");
    expect(await first.json()).toMatchObject({
      contentUrl: publicArtifact.links.version,
      name: "Public plan",
      versionId: publicArtifact.version.id,
      versionNumber: 1,
    });
    const second = await publishVersion(server, installation, {
      artifactId: publicArtifact.artifact.id,
      content: "<p>public v2</p>",
      expectedCurrentVersionId: publicArtifact.version.id,
      idempotencyKey: "live-link-public-v2-key",
    });
    expect(await (await fetch(link(publicArtifact.artifact.id, "/current"))).json()).toMatchObject({
      versionId: second.body.version.id,
      versionNumber: 2,
    });
  });

  test("the current-version endpoint never describes a private or unknown artifact", async () => {
    const privateCurrent = await fetch(link(privateArtifact.artifact.id, "/current"));
    const unknownCurrent = await fetch(link(unknownArtifact, "/current"));
    expect(privateCurrent.status).toBe(404);
    expect(unknownCurrent.status).toBe(404);
    expect(await privateCurrent.text()).toBe(await unknownCurrent.text());
  });

  test("scripts and agents keep the raw redirect for a public artifact", async () => {
    const response = await fetch(link(publicArtifact.artifact.id), {redirect: "manual"});
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(publicArtifact.links.version);
  });
});
