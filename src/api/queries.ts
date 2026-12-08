// GraphQL strings with the Alfred workflow's fragments (`queryRepo`, `queryUser`, `queryOrg`, `queryIssue`,
// `queryPR`), minus `bodyText`: bodies are fetched for the detail pane only. Users and orgs add `avatarUrl`
// for their list icons.

export const QUERY_REPO = `
fragment queryRepo on Repository {
  nameWithOwner
  description
  isPrivate
  primaryLanguage { name }
  updatedAt
  stargazerCount
  owner { id }
  parent { nameWithOwner id url }
  hasWikiEnabled
  homepageUrl
  viewerHasStarred
  viewerSubscription
  url
  sshUrl
  id
}`;

export const QUERY_USER = `
fragment queryUser on User {
  login
  name
  bio
  followers { totalCount }
  viewerIsFollowing
  isViewer
  websiteUrl
  repositories { totalCount }
  url
  avatarUrl(size: 64)
  id
}`;

export const QUERY_ORG = `
fragment queryOrg on Organization {
  login
  name
  description
  viewerIsFollowing
  isVerified
  websiteUrl
  repositories { totalCount }
  url
  avatarUrl(size: 64)
  id
}`;

export const QUERY_ISSUE = `
fragment queryIssue on Issue {
  author { login }
  title
  state
  comments { totalCount }
  updatedAt
  number
  repository { ...queryRepo }
  viewerSubscription
  labels(first: 5) { nodes { name } }
  url
  id
}`;

export const QUERY_PR = `
fragment queryPR on PullRequest {
  author { login }
  title
  state
  comments { totalCount }
  updatedAt
  mergedAt
  isDraft
  number
  repository { ...queryRepo }
  viewerSubscription
  labels(first: 5) { nodes { name } }
  url
  id
  statusCheckRollup { state }
}`;

const QUERY_ANY_TYPE = `
fragment queryAnyType on Node {
  ... on Repository { ...queryRepo }
  ... on Issue { ...queryIssue }
  ... on PullRequest { ...queryPR }
  ... on User { ...queryUser }
  ... on Organization { ...queryOrg }
}
${QUERY_REPO}
${QUERY_ISSUE}
${QUERY_PR}
${QUERY_USER}
${QUERY_ORG}`;

const PAGE_INFO = "pageInfo { hasNextPage endCursor }";

export const ME = `
query Me {
  viewer { login name id avatarUrl(size: 64) }
}`;

export const MY_REPOS = `
query MyRepos($cursor: String, $first: Int!) {
  viewer {
    repositories(first: $first, after: $cursor, orderBy: {field: UPDATED_AT, direction: DESC}) {
      nodes { ...queryRepo }
      ${PAGE_INFO}
    }
  }
}
${QUERY_REPO}`;

export const MY_STARS = `
query MyStars($cursor: String, $first: Int!) {
  viewer {
    starredRepositories(first: $first, after: $cursor, orderBy: {field: STARRED_AT, direction: DESC}) {
      nodes { ...queryRepo }
      ${PAGE_INFO}
    }
  }
}
${QUERY_REPO}`;

export const MY_WATCHING = `
query MyWatching($cursor: String, $first: Int!) {
  viewer {
    watching(first: $first, after: $cursor, orderBy: {field: UPDATED_AT, direction: DESC}) {
      nodes { ...queryRepo }
      ${PAGE_INFO}
    }
  }
}
${QUERY_REPO}`;

export const MY_LISTS = `
query MyLists($cursor: String, $first: Int!) {
  viewer {
    lists(first: $first, after: $cursor) {
      nodes {
        id
        name
        slug
        description
        isPrivate
        updatedAt
        user { login }
        items { totalCount }
      }
      ${PAGE_INFO}
    }
  }
}`;

export const LIST_ITEMS = `
query ListItems($id: ID!, $cursor: String, $first: Int!) {
  node(id: $id) {
    ... on UserList {
      items(first: $first, after: $cursor) {
        nodes { ... on Repository { ...queryRepo } }
        ${PAGE_INFO}
      }
    }
  }
}
${QUERY_REPO}`;

export const MY_FOLLOWING = `
query MyFollowing($cursor: String, $first: Int!) {
  viewer {
    following(first: $first, after: $cursor) {
      nodes { ...queryUser }
      ${PAGE_INFO}
    }
  }
}
${QUERY_USER}`;

export const MY_ISSUES = `
query MyIssues($cursor: String, $first: Int!, $states: [IssueState!]) {
  viewer {
    issues(
      first: $first
      after: $cursor
      orderBy: {field: UPDATED_AT, direction: DESC}
      filterBy: {viewerSubscribed: true, states: $states}
    ) {
      nodes { ...queryIssue }
      ${PAGE_INFO}
    }
  }
}
${QUERY_ISSUE}
${QUERY_REPO}`;

export const MY_PRS = `
query MyPRs($cursor: String, $first: Int!, $states: [PullRequestState!]) {
  viewer {
    pullRequests(first: $first, after: $cursor, orderBy: {field: UPDATED_AT, direction: DESC}, states: $states) {
      nodes { ...queryPR }
      ${PAGE_INFO}
    }
  }
}
${QUERY_PR}
${QUERY_REPO}`;

