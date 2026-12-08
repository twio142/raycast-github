// Typed reads and writes. Every response is slimmed to the shapes in `types.ts` before it is cached.

import {
  applyStates,
  buildStateQuery,
  chunks,
  finishNotifications,
  parseWithPrevious,
  STATE_CHUNK,
  type PendingNotification,
  type RawNotification,
} from "../lib/notifications";
import {
  fetchText,
  GitHubError,
  graphql,
  graphqlAll,
  graphqlPartial,
  rest,
  restAll,
  restRaw,
  type Connection,
} from "./client";
import { graphqlStates, type IssueStateFilter, type NotificationFilter } from "../lib/filters";
import * as Q from "./queries";
import type {
  Asset,
  CheckState,
  Codespace,
  Gist,
  Issue,
  IssueState,
  Me,
  Notification,
  Project,
  Release,
  Repo,
  RepoCounts,
  ReviewThread,
  SearchItem,
  SearchPage,
  SearchType,
  StarList,
  Subscription,
  Thread,
  ThreadComment,
  ThreadReview,
  Topic,
  Tree,
  User,
} from "./types";
import { publicKeysUrl, web } from "./urls";

// ---------------------------------------------------------------------------------------------------------
// Raw GraphQL shapes (only what is read)

interface RawRepo {
  id: string;
  nameWithOwner: string;
  description: string | null;
  isPrivate: boolean;
  primaryLanguage: { name: string } | null;
  updatedAt: string;
  stargazerCount: number;
  owner: { id: string };
  parent: { id: string; nameWithOwner: string; url: string } | null;
  hasWikiEnabled: boolean;
  homepageUrl: string | null;
  viewerHasStarred: boolean;
  viewerSubscription: Subscription | null;
  url: string;
  sshUrl: string;
}

interface RawUser {
  id: string;
  login: string;
  name: string | null;
  bio?: string | null;
  description?: string | null;
  followers?: { totalCount: number };
  viewerIsFollowing: boolean;
  isViewer?: boolean;
  isVerified?: boolean;
  websiteUrl: string | null;
  repositories: { totalCount: number };
  url: string;
  avatarUrl?: string;
}

interface RawIssue {
  id: string;
  author: { login: string } | null;
  title: string;
  state: IssueState;
  comments: { totalCount: number };
  updatedAt: string;
  mergedAt?: string | null;
  isDraft?: boolean;
  number: number;
  repository: RawRepo;
  viewerSubscription: Subscription | null;
  labels: { nodes: { name: string }[] } | null;
  url: string;
  statusCheckRollup?: { state: CheckState } | null;
}

const opt = <T>(v: T | null | undefined): T | undefined => (v === null ? undefined : v);

/** Node ids in the new format (`X-Github-Next-Global-ID: 1`) start with the type: `R_`, `U_`, `O_`, `I_`, `PR_`. */
export const nodeType = (id: string) => id.split("_")[0];

export function slimRepo(r: RawRepo): Repo {
  return {
    kind: "repo",
    id: r.id,
    nameWithOwner: r.nameWithOwner,
    description: opt(r.description) || undefined,
    isPrivate: r.isPrivate,
    language: r.primaryLanguage?.name,
    updatedAt: r.updatedAt,
    stargazerCount: r.stargazerCount,
    ownerId: r.owner.id,
    parent: r.parent ? { id: r.parent.id, nameWithOwner: r.parent.nameWithOwner, url: r.parent.url } : undefined,
    hasWikiEnabled: r.hasWikiEnabled,
    homepageUrl: opt(r.homepageUrl) || undefined,
    viewerHasStarred: r.viewerHasStarred,
    viewerSubscription: opt(r.viewerSubscription),
    url: r.url,
    sshUrl: r.sshUrl,
  };
}

export function slimUser(u: RawUser): User {
  return {
    kind: "user",
    id: u.id,
    isOrg: nodeType(u.id) === "O",
    login: u.login,
    name: opt(u.name) || undefined,
    bio: opt(u.bio ?? u.description) || undefined,
    followers: u.followers?.totalCount,
    repositories: u.repositories?.totalCount ?? 0,
    viewerIsFollowing: u.viewerIsFollowing,
    isViewer: !!u.isViewer,
    isVerified: !!u.isVerified,
    websiteUrl: opt(u.websiteUrl) || undefined,
    url: u.url,
    avatarUrl: u.avatarUrl,
  };
}

