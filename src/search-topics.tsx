import type { LaunchProps } from '@raycast/api';
import { SearchResults } from './views/SearchResults';

export default function Command(props: LaunchProps<{ arguments: Arguments.SearchTopics }>) {
  return <SearchResults type="TOPIC" seed={(props.arguments.query ?? '').trim()} />;
}
