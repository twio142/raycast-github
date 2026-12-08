import type { LaunchProps } from '@raycast/api';
import { SearchResults } from './views/SearchResults';

export default function Command(props: LaunchProps<{ arguments: Arguments.SearchUsers }>) {
  return <SearchResults type="USER" seed={(props.arguments.query ?? '').trim()} />;
}
