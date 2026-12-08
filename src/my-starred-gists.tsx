import { fetchGists } from './api/endpoints';
import { gistsUrl } from './api/urls';
import { useMe } from './lib/hooks';
import { KEYS } from './lib/keys';
import { MyList } from './views/MyList';

export default function Command() {
  const login = useMe().data?.login;
  return <MyList cacheKey={KEYS.myStarredGists} load={() => fetchGists(true)} title="My Starred Gists" webUrl={login && gistsUrl(login, true)} />;
}
