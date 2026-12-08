import { fetchMyWatching } from './api/endpoints';
import { web } from './api/urls';
import { KEYS } from './lib/keys';
import { MyList } from './views/MyList';

export default function Command() {
  return <MyList cacheKey={KEYS.myWatching} load={fetchMyWatching} title="My Watching Repositories" webUrl={web('/watching')} />;
}
