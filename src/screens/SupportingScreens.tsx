import React from 'react';
import { Fingerprint, KeyRound, ShieldCheck } from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { getScreenMeta } from '../data/screensMeta';
import { ActionButton, CalloutBox, MetricRow, Panel, PanelHeader, StatusLabel } from '../design-system';
import { Screen21BatteryStatus } from './Screen21BatteryStatus';

export const PreservedScreen01To05: React.FC = () => {
  const { activeScreen, setActiveScreen } = useSimulation();
  const meta = getScreenMeta(activeScreen);

  return (
    <Panel padding="lg" className="h-full flex flex-col justify-between">
      <div>
        <PanelHeader title={`${meta.code} · ${meta.title}`} right={<StatusLabel boxed>RESERVED</StatusLabel>} />
        <CalloutBox>
          Reserved ownership overview slot. Return to Drive Ready split-screen to operate the Honda Prelude simulation.
        </CalloutBox>
      </div>
      <div>
        <ActionButton variant="primary" onClick={() => setActiveScreen(16)}>
          OPEN SPLIT-SCREEN DRIVE
        </ActionButton>
      </div>
    </Panel>
  );
};

export const IdentityAndAccessScreens: React.FC = () => {
  const { activeScreen, carUnlocked, setActiveScreen } = useSimulation();
  if (activeScreen === 21) {
    return <Screen21BatteryStatus />;
  }
  const meta = getScreenMeta(activeScreen);

  return (
    <Panel padding="lg" className="h-full flex flex-col justify-between">
      <div>
        <PanelHeader
          title={`${meta.code} · ${meta.title}`}
          right={
            <StatusLabel tone={carUnlocked ? 'nominal' : 'muted'} boxed>
              {carUnlocked ? 'UNLOCKED' : 'LOCKED'}
            </StatusLabel>
          }
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
          <div>
            <MetricRow label="Access PIN" value="369 (Driver Enrolled)" />
            <MetricRow label="Digital Key" value="Honda Prelude Owner Credential" tone="cyan" />
            <MetricRow label="Biometric Fallback" value="Active" tone="nominal" />
          </div>
          <CalloutBox title="DIGITAL KEY CREDENTIAL">
            <div className="flex items-center gap-2 mb-1 text-neutral-900 font-semibold">
              <Fingerprint className="w-4 h-4 text-cyan-700" />
              <KeyRound className="w-4 h-4 text-emerald-600" />
              <span>Hardware-Backed Keychain</span>
            </div>
            Use PIN 369 on the Drive screen access keypad to unlock the vehicle and lock in your San Francisco corridor route.
          </CalloutBox>
        </div>
      </div>
      <div className="flex gap-2">
        <ActionButton variant="primary" onClick={() => setActiveScreen(16)}>
          <ShieldCheck className="w-3.5 h-3.5" />
          RETURN TO DRIVE SPLIT SCREEN
        </ActionButton>
      </div>
    </Panel>
  );
};

export const PlaceholderSupportingScreen: React.FC = () => {
  const { activeScreen, setActiveScreen } = useSimulation();
  const meta = getScreenMeta(activeScreen);

  return (
    <Panel padding="lg" className="h-full flex flex-col justify-between">
      <div>
        <PanelHeader title={`${meta.code} · ${meta.title}`} right={<StatusLabel boxed>MVP</StatusLabel>} />
        <CalloutBox>{meta.breadcrumb}</CalloutBox>
      </div>
      <div>
        <ActionButton variant="primary" onClick={() => setActiveScreen(16)}>
          BACK TO DRIVE
        </ActionButton>
      </div>
    </Panel>
  );
};
