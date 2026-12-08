// Slimmed shapes stored in the cache: only the fields the UI uses (SPEC, "Storage and caching").

export type Subscription = 'SUBSCRIBED' | 'UNSUBSCRIBED' | 'IGNORED';

export interface Repo {
  kind: 'repo'
  id: string
  nameWithOwner: string
  description?: string
  isPrivate: boolean
  language?: string
  updatedAt: string
  stargazerCount: number
  ownerId: string
  parent?: { id: string, nameWithOwner: string, url: string }
  hasWikiEnabled: boolean
  homepageUrl?: string
  viewerHasStarred: boolean
  viewerSubscription?: Subscription
  url: string
  sshUrl: string
}

export interface RepoCounts {
  issues: number
  pullRequests: number
  releases: number
}

export interface User {
  kind: 'user'
  id: string
  isOrg: boolean
  login: string
  name?: string
  bio?: string
  followers?: number
  repositories: number
  viewerIsFollowing: boolean
  isViewer: boolean
  isVerified: boolean
  websiteUrl?: string
  url: string
  avatarUrl?: string
}

export type IssueState = 'OPEN' | 'CLOSED' | 'MERGED';
export type CheckState = 'SUCCESS' | 'FAILURE' | 'ERROR' | 'PENDING' | 'EXPECTED';

export interface Issue {
  kind: 'issue'
  id: string
  isPR: boolean
  title: string
  state: IssueState
  isDraft: boolean
  number: number
  author?: string
  commentCount: number
  updatedAt: string
  checkState?: CheckState
  labels: string[]
  viewerSubscription?: Subscription
  url: string
  repository: Repo
}

export interface Gist {
  kind: 'gist'
  id: string
  url: string
  owner: string
  description?: string
  public: boolean
  updatedAt: string
  files: { name: string, rawUrl: string }[]
}

export interface StarList {
  kind: 'list'
  id: string
  name: string
  description?: string
  isPrivate: boolean
  updatedAt: string
  itemCount: number
  url: string
}

export interface Release {
  kind: 'release'
  id: string
  name: string
  tagName: string
  isPrerelease: boolean
  publishedAt?: string
  assetCount: number
  url: string
}

export interface Asset {
  kind: 'asset'
  id: string
  name: string
  size: number
  downloadCount: number
  downloadUrl: string
}

export interface TreeEntry {
  path: string
  type: 'blob' | 'tree'
  size?: number
  /** `<repo url>/<blob|tree>/<branch>/<path>` */
  url: string
}

export interface Tree {
  repoUrl: string
  branch: string
  truncated: boolean
  entries: TreeEntry[]
}

export type NotificationState = 'open' | 'closed' | 'merged';

export interface Notification {
  kind: 'notification'
  threadId: string
  title: string
  /** `Issue`, `PullRequest`, `Commit`, `Release`, `Discussion`, `CheckSuite`, … */
  type: string
  reason: string
  repo: string
  url: string
  /** The issue/PR number or the release tag. */
  tag?: string | number
  state?: NotificationState
  updatedAt: string
  unread: boolean
}

export interface Topic {
  kind: 'topic'
  name: string
  displayName?: string
  shortDescription?: string
}

export interface Codespace {
  kind: 'codespace'
  name: string
  displayName?: string
  state: string
  repository: string
  url: string
  ref?: string
  lastUsedAt?: string
}

export interface Project {
  kind: 'project'
  id: string
  title: string
  url: string
  shortDescription?: string
  public: boolean
  updatedAt: string
}

export interface Me {
  id: string
  login: string
  name?: string
  avatarUrl?: string
}

export type SearchType = 'REPOSITORY' | 'USER' | 'ISSUE' | 'TOPIC';
export type SearchItem = Repo | User | Issue | Topic;

export interface SearchPage {
  items: SearchItem[]
  /** GraphQL end cursor, or the next page number for topics. */
  cursor?: string
  hasNextPage: boolean
}

export interface ThreadAuthor {
  login: string
  avatarUrl?: string
}

export interface ThreadComment {
  author?: ThreadAuthor
  body: string
  createdAt: string
}

export type ReviewState = 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'DISMISSED' | 'PENDING';

export interface ThreadReview {
  author?: ThreadAuthor
  state: ReviewState
  body: string
  submittedAt?: string
}

export interface ThreadReviewComment extends ThreadComment {
  diffHunk?: string
}

export interface ReviewThread {
  path: string
  line?: number
  isResolved: boolean
  isOutdated: boolean
  comments: ThreadReviewComment[]
}

export interface Thread {
  id: string
  /** The issue/PR's `updatedAt` this thread was fetched for (the cache key's second half). */
  updatedAt: string
  title: string
  body: string
  author?: ThreadAuthor
  createdAt: string
  state: IssueState
  isDraft: boolean
  labels: string[]
  assignees: string[]
  checkState?: CheckState
  commentCount: number
  comments: ThreadComment[]
  reviews: ThreadReview[]
  reviewThreads: ReviewThread[]
}
