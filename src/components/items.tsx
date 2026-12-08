// One List.Item per kind (SPEC, "Item rendering"). Every item has an `id`: Tinycast only fires
// `onSelectionChange` when all of them do.

import { Color, Icon, Image, List } from "@raycast/api";
import type {
  Asset,
  CheckState,
  Codespace,
  Gist,
  Issue,
  Notification,
  Project,
  Release,
  Repo,
  StarList,
  Topic,
  TreeEntry,
  User,
} from "../api/types";
import { countLabel, formatNumber, formatRelative, formatSize } from "../lib/format";
import { matchWords } from "../lib/match";
import { issueStateLabel } from "../lib/thread";
import {
  AssetActions,
  CodespaceActions,
  GistActions,
  IssueActions,
  NotificationActions,
  ProjectActions,
  ReleaseActions,
  RepoActions,
  StarListActions,
  TopicActions,
  TreeActions,
  UserActions,
  type ListActionsProps,
} from "./actions";

type Accessory = List.Item.Accessory;

const date = (value: string | undefined, label: string): Accessory | undefined =>
  value ? { text: formatRelative(value), tooltip: `${label} ${new Date(value).toLocaleString()}` } : undefined;

const compact = (items: (Accessory | undefined | false)[]): Accessory[] => items.filter(Boolean) as Accessory[];

export function RepoItem({
  repo,
  list,
  recent,
  idPrefix = "",
}: {
  repo: Repo;
  list: ListActionsProps;
  recent?: boolean;
  idPrefix?: string;
}) {
  return (
    <List.Item
      id={`${idPrefix}${repo.id}`}
      icon={repo.viewerHasStarred ? { source: Icon.Star, tintColor: Color.Yellow } : Icon.Book}
      title={repo.nameWithOwner}
      subtitle={repo.description}
      keywords={matchWords(repo.nameWithOwner)}
      accessories={compact([
        repo.isPrivate && { icon: Icon.Lock, tooltip: "Private" },
        repo.parent && { text: "⑂", tooltip: `Fork of ${repo.parent.nameWithOwner}` },
        repo.language ? { tag: repo.language } : undefined,
        repo.stargazerCount > 0 && { icon: Icon.Star, text: formatNumber(repo.stargazerCount), tooltip: "Stars" },
        repo.viewerSubscription === "SUBSCRIBED" && { icon: Icon.Eye, tooltip: "Watching" },
        date(repo.updatedAt, "Updated"),
      ])}
      actions={<RepoActions repo={repo} list={list} recent={recent} />}
    />
  );
}

export function userIcon(user: Pick<User, "avatarUrl" | "isOrg">): Image.ImageLike {
  if (!user.avatarUrl) return user.isOrg ? Icon.Building : Icon.Person;
  return {
    source: user.avatarUrl,
    mask: user.isOrg ? Image.Mask.RoundedRectangle : Image.Mask.Circle,
    fallback: user.isOrg ? Icon.Building : Icon.Person,
  };
}

export function UserItem({ user, list }: { user: User; list: ListActionsProps }) {
  return (
    <List.Item
      id={user.id}
      icon={userIcon(user)}
      title={user.login}
      subtitle={user.name}
      keywords={matchWords(user.login, user.name)}
      accessories={compact([
        user.isVerified && { icon: { source: Icon.CheckRosette, tintColor: Color.Blue }, tooltip: "Verified" },
        user.viewerIsFollowing && { icon: Icon.Person, tooltip: "Following" },
        !!user.followers && { icon: Icon.TwoPeople, text: formatNumber(user.followers), tooltip: "Followers" },
        user.repositories > 0 && { icon: Icon.Book, text: formatNumber(user.repositories), tooltip: "Repositories" },
      ])}
      actions={<UserActions user={user} list={list} />}
    />
  );
}

const STATE_COLORS = { OPEN: Color.Green, CLOSED: Color.Red, MERGED: Color.Purple } as const;

export function issueIcon(issue: Pick<Issue, "isPR" | "state" | "isDraft">): Image.ImageLike {
  const tintColor = issue.isDraft && issue.state === "OPEN" ? Color.SecondaryText : STATE_COLORS[issue.state];
  const source = issue.isPR ? Icon.Shuffle : issue.state === "OPEN" ? Icon.Circle : Icon.CheckCircle;
  return { source, tintColor };
}

