// My Issues and My Pull Requests: the generic My list with a state dropdown (SPEC, "Filters"). Each state is
// cached under its own key; Open keeps the plain `myIssues` / `myPRs` key that Search Repositories reads.

import type { IssueStateFilter } from '../lib/filters';
import { fetchMyIssues, fetchMyPRs } from '../api/endpoints';
import { web } from '../api/urls';
import { FilterDropdown } from '../components/FilterDropdown';
import { FILTERS, STATE_TITLES } from '../lib/filters';
import { useSessionFilter } from '../lib/hooks';
import { KEYS } from '../lib/keys';
import { MyList } from './MyList';

const KINDS = {
  issue: {
    filter: FILTERS.myIssues,
    key: KEYS.myIssuesIn,
    load: fetchMyIssues,
    title: 'My Issues',
    noun: 'issues',
    path: '/issues',
  },
  pr: {
    filter: FILTERS.myPRs,
    key: KEYS.myPRsIn,
    load: fetchMyPRs,
    title: 'My Pull Requests',
    noun: 'pull requests',
    path: '/pulls',
  },
} as const;

export function MyIssueList({ kind }: { kind: keyof typeof KINDS }) {
  const k = KINDS[kind];
  const [stored, setState] = useSessionFilter<IssueStateFilter>(k.filter);
  const state = stored ?? k.filter.fallback;
  return (
    <MyList
      cacheKey={k.key(state)}
      load={() => k.load(state)}
      title={k.title}
      webUrl={web(k.path)}
      emptyTitle={state === 'all'
        ? `No ${k.noun}`
        : `No ${state} ${k.noun}`}
      searchBarAccessory={(
        <FilterDropdown
          config={k.filter}
          value={state}
          titles={STATE_TITLES}
          tooltip="State"
          onChange={setState}
        />
      )}
    />
  );
}
