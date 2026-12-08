// ActionPanels per kind (SPEC, "Actions"). The first action is ↵, the second ⌘↵ (set explicitly: Tinycast
// doesn't assign it), mirroring the workflow's ↵ and ⌘.

import { Action, ActionPanel, Icon } from "@raycast/api";
import type { ReactNode } from "react";
import type {
  Asset,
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
import { codespaceVSCodeUrl, topicUrl, web } from "../api/urls";
import { SECOND_ACTION, SHORTCUTS } from "../lib/host";
import { KEYS } from "../lib/keys";
import { fetchListItems, fetchReleaseAssets } from "../api/endpoints";
import { issueRef } from "../lib/thread";
import {
  markRead,
  removeVisited,
  toggleFollow,
  toggleIssueSubscription,
  toggleStar,
  toggleWatch,
  unsubscribe,
  visit,
} from "../lib/writes";
import { MyList } from "../views/MyList";
import { ThreadDetail } from "./ThreadDetail";
import { AssetsView } from "../views/Releases";
import { RepoMenu } from "../views/RepoMenu";
import { TreeView } from "../views/Tree";
import { UserMenu } from "../views/UserMenu";

/** Actions every item of a list gets: the list's own page on GitHub (⌘⇧O) and Refresh (⌘R). */
export interface ListActionsProps {
  openUrl?: string;
  openTitle?: string;
  onRefresh?: () => void;
}

export function ListActions({ openUrl, openTitle = "Open on GitHub", onRefresh }: ListActionsProps) {
  if (!openUrl && !onRefresh) return null;
  return (
    <ActionPanel.Section>
      {openUrl && (
        <Action.OpenInBrowser title={openTitle} url={openUrl} icon={Icon.Globe} shortcut={SHORTCUTS.openOnGitHub} />
      )}
      {onRefresh && (
        <Action title="Refresh" icon={Icon.ArrowClockwise} shortcut={SHORTCUTS.refresh} onAction={onRefresh} />
      )}
    </ActionPanel.Section>
  );
}

export function RepoActions({ repo, list, recent }: { repo: Repo; list: ListActionsProps; recent?: boolean }) {
  const seen = () => visit(repo);
  return (
    <ActionPanel title={repo.nameWithOwner}>
      <ActionPanel.Section>
        <Action.OpenInBrowser url={repo.url} onOpen={seen} shortcut={SHORTCUTS.openInBrowser} />
        <Action.Push
          title="Open Repo Menu"
          icon={Icon.AppWindowList}
          target={<RepoMenu repo={repo} />}
          shortcut={SECOND_ACTION}
          onPush={seen}
        />
        <Action.CopyToClipboard
          title="Copy Name with Owner"
          content={repo.nameWithOwner}
          shortcut={SHORTCUTS.copyName}
          onCopy={seen}
        />
        <Action.CopyToClipboard title="Copy URL" content={repo.url} onCopy={seen} />
        <Action
          title={repo.viewerHasStarred ? "Unstar" : "Star"}
          icon={repo.viewerHasStarred ? Icon.StarDisabled : Icon.Star}
          onAction={() => {
            seen();
            void toggleStar(repo);
          }}
        />
        {recent && (
          <Action
            title="Remove from Recently Visited"
            icon={Icon.XMarkCircle}
            style={Action.Style.Destructive}
            shortcut={SHORTCUTS.removeVisited}
            onAction={() => removeVisited(repo.id)}
          />
        )}
      </ActionPanel.Section>
      <ListActions {...list} />
    </ActionPanel>
  );
}

/**
 * Star/Unstar and Watch/Unwatch (no shortcuts) for every item of the repo menu (SPEC, "Repo menu"). The caller
 * leaves it out when the viewer owns the repo. Titles follow the repo's current state.
 */
export function RepoToggleSection({ repo, onAction }: { repo: Repo; onAction?: () => void }) {
  const starred = repo.viewerHasStarred;
  const watching = repo.viewerSubscription === "SUBSCRIBED";
  return (
    <ActionPanel.Section>
      <Action
        title={starred ? "Unstar" : "Star"}
        icon={starred ? Icon.StarDisabled : Icon.Star}
        onAction={() => {
          onAction?.();
          void toggleStar(repo);
        }}
      />
      <Action
        title={watching ? "Unwatch" : "Watch"}
        icon={watching ? Icon.EyeDisabled : Icon.Eye}
        onAction={() => {
          onAction?.();
          void toggleWatch(repo);
        }}
      />
    </ActionPanel.Section>
  );
}

/** Follow/Unfollow (no shortcut) for every item of the user menu (SPEC, "User menu"); left out for the viewer. */
export function FollowSection({ user }: { user: User }) {
  const following = user.viewerIsFollowing;
  return (
    <ActionPanel.Section>
      <Action
        title={following ? "Unfollow" : "Follow"}
        icon={following ? Icon.RemovePerson : Icon.AddPerson}
        onAction={() => void toggleFollow(user)}
      />
    </ActionPanel.Section>
  );
}

export function UserActions({ user, list }: { user: User; list: ListActionsProps }) {
  return (
    <ActionPanel title={user.login}>
      <ActionPanel.Section>
        <Action.OpenInBrowser url={user.url} shortcut={SHORTCUTS.openInBrowser} />
        <Action.Push
          title="Open User Menu"
          icon={Icon.AppWindowList}
          target={<UserMenu user={user} />}
          shortcut={SECOND_ACTION}
        />
        <Action.CopyToClipboard title="Copy Login" content={user.login} />
        {!user.isViewer && (
          <Action
            title={user.viewerIsFollowing ? "Unfollow" : "Follow"}
            icon={user.viewerIsFollowing ? Icon.RemovePerson : Icon.AddPerson}
            onAction={() => void toggleFollow(user)}
          />
        )}
      </ActionPanel.Section>
      <ListActions {...list} />
    </ActionPanel>
  );
}

export function IssueActions({ issue, list }: { issue: Issue; list: ListActionsProps }) {
  const subscribed = issue.viewerSubscription === "SUBSCRIBED";
  const ref = issueRef(issue);
  return (
    <ActionPanel title={ref}>
      <ActionPanel.Section>
        <Action.OpenInBrowser url={issue.url} shortcut={SHORTCUTS.openInBrowser} />
        <Action.CopyToClipboard title="Copy URL" content={issue.url} shortcut={SECOND_ACTION} />
        <Action.Push
          title="Show Details"
          icon={Icon.Document}
          shortcut={SHORTCUTS.showDetails}
          target={<ThreadDetail issue={issue} />}
        />
        <Action.CopyToClipboard title={`Copy ${ref}`} content={ref} />
        <Action
          title={subscribed ? "Unwatch Thread" : "Watch Thread"}
          icon={subscribed ? Icon.EyeDisabled : Icon.Eye}
          onAction={() => void toggleIssueSubscription(issue)}
        />
      </ActionPanel.Section>
      <ListActions {...list} />
    </ActionPanel>
  );
}

export function GistActions({ gist, list }: { gist: Gist; list: ListActionsProps }) {
  return (
    <ActionPanel>
      <ActionPanel.Section>
        <Action.OpenInBrowser url={gist.url} shortcut={SHORTCUTS.openInBrowser} />
        <Action.CopyToClipboard
          title={gist.files.length > 1 ? "Copy Raw URLs" : "Copy Raw URL"}
          content={gist.files.map((f) => f.rawUrl).join("\n")}
          shortcut={SECOND_ACTION}
        />
      </ActionPanel.Section>
      <ListActions {...list} />
    </ActionPanel>
  );
}

export function StarListActions({ starList, list }: { starList: StarList; list: ListActionsProps }) {
  return (
    <ActionPanel>
      <ActionPanel.Section>
        <Action.Push
          title="Show Repositories"
          icon={Icon.List}
          target={
            <MyList
              cacheKey={KEYS.list(starList.id)}
              load={() => fetchListItems(starList.id)}
              title={starList.name}
              webUrl={starList.url}
            />
          }
        />
        <Action.OpenInBrowser url={starList.url} shortcut={SHORTCUTS.openInBrowser} />
      </ActionPanel.Section>
      <ListActions {...list} />
    </ActionPanel>
  );
}

export function ReleaseActions({ release, list }: { release: Release; list: ListActionsProps }) {
  return (
    <ActionPanel>
      <ActionPanel.Section>
        {release.assetCount > 0 && (
          <Action.Push
            title="Show Assets"
            icon={Icon.Download}
            target={
              <AssetsView releaseId={release.id} title={release.name} load={() => fetchReleaseAssets(release.id)} />
            }
          />
        )}
        <Action.OpenInBrowser url={release.url} shortcut={SHORTCUTS.openInBrowser} />
      </ActionPanel.Section>
      <ListActions {...list} />
    </ActionPanel>
  );
}

export function AssetActions({ asset, list }: { asset: Asset; list: ListActionsProps }) {
  return (
    <ActionPanel>
      <ActionPanel.Section>
        <Action.OpenInBrowser title="Download" icon={Icon.Download} url={asset.downloadUrl} />
        <Action.CopyToClipboard title="Copy URL" content={asset.downloadUrl} shortcut={SECOND_ACTION} />
      </ActionPanel.Section>
      <ListActions {...list} />
    </ActionPanel>
  );
}

export function TreeActions({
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
  if (entry.type === "tree") {
    return (
      <ActionPanel>
        <ActionPanel.Section>
          <Action.Push
            title="Enter Folder"
            icon={Icon.Folder}
            target={<TreeView repo={repo} folder={fullPath} />}
            onPush={() => visit(repo)}
          />
          <Action.OpenInBrowser title="Open on GitHub" url={entry.url} shortcut={SHORTCUTS.openInBrowser} />
        </ActionPanel.Section>
        <ListActions {...list} />
      </ActionPanel>
    );
  }
  return (
    <ActionPanel>
      <ActionPanel.Section>
        <Action.OpenInBrowser title="Open Raw" url={entry.url.replace("/blob/", "/raw/")} />
        <Action.OpenInBrowser title="Open on GitHub" url={entry.url} shortcut={SHORTCUTS.openInBrowser} />
        <Action.CopyToClipboard title="Copy Path" content={fullPath} shortcut={SHORTCUTS.copyName} />
      </ActionPanel.Section>
      <ListActions {...list} />
    </ActionPanel>
  );
}

export function NotificationActions({ notification, list }: { notification: Notification; list: ListActionsProps }) {
  return (
    <ActionPanel>
      <ActionPanel.Section>
        <Action.OpenInBrowser url={notification.url} shortcut={SHORTCUTS.openInBrowser} />
        {notification.unread && (
          <Action
            title="Mark as Read"
            icon={Icon.Checkmark}
            shortcut={SECOND_ACTION}
            onAction={() => void markRead(notification)}
          />
        )}
        <Action
          title="Unsubscribe"
          icon={Icon.BellDisabled}
          style={Action.Style.Destructive}
          onAction={() => void unsubscribe(notification)}
        />
      </ActionPanel.Section>
      <ListActions {...list} />
    </ActionPanel>
  );
}

export function TopicActions({ topic, list }: { topic: Topic; list: ListActionsProps }) {
  return (
    <ActionPanel>
      <ActionPanel.Section>
        <Action.OpenInBrowser url={topicUrl(topic.name)} shortcut={SHORTCUTS.openInBrowser} />
        <Action.CopyToClipboard title="Copy Name" content={topic.name} shortcut={SECOND_ACTION} />
      </ActionPanel.Section>
      <ListActions {...list} />
    </ActionPanel>
  );
}

export function CodespaceActions({ codespace, list }: { codespace: Codespace; list: ListActionsProps }) {
  return (
    <ActionPanel>
      <ActionPanel.Section>
        <Action.OpenInBrowser url={codespace.url} shortcut={SHORTCUTS.openInBrowser} />
        <Action.OpenInBrowser
          title="Open Repository"
          icon={Icon.Book}
          url={web(`/${codespace.repository}`)}
          shortcut={SECOND_ACTION}
        />
        <Action.OpenInBrowser
          title="Open in VS Code"
          icon={Icon.Code}
          url={codespaceVSCodeUrl(codespace.name)}
        />
      </ActionPanel.Section>
      <ListActions {...list} />
    </ActionPanel>
  );
}

export function ProjectActions({ project, list }: { project: Project; list: ListActionsProps }) {
  return (
    <ActionPanel>
      <ActionPanel.Section>
        <Action.OpenInBrowser url={project.url} shortcut={SHORTCUTS.openInBrowser} />
      </ActionPanel.Section>
      <ListActions {...list} />
    </ActionPanel>
  );
}

/** A Retry action for an empty view after a failed request. */
export function RetryActions({ onRetry, extra }: { onRetry: () => void; extra?: ReactNode }) {
  return (
    <ActionPanel>
      <Action title="Retry" icon={Icon.ArrowClockwise} onAction={onRetry} />
      {extra}
    </ActionPanel>
  );
}