const CHECKS: Record<CheckState, { icon: Icon; color: Color; label: string }> = {
  SUCCESS: { icon: Icon.CheckCircle, color: Color.Green, label: "Checks passed" },
  FAILURE: { icon: Icon.XMarkCircle, color: Color.Red, label: "Checks failed" },
  ERROR: { icon: Icon.XMarkCircle, color: Color.Red, label: "Checks errored" },
  PENDING: { icon: Icon.Clock, color: Color.Yellow, label: "Checks pending" },
  EXPECTED: { icon: Icon.Clock, color: Color.Yellow, label: "Checks expected" },
};

export function checkInfo(state: CheckState | undefined) {
  return state ? CHECKS[state] : undefined;
}

export function IssueItem({ issue, list }: { issue: Issue; list: ListActionsProps }) {
  const check = checkInfo(issue.checkState);
  const ref = `${issue.repository.nameWithOwner} #${issue.number}`;
  return (
    <List.Item
      id={issue.id}
      icon={{ value: issueIcon(issue), tooltip: issueStateLabel(issue) }}
      title={issue.title}
      subtitle={ref}
      keywords={matchWords(issue.title, issue.repository.nameWithOwner, String(issue.number))}
      accessories={compact([
        check && { icon: { source: check.icon, tintColor: check.color }, tooltip: check.label },
        issue.commentCount > 0 && { icon: Icon.SpeechBubble, text: formatNumber(issue.commentCount) },
        date(issue.updatedAt, "Updated"),
      ])}
      actions={<IssueActions issue={issue} list={list} />}
    />
  );
}

export function GistItem({ gist, list }: { gist: Gist; list: ListActionsProps }) {
  const name = `${gist.owner}/${gist.files[0]?.name ?? ""}`;
  return (
    <List.Item
      id={gist.id}
      icon={Icon.Document}
      title={name}
      subtitle={gist.description}
      keywords={matchWords(name, gist.description)}
      accessories={compact([
        !gist.public && { icon: Icon.Lock, tooltip: "Secret" },
        { icon: Icon.BlankDocument, text: String(gist.files.length), tooltip: countLabel(gist.files.length, "file") },
        date(gist.updatedAt, "Updated"),
      ])}
      actions={<GistActions gist={gist} list={list} />}
    />
  );
}

export function StarListItem({ starList, list }: { starList: StarList; list: ListActionsProps }) {
  return (
    <List.Item
      id={starList.id}
      icon={Icon.List}
      title={starList.name}
      subtitle={starList.description}
      keywords={matchWords(starList.name)}
      accessories={compact([
        starList.isPrivate && { icon: Icon.Lock, tooltip: "Private" },
        { text: countLabel(starList.itemCount, "repo") },
      ])}
      actions={<StarListActions starList={starList} list={list} />}
    />
  );
}

export function ReleaseItem({ release, list }: { release: Release; list: ListActionsProps }) {
  const title = release.tagName && release.tagName !== release.name ? `${release.name} (${release.tagName})` : release.name;
  return (
    <List.Item
      id={release.id}
      icon={Icon.Tag}
      title={title}
      keywords={matchWords(release.name, release.tagName)}
      accessories={compact([
        release.isPrerelease && { tag: { value: "Pre-release", color: Color.Orange } },
        release.assetCount > 0 && {
          icon: Icon.Download,
          text: String(release.assetCount),
          tooltip: countLabel(release.assetCount, "asset"),
        },
        date(release.publishedAt, "Published"),
      ])}
      actions={<ReleaseActions release={release} list={list} />}
    />
  );
}

export function AssetItem({ asset, list }: { asset: Asset; list: ListActionsProps }) {
  return (
    <List.Item
      id={asset.id}
      icon={Icon.Box}
      title={asset.name}
      keywords={matchWords(asset.name)}
      accessories={compact([
        asset.downloadCount > 0 && { icon: Icon.Download, text: formatNumber(asset.downloadCount), tooltip: "Downloads" },
        { text: formatSize(asset.size) },
      ])}
      actions={<AssetActions asset={asset} list={list} />}
    />
  );
}

export function TreeItem({
  entry,
  fullPath,
  repo,
  list,
}: {
  entry: TreeEntry;
  fullPath: string;
  repo: Repo;
  list: ListActionsProps;
}) {
  return (
    <List.Item
      id={fullPath}
      icon={entry.type === "tree" ? Icon.Folder : Icon.Document}
      title={entry.path}
      keywords={matchWords(entry.path)}
      accessories={entry.type === "blob" ? [{ text: formatSize(entry.size) }] : undefined}
      actions={<TreeActions entry={entry} fullPath={fullPath} repo={repo} list={list} />}
    />
  );
}

