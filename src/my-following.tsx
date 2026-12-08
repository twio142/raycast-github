import { fetchMyFollowing } from './api/endpoints';
import { web } from './api/urls';
import { useMe } from './lib/hooks';
import { KEYS } from './lib/keys';
import { MyList } from './views/MyList';

export default function Command() {
  const login = useMe().data?.login;
  return <MyList cacheKey={KEYS.myFollowing} load={fetchMyFollowing} title="My Following" webUrl={login && web(`/${login}?tab=following`)} />;
}