export const MY_PROJECTS = `
query MyProjects($cursor: String, $first: Int!) {
  viewer {
    projectsV2(first: $first, after: $cursor, orderBy: {field: UPDATED_AT, direction: DESC}) {
      nodes { id title url shortDescription public updatedAt }
      ${PAGE_INFO}
    }
  }
}`;

export const SEARCH = `
query Search($q: String!, $type: SearchType!, $cursor: String, $first: Int!) {
  search(query: $q, type: $type, first: $first, after: $cursor) {
    nodes { ...queryAnyType }
    ${PAGE_INFO}
  }
}
${QUERY_ANY_TYPE}`;

export const NODES = `
query Nodes($ids: [ID!]!) {
  nodes(ids: $ids) { ...queryAnyType }
}
${QUERY_ANY_TYPE}`;

// Counts are slow to compute (several seconds for a page of popular repos), so `queryRepo` leaves them out
// and the repo menu fetches them per repo.
export const REPO_DETAILS = `
query RepoDetails($id: ID!) {
  node(id: $id) {
    ... on Repository {
      id
      pullRequests(states: OPEN) { totalCount }
      issues(states: OPEN) { totalCount }
      releases { totalCount }
    }
  }
}`;

export const REPO_RELEASES = `
query RepoReleases($id: ID!) {
  node(id: $id) {
    ... on Repository {
      releases(first: 10, orderBy: {field: CREATED_AT, direction: DESC}) {
        nodes { id name tagName isPrerelease publishedAt url releaseAssets { totalCount } }
      }
    }
  }
}`;

export const RELEASE_ASSETS = `
query ReleaseAssets($id: ID!) {
  node(id: $id) {
    ... on Release {
      releaseAssets(first: 50) {
        nodes { id name size downloadCount downloadUrl }
      }
    }
  }
}`;

export const REPO_TREE = `
query RepoTree($id: ID!) {
  node(id: $id) {
    ... on Repository {
      nameWithOwner
      url
      defaultBranchRef {
        name
        target { ... on Commit { tree { oid } } }
      }
    }
  }
}`;

const THREAD_COMMENT = "author { login avatarUrl(size: 64) } body createdAt";

const THREAD_COMMON = `
  title
  body
  createdAt
  updatedAt
  state
  author { login avatarUrl(size: 64) }
  labels(first: 20) { nodes { name } }
  assignees(first: 20) { nodes { login } }
  comments(first: $first) {
    totalCount
    nodes { ${THREAD_COMMENT} }
    ${PAGE_INFO}
  }`;

export const THREAD = `
query Thread($id: ID!, $first: Int!) {
  node(id: $id) {
    ... on Issue {
      ${THREAD_COMMON}
    }
    ... on PullRequest {
      ${THREAD_COMMON}
      isDraft
      statusCheckRollup { state }
      reviews(first: 100) {
        nodes { author { login avatarUrl(size: 64) } state body submittedAt }
      }
      reviewThreads(first: 100) {
        nodes {
          path
          line
          isResolved
          isOutdated
          comments(first: 50) { nodes { ${THREAD_COMMENT} diffHunk } }
        }
      }
    }
  }
}`;

export const THREAD_COMMENTS = `
query ThreadComments($id: ID!, $cursor: String, $first: Int!) {
  node(id: $id) {
    ... on Issue { comments(first: $first, after: $cursor) { nodes { ${THREAD_COMMENT} } ${PAGE_INFO} } }
    ... on PullRequest { comments(first: $first, after: $cursor) { nodes { ${THREAD_COMMENT} } ${PAGE_INFO} } }
  }
}`;

export const ADD_STAR = `
mutation AddStar($id: ID!) {
  addStar(input: {starrableId: $id}) { starrable { viewerHasStarred } }
}`;

export const REMOVE_STAR = `
mutation RemoveStar($id: ID!) {
  removeStar(input: {starrableId: $id}) { starrable { viewerHasStarred } }
}`;

export const UPDATE_SUBSCRIPTION = `
mutation UpdateSubscription($id: ID!, $state: SubscriptionState!) {
  updateSubscription(input: {subscribableId: $id, state: $state}) { subscribable { viewerSubscription } }
}`;

export const FOLLOW_USER = `
mutation FollowUser($id: ID!) {
  followUser(input: {userId: $id}) { user { viewerIsFollowing } }
}`;

export const UNFOLLOW_USER = `
mutation UnfollowUser($id: ID!) {
  unfollowUser(input: {userId: $id}) { user { viewerIsFollowing } }
}`;

export const FOLLOW_ORG = `
mutation FollowOrg($id: ID!) {
  followOrganization(input: {organizationId: $id}) { organization { viewerIsFollowing } }
}`;

export const UNFOLLOW_ORG = `
mutation UnfollowOrg($id: ID!) {
  unfollowOrganization(input: {organizationId: $id}) { organization { viewerIsFollowing } }
}`;

export const CREATE_REPO = `
mutation CreateRepo($name: String!, $visibility: RepositoryVisibility!) {
  createRepository(input: {name: $name, visibility: $visibility}) {
    repository { ...queryRepo }
  }
}
${QUERY_REPO}`;
