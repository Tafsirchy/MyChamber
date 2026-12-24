import { DEMO_ACCOUNTS } from '@/server/adapters/auth-adapter';
import { getServerContext } from '@/server/context';
import { getPanelActorFromCookies } from '@/server/panel-auth';
import { DEMO_DOCTOR_ID } from '@/server/seed/demo-seed';
import { PanelLoginView } from '@/components/panel/panel-login-view';

export const dynamic = 'force-dynamic';

export default async function PanelLoginPage() {
  const ctx = getServerContext();
  const [currentActor, state] = await Promise.all([
    getPanelActorFromCookies(),
    ctx.store.read(),
  ]);

  const chambers = state.chambers.filter(
    (c) => c.doctorId === DEMO_DOCTOR_ID && c.active,
  );

  return (
    <PanelLoginView
      accounts={Object.values(DEMO_ACCOUNTS)}
      chambers={chambers}
      currentActor={currentActor}
    />
  );
}
