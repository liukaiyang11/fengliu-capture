import { getRepoConfig } from './state.js';

function authHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };
}

export async function createGitHubIssue(payload) {
  const { repo, token } = getRepoConfig();
  if (!repo || !token) {
    throw new Error('UNCONFIGURED');
  }
  const res = await fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function listGitHubInboxIssues(state = 'open') {
  const { repo, token } = getRepoConfig();
  if (!repo || !token) throw new Error('UNCONFIGURED');
  const res = await fetch(
    `https://api.github.com/repos/${repo}/issues?state=${state}&labels=inbox&per_page=30`,
    { headers: authHeaders(token) }
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const rows = await res.json();
  return rows.filter((x) => !x.pull_request);
}

export async function patchGitHubIssue(issueNumber, patchBody) {
  const { repo, token } = getRepoConfig();
  if (!repo || !token) throw new Error('UNCONFIGURED');
  const res = await fetch(`https://api.github.com/repos/${repo}/issues/${issueNumber}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(patchBody),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function testGitHubConnection(repo, token) {
  const res = await fetch(`https://api.github.com/repos/${repo}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