export function slimIssue(i: RawIssue): Issue {
  const isPR = nodeType(i.id) === "PR";
  return {
    kind: "issue",
    id: i.id,
    isPR,
    title: i.title,
    state: i.state,
    isDraft: !!i.isDraft,
    number: i.number,
    author: i.author?.login,
    commentCount: i.comments.totalCount,
    updatedAt: i.updatedAt,
    checkState: i.statusCheckRollup?.state,
    labels: i.labels?.nodes.map((l) => l.name) ?? [],
    viewerSubscription: opt(i.viewerSubscription),
    url: i.url,
    repository: slimRepo(i.repository),
  };
}

/** Dispatches a `queryAnyType` node by its id prefix. Unknown types (or `null`s) are dropped. */
export function slimNode(node: { id?: string } | null): Repo | User | Issue | undefined {
  if (!node?.id) return undefined;
  switch (nodeType(node.id)) {
    case "R":
      return slimRepo(node as RawRepo);
    case "U":
    case "O":
      return slimUser(node as RawUser);
    case "I":
    case "PR":
      return slimIssue(node as RawIssue);
    default:
      return undefined;
  }
}

const notNull = <T>(v: T | undefined | null): v is T => v !== undefined && v !== null;

// ---------------------------------------------------------------------------------------------------------
// Viewer and "my" lists

export async function fetchMe(): Promise<Me> {
  const { viewer } = await graphql<{ viewer: { id: string; login: string; name: string | null; avatarUrl: string } }>(
    Q.ME,
  );
  return { id: viewer.id, login: viewer.login, name: opt(viewer.name), avatarUrl: viewer.avatarUrl };
}

type Viewer<K extends string, N> = { viewer: Record<K, Connection<N>> };

export async function fetchMyRepos(): Promise<Repo[]> {
  const nodes = await graphqlAll<Viewer<"repositories", RawRepo>, RawRepo>(
    Q.MY_REPOS,
    { first: 100 },
    (d) => d.viewer.repositories,
  );
  return nodes.map(slimRepo);
}

export async function fetchMyStars(): Promise<Repo[]> {
  const nodes = await graphqlAll<Viewer<"starredRepositories", RawRepo>, RawRepo>(
    Q.MY_STARS,
    { first: 100 },
    (d) => d.viewer.starredRepositories,
  );
  return nodes.map(slimRepo);
}

export async function fetchMyWatching(): Promise<Repo[]> {
  const nodes = await graphqlAll<Viewer<"watching", RawRepo>, RawRepo>(
    Q.MY_WATCHING,
    { first: 100 },
    (d) => d.viewer.watching,
  );
  return nodes.map(slimRepo);
}

export async function fetchMyFollowing(): Promise<User[]> {
  const nodes = await graphqlAll<Viewer<"following", RawUser>, RawUser>(
    Q.MY_FOLLOWING,
    { first: 100 },
    (d) => d.viewer.following,
  );
  return nodes.map(slimUser);
}

/** Issues the viewer is subscribed to, in the given state (`open` feeds Search Repositories' related repos). */
export async function fetchMyIssues(state: IssueStateFilter): Promise<Issue[]> {
  const nodes = await graphqlAll<Viewer<"issues", RawIssue>, RawIssue>(
    Q.MY_ISSUES,
    { first: 50, states: graphqlStates(state, "issue") },
    (d) => d.viewer.issues,
  );
  return nodes.map(slimIssue);
}

/** The viewer's pull requests in the given state (`open` feeds Search Repositories' related repos). */
export async function fetchMyPRs(state: IssueStateFilter): Promise<Issue[]> {
  const nodes = await graphqlAll<Viewer<"pullRequests", RawIssue>, RawIssue>(
    Q.MY_PRS,
    { first: 50, states: graphqlStates(state, "pr") },
    (d) => d.viewer.pullRequests,
  );
  return nodes.map(slimIssue);
}

