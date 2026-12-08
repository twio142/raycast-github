// The repo menu (SPEC, "Repo menu"): header, owner, Issues / Pull Requests / Releases with counts, Tree, Fork
// unless the viewer owns it, and the parent if it's a fork. Star / Watch are actions on every item.

import type { Keyboard } from '@raycast/api';
import type { ReactElement } from 'react';
import type { Repo, RepoCounts, User } from '../api/types';
import { Action, ActionPanel, Icon, Image, List, useNavigation } from '@raycast/api';
import { cloneElement, useEffect, useState } from 'react';
import { fetchNode, fetchReleases, fetchRepoDetails, nodeType } from '../api/endpoints';
import { avatarUrl, vscodeRepoUrl } from '../api/urls';
import { RepoToggleSection, RetryActions } from '../components/actions';
import { errorMessage } from '../lib/errors';
import { FILTERS } from '../lib/filters';
import { countLabel } from '../lib/format';
import { useMe, useResource } from '../lib/hooks';
import { SECOND_ACTION, SHORTCUTS } from '../lib/host';
import { KEYS } from '../lib/keys';
import { ownerOf } from '../lib/repos';
import { fork, onPatch, visit } from '../lib/writes';
import { ReleasesView } from './Releases';
import { SearchResults } from './SearchResults';
import { TreeView } from './Tree';
import { UserMenu } from './UserMenu';

/** An item held in local state that follows the optimistic patches applied to it elsewhere. */
export function usePatched<T extends { id: string }>(kind: string, base: T | undefined): T | undefined {
  const [patch, setPatch] = useState<Record<string, unknown>>({});
  const id = base?.id;
  useEffect(() => {
    setPatch({});
    if (!id)
      return;
    return onPatch((k, i, p) => {
      if (k === kind && i === id) {
        setPatch(current => ({
          ...current,
          ...p,
        }));
      }
    });
  }, [kind, id]);
  return base && ({
    ...base,
    ...patch,
  } as T);
}

