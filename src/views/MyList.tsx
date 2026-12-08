// The My lists (repos, stars, lists, gists, issues, …): one generic cached list with built-in filtering on
// the match-string keywords, Open on GitHub (⌘⇧O) and Refresh (⌘R) on every item.

import type { AnyItemData } from '../components/items';
import { Icon, List } from '@raycast/api';
import { RetryActions } from '../components/actions';
import { AnyItem, itemKey } from '../components/items';
import { errorMessage } from '../lib/errors';
import { useResource } from '../lib/hooks';

export interface MyListProps<T extends AnyItemData> {
  cacheKey: string
  load: (previous: T[] | undefined) => Promise<T[]>
  /** Shown as the search bar placeholder ("Filter <title>…"). */
  title: string
  /** The list's own page on github.com. */
  webUrl?: string
  maxAge?: number
  emptyTitle?: string
  /** A search-bar dropdown (e.g. the state filter of My Issues). */
  searchBarAccessory?: List.Props['searchBarAccessory']
}

export function MyList<T extends AnyItemData>({
  cacheKey,
  load,
  title,
  webUrl,
  maxAge,
  emptyTitle,
  searchBarAccessory,
}: MyListProps<T>) {
  const res = useResource<T[]>(cacheKey, load, { maxAge });
  const items = res.data ?? [];
  const list = {
    openUrl: webUrl,
    onRefresh: () => void res.revalidate(),
  };

  return (
    <List
      isLoading={res.isLoading}
      navigationTitle={title}
      searchBarPlaceholder={`Filter ${title}…`}
      searchBarAccessory={searchBarAccessory}
    >
      {res.error && !res.data
        ? (
            <List.EmptyView
              icon={Icon.Warning}
              title={`Couldn't load ${title}`}
              description={errorMessage(res.error)}
              actions={<RetryActions onRetry={() => void res.revalidate()} />}
            />
          )
        : (
            <List.EmptyView
              icon={res.isLoading ? Icon.CircleProgress : Icon.Tray}
              title={res.isLoading
                ? 'Loading…'
                : (emptyTitle ?? `No ${title}`)}
            />
          )}
      {items.map(item => (
        <AnyItem key={itemKey(item)} item={item} list={list} />
      ))}
    </List>
  );
}
