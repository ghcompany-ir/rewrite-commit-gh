import express from "express";
import { App } from "@octokit/app";
import { createNodeMiddleware, Webhooks } from "@octokit/webhooks";
import simpleGit from "simple-git";
import fs from "fs";
import path from "path";

const appId = process.env.GITHUB_APP_ID;
const privateKey = fs.readFileSync("hossein-app.pem", "utf8");
const webhookSecret = process.env.WEBHOOK_SECRET;

const app = new App({ appId, privateKey, webhooks: new Webhooks({ secret: webhookSecret }) });
const webhooks = app.webhooks;

const server = express();
server.use(express.json());

// ✅ Listen for merged PRs
webhooks.on("pull_request.closed", async ({ payload, octokit }) => {
  const { repository, pull_request } = payload;
  if (!pull_request.merged || pull_request.base.ref !== "master") return;

  const owner = repository.owner.login;
  const repo = repository.name;
  const targetBranch = pull_request.base.ref;
  const sourceBranch = pull_request.head.ref;

  console.log(`🌀 PR merged: ${sourceBranch} → ${targetBranch}`);

  const tempDir = path.join("/tmp", repo + "-" + Date.now());
  const git = simpleGit();

  await git.clone(`https://x-access-token:${process.env.GITHUB_TOKEN}@github.com/${owner}/${repo}.git`, tempDir);
  process.chdir(tempDir);
  await git.checkout(targetBranch);

  // Rewrite all authors
  await git.raw([
    "filter-branch",
    "--env-filter",
    `
    export GIT_AUTHOR_NAME="Hossein Kavand"
    export GIT_AUTHOR_EMAIL="hskavand@gmail.com"
    export GIT_COMMITTER_NAME="Hossein Kavand"
    export GIT_COMMITTER_EMAIL="hskavand@gmail.com"
    `,
    "--",
    "--all",
  ]);

  // Create new merge commit message
  const message = `Merge branch '${sourceBranch}' into '${targetBranch}'`;
  await git.commit(message, [], { "--allow-empty": null });
  await git.push(["origin", targetBranch, "--force"]);

  console.log(`✅ Rewrote commits & pushed to ${targetBranch}`);
});

server.use(createNodeMiddleware(webhooks));

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`🚀 HosseinCommitRewriter running on port ${PORT}`));