interface RawProject {
  id: string;
  title: string;
  url: string;
  shortDescription: string | null;
  public: boolean;
  updatedAt: string;
}

export async function fetchMyProjects(): Promise<Project[]> {
  const nodes = await graphqlAll<Viewer<"projectsV2", RawProject>, RawProject>(
    Q.MY_PROJECTS,
    { first: 50 },
    (d) => d.viewer.projectsV2,
  );
  return nodes.map((p) => ({
    kind: "project",
    id: p.id,
    title: p.title,
    url: p.url,
    shortDescription: opt(p.shortDescription) || undefined,
    public: p.public,
    updatedAt: p.updatedAt,
  }));
}

interface RawList {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isPrivate: boolean;
  updatedAt: string;
  user: { login: string } | null;
  items: { totalCount: number };
}

export async function fetchMyLists(): Promise<StarList[]> {
  const nodes = await graphqlAll<Viewer<"lists", RawList>, RawList>(Q.MY_LISTS, { first: 50 }, (d) => d.viewer.lists);
  return nodes.map((l) => ({
    kind: "list",
    id: l.id,
    name: l.name,
    description: opt(l.description) || undefined,
    isPrivate: l.isPrivate,
    updatedAt: l.updatedAt,
    itemCount: l.items.totalCount,
    url: web(`/stars/${l.user?.login ?? ""}/lists/${l.slug}`),
  }));
}

/** Every repo of a star list (all pages; the workflow stopped at 50). */
export async function fetchListItems(id: string): Promise<Repo[]> {
  const nodes = await graphqlAll<{ node: { items: Connection<RawRepo | Record<string, never>> } | null }, RawRepo>(
    Q.LIST_ITEMS,
    { id, first: 100 },
    (d) => d.node?.items as Connection<RawRepo> | undefined,
  );
  return nodes.filter((n) => n.id).map(slimRepo);
}

interface RawGist {
  node_id: string;
  html_url: string;
  files: Record<string, { filename: string; raw_url: string }>;
  public: boolean;
  updated_at: string;
  description: string | null;
  owner?: { login: string } | null;
}

export async function fetchGists(starred = false): Promise<Gist[]> {
  const raw = await restAll<RawGist>(starred ? "/gists/starred" : "/gists");
  return raw.map((g) => ({
    kind: "gist",
    id: g.node_id,
    url: g.html_url,
    owner: g.owner?.login ?? "",
    description: opt(g.description) || undefined,
    public: g.public,
    updatedAt: g.updated_at,
    files: Object.values(g.files).map((f) => ({ name: f.filename, rawUrl: f.raw_url })),
  }));
}

interface RawCodespace {
  name: string;
  display_name?: string | null;
  state: string;
  repository: { full_name: string };
  web_url: string;
  git_status?: { ref?: string } | null;
  last_used_at?: string | null;
}