export function RepoMenu({ repo: given, id, counts: known }: { repo?: Repo, id?: string, counts?: RepoCounts }) {
  const repoId = given?.id ?? id ?? '';
  const node = useResource<Repo | User>(given
    ? undefined
    : KEYS.node(repoId), () => fetchNode(repoId));
  const base = given ?? (node.data?.kind === 'repo'
    ? node.data
    : undefined);
  const repo = usePatched('repo', base);
  const details = useResource<RepoCounts>(known
    ? undefined
    : KEYS.repoDetails(repoId), () => fetchRepoDetails(repoId));
  const counts = known ?? details.data;
  const me = useMe();
  const { push } = useNavigation();

  if (!repo) {
    return (
      <List isLoading={node.isLoading}>
        {node.error
          ? (
              <List.EmptyView
                icon={Icon.Warning}
                title="Repository not found"
                description={errorMessage(node.error)}
                actions={<RetryActions onRetry={() => void node.revalidate()} />}
              />
            )
          : (
              <List.EmptyView icon={Icon.CircleProgress} title="Loading…" />
            )}
      </List>
    );
  }

  const owner = ownerOf(repo.nameWithOwner);
  const ownerIsOrg = nodeType(repo.ownerId) === 'O';
  const owned = me.data?.id === repo.ownerId;
  const seen = () => visit(repo);
  const refresh = () => void details.revalidate();
  const refreshAction = <Action title="Refresh" icon={Icon.ArrowClockwise} shortcut={SHORTCUTS.refresh} onAction={refresh} />;
  // Star / Watch on every item, unless the viewer owns the repo.
  const toggles = owned
    ? null
    : <RepoToggleSection repo={repo} onAction={seen} />;

  const headerActions = [
    <Action.OpenInBrowser key="open" url={repo.url} onOpen={seen} shortcut={SHORTCUTS.openInBrowser} />,
    repo.hasWikiEnabled && <Action.OpenInBrowser key="wiki" title="Open Wiki" icon={Icon.Book} url={`${repo.url}/wiki`} onOpen={seen} />,
    repo.homepageUrl && (
      <Action.OpenInBrowser key="home" title="Open Homepage" icon={Icon.House} url={repo.homepageUrl} onOpen={seen} />
    ),
    <Action.CopyToClipboard key="ssh" title="Copy SSH URL" content={repo.sshUrl} onCopy={seen} />,
    <Action.CopyToClipboard
      key="name"
      title="Copy Name with Owner"
      content={repo.nameWithOwner}
      shortcut={SHORTCUTS.copyName}
      onCopy={seen}
    />,
    <Action.Open key="vscode" title="Open in VS Code" icon={Icon.Code} target={vscodeRepoUrl(repo.url)} onOpen={seen} />,
  ].filter(Boolean) as ReactElement<{ shortcut?: Keyboard.Shortcut }>[];
  // The second action is ⌘↵, whichever it is.
  const [first, second, ...rest] = headerActions;
  const secondWithShortcut = second && cloneElement(second, { shortcut: SECOND_ACTION });

  const countText = (n: number | undefined, noun: string) => (n === undefined
    ? undefined
    : countLabel(n, noun));

  return (
    <List isLoading={details.isLoading || node.isLoading} navigationTitle={repo.nameWithOwner} searchBarPlaceholder="Filter menu…">
      <List.Item
        id="header"
        icon={repo.isPrivate ? Icon.Lock : Icon.Book}
        title={repo.nameWithOwner}
        subtitle={repo.description}
        keywords={[
          'wiki',
          'homepage',
          'ssh',
          'url',
          'link',
          'vscode',
          'code',
        ]}
        actions={(
          <ActionPanel title={repo.nameWithOwner}>
            {first}
            {secondWithShortcut}
            {rest}
            {refreshAction}
            {toggles}
          </ActionPanel>
        )}
      />
      <List.Item
        id="owner"
        icon={{
          source: avatarUrl(owner),
          mask: ownerIsOrg ? Image.Mask.RoundedRectangle : Image.Mask.Circle,
          fallback: Icon.Person,
        }}
        title={owner}
        subtitle={ownerIsOrg ? 'Organization' : 'User'}
        keywords={['user', 'owner', 'org']}
        actions={(
          <ActionPanel>
            <Action.Push title="Open User Menu" icon={Icon.AppWindowList} target={<UserMenu id={repo.ownerId} />} onPush={seen} />
            {refreshAction}
            {toggles}
          </ActionPanel>
        )}
      />
      <List.Item
        id="issues"
        icon={Icon.Circle}
        title="Issues"
        subtitle={countText(counts?.issues, 'open issue')}
        keywords={['issues']}
        actions={(
          <ActionPanel>
            <Action.Push
              title="Search Issues"
              icon={Icon.MagnifyingGlass}
              target={<SearchResults type="ISSUE" prefix={`repo:${repo.nameWithOwner} is:issue`} stateFilter={FILTERS.repoIssues} />}
              onPush={seen}
            />
            <Action.OpenInBrowser url={`${repo.url}/issues`} shortcut={SHORTCUTS.openInBrowser} onOpen={seen} />
            {refreshAction}
            {toggles}
          </ActionPanel>
        )}
      />
      <List.Item
        id="pulls"
        icon={Icon.Shuffle}
        title="Pull Requests"
        subtitle={countText(counts?.pullRequests, 'open pull request')}
        keywords={['prs', 'pull', 'requests']}
        actions={(
          <ActionPanel>
            <Action.Push
              title="Search Pull Requests"
              icon={Icon.MagnifyingGlass}
              target={<SearchResults type="ISSUE" prefix={`repo:${repo.nameWithOwner} is:pr`} stateFilter={FILTERS.repoPRs} />}
              onPush={seen}
            />
            <Action.OpenInBrowser url={`${repo.url}/pulls`} shortcut={SHORTCUTS.openInBrowser} onOpen={seen} />
            {refreshAction}
            {toggles}
          </ActionPanel>
        )}
      />
      {counts?.releases !== 0 && (
        <List.Item
          id="releases"
          icon={Icon.Tag}
          title="Releases"
          subtitle={countText(counts?.releases, 'release')}
          keywords={['releases', 'tags']}
          actions={(
            <ActionPanel>
              <Action.Push
                title="Show Releases"
                icon={Icon.Tag}
                target={<ReleasesView repo={repo} load={() => fetchReleases(repo.id)} />}
                onPush={seen}
              />
              <Action.OpenInBrowser url={`${repo.url}/releases`} shortcut={SHORTCUTS.openInBrowser} onOpen={seen} />
              {refreshAction}
              {toggles}
            </ActionPanel>
          )}
        />
      )}
      <List.Item
        id="tree"
        icon={Icon.Tree}
        title="Tree"
        keywords={['tree', 'files', 'browse']}
        actions={(
          <ActionPanel>
            <Action.Push title="Show Tree" icon={Icon.Tree} target={<TreeView repo={repo} />} onPush={seen} />
            <Action.OpenInBrowser url={repo.url} shortcut={SHORTCUTS.openInBrowser} onOpen={seen} />
            {refreshAction}
            {toggles}
          </ActionPanel>
        )}
      />
      {!owned && (
        <List.Item
          id="fork"
          icon={Icon.Duplicate}
          title="Fork"
          subtitle="Default branch only"
          keywords={['fork']}
          actions={(
            <ActionPanel>
              <Action
                title="Fork"
                icon={Icon.Duplicate}
                onAction={async () => {
                  seen();
                  const created = await fork(repo, true);
                  if (created)
                    push(<RepoMenu repo={created} />);
                }}
              />
              <Action.OpenInBrowser url={`${repo.url}/fork`} shortcut={SHORTCUTS.openInBrowser} onOpen={seen} />
              <Action
                title="Fork with All Branches"
                icon={Icon.Duplicate}
                onAction={async () => {
                  seen();
                  const created = await fork(repo, false);
                  if (created)
                    push(<RepoMenu repo={created} />);
                }}
              />
              {refreshAction}
              {toggles}
            </ActionPanel>
          )}
        />
      )}
      {repo.parent && (
        <List.Item
          id="parent"
          icon={Icon.Duplicate}
          title={repo.parent.nameWithOwner}
          subtitle="Forked from"
          keywords={['fork', 'parent', 'upstream']}
          actions={(
            <ActionPanel>
              <Action.Push title="Open Repo Menu" icon={Icon.AppWindowList} target={<RepoMenu id={repo.parent.id} />} />
              <Action.OpenInBrowser url={repo.parent.url} shortcut={SHORTCUTS.openInBrowser} />
              {refreshAction}
              {toggles}
            </ActionPanel>
          )}
        />
      )}
    </List>
  );
}
