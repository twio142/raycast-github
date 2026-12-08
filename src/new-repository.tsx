import type { LaunchProps } from '@raycast/api';
import { NewRepository } from './views/NewRepository';

export default function Command(props: LaunchProps<{ arguments: Arguments.NewRepository }>) {
  return <NewRepository initialName={(props.arguments.name ?? '').trim()} />;
}
