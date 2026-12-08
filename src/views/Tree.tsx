// The repo's file tree (SPEC, "Tree"): every path from one recursive fetch, folders before files. Tinycast
// can't set the search text, so Enter Folder pushes this view scoped to the folder, with paths relative to it.

import type { Repo, Tree } from '../api/types';
import { Action, ActionPanel, Icon, List } from '@raycast/api';
import { useMemo } from 'react';
import { fetchTree } from '../api/endpoints';
import { RetryActions } from '../components/actions';
import { TreeItem } from '../components/items';
import { errorMessage } from '../lib/errors';
import { useResource } from '../lib/hooks';
import { SHORTCUTS } from '../lib/host';
import { KEYS } from '../lib/keys';
import { entriesIn } from '../lib/repos';

export function TreeView({ repo, folder }: { repo: Repo, folder?: string }) {
  const res = useResource<Tree>(KEYS.tree(repo.id), () => fetchTree(repo.id));
  const tree = res.data;
  const entries = useMemo(() => (tree
    ? entriesIn(tree.entries, folder)
    : []), [tree, folder]);
  const list = {
    openUrl: repo.url,
    onRefresh: () => void res.revalidate(),
  };

  return (
    <List
      isLoading={res.isLoading}
      navigationTitle={folder
        ? `${repo.nameWithOwner}/${folder}`
        : repo.nameWithOwner}
      searchBarPlaceholder={folder
        ? `Filter ${folder}/…`
        : `Filter ${repo.nameWithOwner}…`}
    >
      {res.error && !tree
        ? (
            <List.EmptyView
              icon={Icon.Warning}
              title="Couldn't load the tree"
              description={errorMessage(res.error)}
              actions={<RetryActions onRetry={() => void res.revalidate()} />}
            />
          )
        : (
            <List.EmptyView icon={res.isLoading ? Icon.CircleProgress : Icon.Folder} title={res.isLoading ? 'Loading…' : 'Empty'} />
          )}
      {tree?.truncated && !folder && (
        <List.Item
          id="truncated"
          icon={Icon.Warning}
          title="The tree is too large and was truncated by GitHub"
          subtitle="Open the repository to see everything"
          actions={(
            <ActionPanel>
              <Action.OpenInBrowser url={repo.url} shortcut={SHORTCUTS.openInBrowser} />
            </ActionPanel>
          )}
        />
      )}
      <List.Section title={folder}>
        {entries.map((entry) => {
          const fullPath = folder
            ? `${folder}/${entry.path}`
            : entry.path;
          return <TreeItem key={fullPath} entry={entry} fullPath={fullPath} repo={repo} list={list} />;
        })}
      </List.Section>
    </List>
  );
}
