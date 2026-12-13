import Dashboard from '@/components/rides/Dashboard';
import { requirePageUser } from '@/lib/server/auth';

export default async function Page() {
  const { name } = await requirePageUser('rider');
  return <Dashboard role="rider" user={{ name }} riding />;
}