export function notificationIcon(n: Pick<Notification, "type" | "state">): Image.ImageLike {
  const color = n.state ? STATE_COLORS[n.state.toUpperCase() as keyof typeof STATE_COLORS] : undefined;
  switch (n.type) {
    case "Issue":
      return { source: n.state === "open" || !n.state ? Icon.Circle : Icon.CheckCircle, tintColor: color };
    case "PullRequest":
      return { source: Icon.Shuffle, tintColor: color };
    case "Commit":
      return Icon.Dot;
    case "Release":
      return Icon.Tag;
    case "Discussion":
      return Icon.SpeechBubble;
    case "CheckSuite":
      return Icon.CheckList;
    default:
      return Icon.Bell;
  }
}

const REASONS: Record<string, string> = {
  assign: "Assigned",
  author: "Author",
  comment: "Comment",
  ci_activity: "CI",
  invitation: "Invitation",
  manual: "Subscribed",
  mention: "Mention",
  review_requested: "Review requested",
  security_alert: "Security alert",
  state_change: "State change",
  subscribed: "Watching",
  team_mention: "Team mention",
};

/** `showUnread` (the All mode) marks unread threads with a blue dot, so read ones stand apart. */
export function NotificationItem({
  notification,
  list,
  showUnread = false,
}: {
  notification: Notification;
  list: ListActionsProps;
  showUnread?: boolean;
}) {
  const reason = REASONS[notification.reason] ?? notification.reason.replace(/_/g, " ");
  return (
    <List.Item
      id={notification.threadId}
      icon={{ value: notificationIcon(notification), tooltip: notification.type }}
      title={notification.title}
      subtitle={`${notification.repo}${notification.tag !== undefined ? ` #${notification.tag}` : ""}`}
      keywords={matchWords(notification.title, notification.repo)}
      accessories={compact([
        showUnread &&
          notification.unread && { icon: { source: Icon.CircleFilled, tintColor: Color.Blue }, tooltip: "Unread" },
        { tag: reason },
        date(notification.updatedAt, "Updated"),
      ])}
      actions={<NotificationActions notification={notification} list={list} />}
    />
  );
}

export function TopicItem({ topic, list }: { topic: Topic; list: ListActionsProps }) {
  return (
    <List.Item
      id={`topic:${topic.name}`}
      icon={Icon.Hashtag}
      title={topic.displayName || topic.name}
      subtitle={topic.shortDescription}
      keywords={matchWords(topic.name)}
      actions={<TopicActions topic={topic} list={list} />}
    />
  );
}

export function CodespaceItem({ codespace, list }: { codespace: Codespace; list: ListActionsProps }) {
  const title = codespace.ref ? `${codespace.repository} · ${codespace.ref}` : codespace.repository;
  return (
    <List.Item
      id={codespace.name}
      icon={Icon.Monitor}
      title={title}
      subtitle={codespace.state}
      keywords={matchWords(codespace.repository, codespace.displayName)}
      accessories={compact([date(codespace.lastUsedAt, "Last used")])}
      actions={<CodespaceActions codespace={codespace} list={list} />}
    />
  );
}

export function ProjectItem({ project, list }: { project: Project; list: ListActionsProps }) {
  return (
    <List.Item
      id={project.id}
      icon={Icon.BarChart}
      title={project.title}
      subtitle={project.shortDescription}
      keywords={matchWords(project.title)}
      accessories={compact([!project.public && { icon: Icon.Lock, tooltip: "Private" }, date(project.updatedAt, "Updated")])}
      actions={<ProjectActions project={project} list={list} />}
    />
  );
}

export type AnyItemData = Repo | User | Issue | Gist | StarList | Project | Codespace | Topic | Notification;

/** Renders any list item by its `kind`. */
export function AnyItem({ item, list }: { item: AnyItemData; list: ListActionsProps }) {
  switch (item.kind) {
    case "repo":
      return <RepoItem repo={item} list={list} />;
    case "user":
      return <UserItem user={item} list={list} />;
    case "issue":
      return <IssueItem issue={item} list={list} />;
    case "gist":
      return <GistItem gist={item} list={list} />;
    case "list":
      return <StarListItem starList={item} list={list} />;
    case "project":
      return <ProjectItem project={item} list={list} />;
    case "codespace":
      return <CodespaceItem codespace={item} list={list} />;
    case "topic":
      return <TopicItem topic={item} list={list} />;
    case "notification":
      return <NotificationItem notification={item} list={list} />;
  }
}

/** The key of an item for React lists. */
export function itemKey(item: AnyItemData): string {
  switch (item.kind) {
    case "topic":
      return `topic:${item.name}`;
    case "codespace":
      return item.name;
    case "notification":
      return item.threadId;
    default:
      return item.id;
  }
}
