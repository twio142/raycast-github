import type { LaunchProps } from '@raycast/api';
import { FILTERS } from './lib/filters';
import { SearchResults } from './views/SearchResults';

export default function Command(props: LaunchProps<{ arguments: Arguments.SearchIssues }>) {
  return <SearchResults type="ISSUE" seed={(props.arguments.query ?? '').trim()} stateFilter={FILTERS.searchIssues} />;
}