export async function fetchCodespaces(): Promise<Codespace[]> {
  // `/user/codespaces` wraps its list: `{ total_count, codespaces }`, so it pages by hand.
  const out: Codespace[] = [];
  let url: string | undefined = "/user/codespaces?per_page=100";
  while (url) {
    const page: { data: { codespaces: RawCodespace[] }; next?: string } = await restRaw<{
      codespaces: RawCodespace[];
    }>(url);
    for (const c of page.data.codespaces) {
      out.push({
        kind: "codespace",
        name: c.name,
        displayName: opt(c.display_name) || undefined,
        state: c.state,
        repository: c.repository.full_name,
        url: c.web_url,
        ref: c.git_status?.ref,
        lastUsedAt: opt(c.last_used_at),
      });
    }
    url = page.next;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Notifications

async function resolveStates(items: PendingNotification[]): Promise<void> {
  for (const chunk of chunks(items, STATE_CHUNK)) {
    const { query, variables } = buildStateQuery(chunk);
    // Partial errors (a deleted or inaccessible repo) still carry data for the rest.
    const data = await graphqlPartial<Parameters<typeof applyStates>[1]>(query, variables);
    applyStates(chunk, data);
  }
}

async function resolveRelease(item: PendingNotification): Promise<void> {
  if (!item.releasePath) return;
  try {
    const data = await rest<{ html_url: string; tag_name: string }>(item.releasePath);
    item.url = data.html_url;
    item.tag = data.tag_name;
  } catch {
    // A deleted release keeps the releases page as its link.
  }
}

/** At most this many pages of 100 in All mode, where the history can run to thousands of threads. */
export const ALL_NOTIFICATIONS_MAX_PAGES = 5;

/**
 * Notifications, resolved and sorted: unread ones (all pages), or with `mode` "all" read ones too (`all=true`,
 * the newest 500). `previous` is cached results (either mode's), whose fully resolved entries are reused.
 */
export async function fetchNotifications(
  mode: NotificationFilter,
  previous: Notification[] = [],
): Promise<Notification[]> {
  const all = mode === "all";
  const raw = await restAll<RawNotification>("/notifications", { all }, all ? ALL_NOTIFICATIONS_MAX_PAGES : undefined);
  const items = parseWithPrevious(raw, previous);
  await Promise.all([resolveStates(items.filter((i) => i.needsState)), ...items.map(resolveRelease)]);
  return finishNotifications(items);
}

export async function markNotificationRead(threadId: string): Promise<void> {
  await rest(`/notifications/threads/${threadId}`, { method: "PATCH" });
}

export async function unsubscribeNotification(threadId: string): Promise<void> {
  await rest(`/notifications/threads/${threadId}/subscription`, { method: "DELETE" });
}

// ---------------------------------------------------------------------------------------------------------
// Search

export const SEARCH_PAGE_SIZE = 20;

export async function search(type: Exclude<SearchType, "TOPIC">, q: string, cursor?: string): Promise<SearchPage> {
  const { search } = await graphql<{ search: Connection<{ id?: string }> }>(Q.SEARCH, {
    q,
    type,
    cursor: cursor ?? null,
    first: SEARCH_PAGE_SIZE,
  });
  return {
    items: search.nodes.map(slimNode).filter(notNull) as SearchItem[],
    cursor: search.pageInfo.endCursor ?? undefined,
    hasNextPage: search.pageInfo.hasNextPage,
  };
}

interface RawTopic {
  name: string;
  display_name: string | null;
  short_description: string | null;
  description: string | null;
}

export async function searchTopics(q: string, page = 1): Promise<SearchPage> {
  const { data, next } = await restRaw<{ total_count: number; items: RawTopic[] }>("/search/topics", {
    query: { q, per_page: SEARCH_PAGE_SIZE, page },
  });
  const items: Topic[] = data.items.map((t) => ({
    kind: "topic",
    name: t.name,
    displayName: opt(t.display_name) || undefined,
    shortDescription: opt(t.short_description ?? t.description) || undefined,
  }));
  const hasNextPage = !!next && page * SEARCH_PAGE_SIZE < data.total_count;
  return { items, cursor: hasNextPage ? String(page + 1) : undefined, hasNextPage };
}

// ---------------------------------------------------------------------------------------------------------
// Repo menu, releases, tree, nodes

export async function fetchRepoDetails(id: string): Promise<RepoCounts> {
  const { node } = await graphql<{
    node: {
      issues: { totalCount: number };
      pullRequests: { totalCount: number };
      releases: { totalCount: number };
    } | null;
  }>(Q.REPO_DETAILS, { id });
  if (!node) throw new Error("Repository not found");
  return {
    issues: node.issues.totalCount,
    pullRequests: node.pullRequests.totalCount,
    releases: node.releases.totalCount,
  };
}

export async function fetchReleases(repoId: string): Promise<Release[]> {
  const { node } = await graphql<{
    node: {
      releases: {
        nodes: {
          id: string;
          name: string | null;
          tagName: string;
          isPrerelease: boolean;
          publishedAt: string | null;
          url: string;
          releaseAssets: { totalCount: number };
        }[];
      };
    } | null;
  }>(Q.REPO_RELEASES, { id: repoId });
  return (node?.releases.nodes ?? []).map((r) => ({
    kind: "release",
    id: r.id,
    name: r.name || r.tagName,
    tagName: r.tagName,
    isPrerelease: r.isPrerelease,
    publishedAt: opt(r.publishedAt),
    assetCount: r.releaseAssets.totalCount,
    url: r.url,
  }));
}

export async function fetchReleaseAssets(releaseId: string): Promise<Asset[]> {
  const { node } = await graphql<{
    node: {
      releaseAssets: { nodes: { id: string; name: string; size: number; downloadCount: number; downloadUrl: string }[] };
    } | null;
  }>(Q.RELEASE_ASSETS, { id: releaseId });
  return (node?.releaseAssets.nodes ?? []).map((a) => ({ kind: "asset", ...a }));
}

/** The default branch's tree oid by GraphQL, then the recursive tree by REST. */
export async function fetchTree(repoId: string): Promise<Tree> {
  const { node } = await graphql<{
    node: {
      nameWithOwner: string;
      url: string;
      defaultBranchRef: { name: string; target: { tree?: { oid: string } } } | null;
    } | null;
  }>(Q.REPO_TREE, { id: repoId });
  if (!node) throw new Error("Repository not found");
  const ref = node.defaultBranchRef;
  if (!ref?.target.tree) return { repoUrl: node.url, branch: "", truncated: false, entries: [] };
  const data = await rest<{ truncated: boolean; tree: { path: string; type: string; size?: number }[] }>(
    `/repos/${node.nameWithOwner}/git/trees/${ref.target.tree.oid}`,
    { query: { recursive: "true" } },
  );
  return {
    repoUrl: node.url,
    branch: ref.name,
    truncated: data.truncated,
    entries: data.tree
      .filter((e) => e.type === "blob" || e.type === "tree")
      .map((e) => ({
        path: e.path,
        type: e.type as "blob" | "tree",
        size: e.size,
        url: `${node.url}/${e.type}/${ref.name}/${e.path}`,
      })),
  };
}

/** A repo or user by node id (a menu reached by id). */
export async function fetchNode(id: string): Promise<Repo | User> {
  const { nodes } = await graphql<{ nodes: ({ id?: string } | null)[] }>(Q.NODES, { ids: [id] });
  const node = slimNode(nodes[0] ?? null);
  if (!node || node.kind === "issue") throw new Error("Not found");
  return node;
}

// ---------------------------------------------------------------------------------------------------------
// Issue / PR thread

interface RawAuthor {
  login: string;
  avatarUrl?: string;
}

interface RawComment {
  author: RawAuthor | null;
  body: string;
  createdAt: string;
}

interface RawThread {
  title: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  state: IssueState;
  author: RawAuthor | null;
  labels: { nodes: { name: string }[] } | null;
  assignees: { nodes: { login: string }[] };
  comments: Connection<RawComment> & { totalCount: number };
  isDraft?: boolean;
  statusCheckRollup?: { state: CheckState } | null;
  reviews?: { nodes: { author: RawAuthor | null; state: ThreadReview["state"]; body: string; submittedAt: string | null }[] };
  reviewThreads?: {
    nodes: {
      path: string;
      line: number | null;
      isResolved: boolean;
      isOutdated: boolean;
      comments: { nodes: (RawComment & { diffHunk: string | null })[] };
    }[];
  };
}

const author = (a: RawAuthor | null | undefined) => (a ? { login: a.login, avatarUrl: a.avatarUrl } : undefined);
const comment = (c: RawComment): ThreadComment => ({ author: author(c.author), body: c.body, createdAt: c.createdAt });

/** The body, every comment (all pages) and, for a PR, its reviews and review threads. */
export async function fetchThread(id: string): Promise<Thread> {
  const { node } = await graphql<{ node: RawThread | null }>(Q.THREAD, { id, first: 100 });
  if (!node) throw new Error("Issue not found");
  const comments = node.comments.nodes.filter(notNull).map(comment);
  let pageInfo = node.comments.pageInfo;
  while (pageInfo.hasNextPage && pageInfo.endCursor) {
    const more = await graphql<{ node: { comments: Connection<RawComment> } | null }>(Q.THREAD_COMMENTS, {
      id,
      cursor: pageInfo.endCursor,
      first: 100,
    });
    if (!more.node) break;
    comments.push(...more.node.comments.nodes.filter(notNull).map(comment));
    pageInfo = more.node.comments.pageInfo;
  }
  const reviewThreads: ReviewThread[] = (node.reviewThreads?.nodes ?? []).map((t) => ({
    path: t.path,
    line: opt(t.line),
    isResolved: t.isResolved,
    isOutdated: t.isOutdated,
    comments: t.comments.nodes.map((c) => ({ ...comment(c), diffHunk: opt(c.diffHunk) })),
  }));
  return {
    id,
    updatedAt: node.updatedAt,
    title: node.title,
    body: node.body,
    author: author(node.author),
    createdAt: node.createdAt,
    state: node.state,
    isDraft: !!node.isDraft,
    labels: node.labels?.nodes.map((l) => l.name) ?? [],
    assignees: node.assignees.nodes.map((a) => a.login),
    checkState: node.statusCheckRollup?.state,
    commentCount: node.comments.totalCount,
    comments,
    reviews: (node.reviews?.nodes ?? []).map((r) => ({
      author: author(r.author),
      state: r.state,
      body: r.body,
      submittedAt: opt(r.submittedAt),
    })),
    reviewThreads,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Writes

export async function setStar(id: string, star: boolean): Promise<void> {
  await graphql(star ? Q.ADD_STAR : Q.REMOVE_STAR, { id });
}

export async function setSubscription(id: string, subscribed: boolean): Promise<void> {
  await graphql(Q.UPDATE_SUBSCRIPTION, { id, state: subscribed ? "SUBSCRIBED" : "UNSUBSCRIBED" });
}

export async function setFollow(user: Pick<User, "id" | "isOrg">, follow: boolean): Promise<void> {
  const query = user.isOrg
    ? follow
      ? Q.FOLLOW_ORG
      : Q.UNFOLLOW_ORG
    : follow
      ? Q.FOLLOW_USER
      : Q.UNFOLLOW_USER;
  await graphql(query, { id: user.id });
}

/** Whether `owner/name` already exists for the viewer (a 404 means the name is free). */
export async function repoExists(owner: string, name: string): Promise<boolean> {
  try {
    await rest(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`);
    return true;
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404 && !e.isAuth) return false;
    throw e;
  }
}

export async function createRepository(name: string, isPrivate: boolean): Promise<Repo> {
  const { createRepository } = await graphql<{ createRepository: { repository: RawRepo } }>(Q.CREATE_REPO, {
    name,
    visibility: isPrivate ? "PRIVATE" : "PUBLIC",
  });
  return slimRepo(createRepository.repository);
}

interface RestRepo {
  node_id: string;
  full_name: string;
  owner: { node_id: string };
  description: string | null;
  private: boolean;
  language: string | null;
  updated_at: string;
  stargazers_count: number;
  parent?: { node_id: string; full_name: string; html_url: string };
  homepage: string | null;
  html_url: string;
  ssh_url: string;
  has_wiki: boolean;
}

/** The REST repo of a fork, in the GraphQL shape. A fresh fork isn't starred or watched yet. */
export function repoFromRest(r: RestRepo): Repo {
  return {
    kind: "repo",
    id: r.node_id,
    nameWithOwner: r.full_name,
    description: opt(r.description) || undefined,
    isPrivate: r.private,
    language: opt(r.language),
    updatedAt: r.updated_at,
    stargazerCount: r.stargazers_count,
    ownerId: r.owner.node_id,
    parent: r.parent ? { id: r.parent.node_id, nameWithOwner: r.parent.full_name, url: r.parent.html_url } : undefined,
    hasWikiEnabled: r.has_wiki,
    homepageUrl: opt(r.homepage) || undefined,
    viewerHasStarred: false,
    viewerSubscription: undefined,
    url: r.html_url,
    sshUrl: r.ssh_url,
  };
}

export async function forkRepository(nameWithOwner: string, defaultBranchOnly: boolean): Promise<Repo> {
  const data = await rest<RestRepo>(`/repos/${nameWithOwner}/forks`, {
    method: "POST",
    body: { default_branch_only: defaultBranchOnly },
  });
  return repoFromRest(data);
}

export async function fetchPublicKeys(login: string): Promise<string> {
  return fetchText(publicKeysUrl(login));
}

