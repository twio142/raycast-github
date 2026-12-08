import { fetchMyProjects } from './api/endpoints';
import { web } from './api/urls';
import { useMe } from './lib/hooks';
import { KEYS } from './lib/keys';
import { MyList } from './views/MyList';

export default function Command() {
  const login = useMe().data?.login;
  return <MyList cacheKey={KEYS.myProjects} load={fetchMyProjects} title="My Projects" webUrl={login && web(`/${login}?tab=projects`)} />;
}
