// Search Repositories (SPEC, "Search Repositories"): typing matches the viewer's related repos and Recently
// Visited instantly; "Search GitHub for …" runs the full search for the same text. Own filtering, because
// that item must stay visible whatever is typed.

import type { LaunchProps } from '@raycast/api';
import type { Repo } from './api/types';
import { Action, ActionPanel, Icon, List } from '@raycast/api';
import { useMemo, useState } from 'react';
import { webSearchUrl } from './api/urls';
import { RepoItem } from './components/items';
import { useRecentlyVisited, useRelatedRepos } from './lib/hooks';
import { isTinycast, SHORTCUTS } from './lib/host';
import { matches, matchWords } from './lib/match';
import { SearchResults } from './views/SearchResults';

/** Filters repos by the workflow's match rule, computing each repo's words once. */
function useFiltered(repos: Repo[], query: string): Repo[] {
  const indexed = useMemo(() => repos.map(repo => ({
    repo,
    words: matchWords(repo.nameWithOwner),
  })), [repos]);
  return useMemo(
    () => (query.trim()
      ? indexed.filter(i => matches(i.words, query)).map(i => i.repo)
      : repos),
    [indexed, query, repos],
  );
}

export default function Command(props: LaunchProps<{ arguments: Arguments.SearchRepositories }>) {
  const seed = (props.arguments.query ?? '').trim();
  const [text, setText] = useState(isTinycast ? '' : seed);
  // Tinycast can't pre-fill the bar: the seed stays in front of whatever is typed.
  const query = (isTinycast
    ? [
        seed,
        text.trim(),
      ].filter(Boolean).join(' ')
    : text).trim();

  const recent = useRecentlyVisited();
  const recentIds = useMemo(() => recent.map(r => r.id), [recent]);
  const related = useRelatedRepos(query
    ? recentIds
    : []);
  const recentShown = useFiltered(recent, query);
  const relatedShown = useFiltered(query
    ? related.repos
    : [], query);
  const list = {
    onRefresh: () => void related.revalidate(),
  };

  return (
    <List
      filtering={false}
      isLoading={related.isLoading}
      searchBarPlaceholder={isTinycast && seed
        ? seed
        : 'Search your repositories, or all of GitHub…'}
      onSearchTextChange={setText}
      {...(isTinycast
        ? {}
        : { searchText: text })}
    >
      <List.EmptyView
        icon={Icon.MagnifyingGlass}
        title={query
          ? `No repositories match “${query}”`
          : 'Type to search repositories'}
        description={query ? undefined : 'Recently visited repositories show here.'}
      />
      <List.Section title="Recently Visited">
        {recentShown.map(repo => (
          <RepoItem key={`recent-${repo.id}`} idPrefix="recent-" repo={repo} list={list} recent />
        ))}
      </List.Section>
      {query && (
        <List.Section title="Related Repositories">
          {relatedShown.map(repo => (
            <RepoItem key={repo.id} repo={repo} list={list} />
          ))}
        </List.Section>
      )}
      {/* Top-level, not in a section: Tinycast draws an untitled section as a blank header row. */}
      {query && (
        <List.Item
          id="search-github"
          icon={Icon.MagnifyingGlass}
          title={`Search GitHub for “${query}”`}
          actions={(
            <ActionPanel>
              <Action.Push
                title="Search GitHub"
                icon={Icon.MagnifyingGlass}
                target={<SearchResults type="REPOSITORY" seed={query} />}
              />
              <Action.OpenInBrowser
                title="Open Search on GitHub"
                url={webSearchUrl(query, 'repositories')}
                shortcut={SHORTCUTS.openInBrowser}
              />
            </ActionPanel>
          )}
        />
      )}
    </List>
  );
}
