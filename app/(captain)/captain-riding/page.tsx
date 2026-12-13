import Dashboard from '@/components/rides/Dashboard';
import { requirePageUser } from '@/lib/server/auth';

export default async function Page() {
  const { name, vehiclePlate } = await requirePageUser('captain');
  return <Dashboard role="captain" user={{ name, vehiclePlate }} riding />;
}
