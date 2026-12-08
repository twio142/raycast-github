import { fetchCodespaces } from './api/endpoints';
import { web } from './api/urls';
import { KEYS } from './lib/keys';
import { MyList } from './views/MyList';

export default function Command() {
  return <MyList cacheKey={KEYS.myCodespaces} load={fetchCodespaces} title="My Codespaces" webUrl={web('/codespaces')} />;
}
