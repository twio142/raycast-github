// Server-side search results for repos, users, issues/PRs and topics (SPEC, "Search results"). Used by the
// Search Users/Issues/Topics commands, by "Search GitHub for …", and by scoped searches from the menus.
//
// Seed text differs per host: Raycast pre-fills a controlled `searchText`; Tinycast ignores `searchText`, so
// the seed is shown as the placeholder and section title and the typed text is appended to it. A scope
// prefix (`repo:o/r is:issue is:open`, `user:login`) is fixed in both hosts and shown as the section title;
// in issue/PR searches its `is:` state qualifier comes from the state dropdown.

import type { SearchType } from '../api/types';
import type { WebSearchType } from '../api/urls';
import type { FilterConfig, IssueStateFilter } from '../lib/filters';
import { Action, ActionPanel, Icon, List } from '@raycast/api';
import { useState } from 'react';
import { webSearchUrl } from '../api/urls';
import { RetryActions } from '../components/actions';
import { FilterDropdown } from '../components/FilterDropdown';
import { AnyItem, itemKey } from '../components/items';
import { errorMessage } from '../lib/errors';
import { scopeWithState, STATE_TITLES } from '../lib/filters';
import { useDebounced, useSearch, useSessionFilter } from '../lib/hooks';
import { isTinycast, SHORTCUTS } from '../lib/host';

const WEB_TYPES: Record<SearchType, WebSearchType> = {
  REPOSITORY: 'repositories',
  USER: 'users',
  ISSUE: 'issues',
  TOPIC: 'topics',
};

const NOUNS: Record<SearchType, string> = {
  REPOSITORY: 'Repositories',
  USER: 'Users',
  ISSUE: 'Issues and Pull Requests',
  TOPIC: 'Topics',
};

function join(...parts: (string | undefined)[]) {
  return parts
    .map(p => p?.trim())
    .filter(Boolean)
    .join(' ');
}

export interface SearchResultsProps {
  type: SearchType
  /** Text handed to the view: a command's `query` argument or the text behind "Search GitHub for …". */
  seed?: string
  /** A fixed scope, e.g. `repo:o/r is:issue`. */
  prefix?: string
  /** A state dropdown (issue/PR searches): its `is:` qualifier is appended to the fixed prefix. */
  stateFilter?: FilterConfig<IssueStateFilter>
}

export function SearchResults({ type, seed = '', prefix: scope = '', stateFilter }: SearchResultsProps) {
  const [state, setState] = useSessionFilter(stateFilter);
  const prefix = state
    ? scopeWithState(scope, state)
    : scope;
  const [text, setText] = useState(isTinycast ? '' : seed);
  const typed = isTinycast
    ? join(seed, text)
    : text;
  // A state qualifier alone (Search Issues with nothing typed) is not a search.
  const query = join(scope, typed)
    ? join(prefix, typed)
    : '';
  const debounced = useDebounced(query, 350);
  const search = useSearch(type, debounced);

  const webUrl = webSearchUrl(query, WEB_TYPES[type]);
  const list = {
    openUrl: webUrl,
    openTitle: 'Open Search on GitHub',
    onRefresh: () => void search.revalidate(),
  };
  const fixed = isTinycast
    ? join(prefix, seed)
    : prefix;
  const placeholder = isTinycast && seed
    ? seed
    : `Search ${NOUNS[type]}…`;
  const pending = query !== debounced;

  // No untitled section: Tinycast draws one as a blank header row.
  const results = (
    <>
      {search.items.map(item => (
        <AnyItem key={itemKey(item)} item={item} list={list} />
      ))}
      {isTinycast && search.hasNextPage && (
        <List.Item
          id="load-more"
          icon={Icon.Plus}
          title="Load More Results"
          actions={(
            <ActionPanel>
              <Action title="Load More Results" icon={Icon.Plus} onAction={() => void search.loadMore()} />
              <Action.OpenInBrowser title="Open Search on GitHub" url={webUrl} shortcut={SHORTCUTS.openInBrowser} />
            </ActionPanel>
          )}
        />
      )}
    </>
  );

  return (
    <List
      filtering={false}
      isLoading={search.isLoading || pending}
      navigationTitle={`Search ${NOUNS[type]}`}
      searchBarPlaceholder={placeholder}
      onSearchTextChange={setText}
      searchBarAccessory={
        stateFilter && state
          ? (
              <FilterDropdown
                config={stateFilter}
                value={state}
                titles={STATE_TITLES}
                tooltip="State"
                onChange={setState}
              />
            )
          : undefined
      }
      {...(isTinycast
        ? {}
        : { searchText: text })}
      {...(!isTinycast && search.hasNextPage
        ? {
            pagination: {
              pageSize: 20,
              hasMore: search.hasNextPage,
              onLoadMore: () => void search.loadMore(),
            },
          }
        : {})}
    >
      {!query
        ? (
            <List.EmptyView icon={Icon.MagnifyingGlass} title={`Search GitHub ${NOUNS[type]}`} />
          )
        : search.error && search.items.length === 0
          ? (
              <List.EmptyView
                icon={Icon.Warning}
                title="Search failed"
                description={errorMessage(search.error)}
                actions={(
                  <RetryActions
                    onRetry={() => void search.revalidate()}
                    extra={<Action.OpenInBrowser title="Open Search on GitHub" url={webUrl} shortcut={SHORTCUTS.openInBrowser} />}
                  />
                )}
              />
            )
          : (
              <List.EmptyView
                icon={search.isLoading || pending ? Icon.CircleProgress : Icon.MagnifyingGlass}
                title={search.isLoading || pending
                  ? 'Searching…'
                  : `No results for “${query}”`}
                actions={(
                  <ActionPanel>
                    <Action.OpenInBrowser title="Open on GitHub" url={webUrl} shortcut={SHORTCUTS.openInBrowser} />
                  </ActionPanel>
                )}
              />
            )}
      {search.searched && (fixed
        ? <List.Section title={fixed}>{results}</List.Section>
        : results)}
    </List>
  );
}
