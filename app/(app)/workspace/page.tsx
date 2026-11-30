import { Suspense } from 'react';
import WorkspaceDashboard from '@/src/components/app/workspace/WorkspaceDashboard';
import ConnectReturnGate from '@/src/components/app/connect/ConnectReturnGate';

export default function WorkspacePage() {
  return (
    <Suspense>
      <ConnectReturnGate>
        <WorkspaceDashboard />
      </ConnectReturnGate>
    </Suspense>
  );
}
