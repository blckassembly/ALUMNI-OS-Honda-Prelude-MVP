import React, { useState } from 'react';
import {
  CheckCircle2,
  Fingerprint,
  KeyRound,
  Shield,
  UserPlus,
  Wrench,
} from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { getScreenMeta } from '../data/screensMeta';
import {
  ActionButton,
  Panel,
  PanelHeader,
  StatusLabel,
  SubCard,
} from '../design-system';

/* =========================================================================
   SCREENS 01–05 — PRESERVED NAVIGATION DESTINATIONS (DO NOT INVENT LAYOUTS)
   ========================================================================= */
export const PreservedScreen01To05: React.FC = () => {
  const { activeScreen, setActiveScreen, vehicle, scenarioDef, simStatus } = useSimulation();
  const code = String(activeScreen).padStart(2, '0');

  return (
    <Panel padding="lg" className="p-6 h-full flex flex-col items-center justify-center text-center">
      <div className="font-mono-num text-xs tracking-[0.2em] text-alumni-text-muted mb-2">
        PRESERVED NAVIGATION DESTINATION · SCREEN {code}
      </div>
      <h2 className="font-display text-2xl font-bold text-alumni-cyan max-w-xl">
        Screens 01–05 Reserved Outside Reference PDF (06–30)
      </h2>
      <p className="text-sm text-alumni-text max-w-xl mt-2.5 leading-relaxed">
        Per ALUMNI OS MVP PRD v0.4 Section A, navigation destinations for Screens 01–05 are preserved without inventing unreferenced layouts. Your active Honda Prelude simulation ({scenarioDef.code} · {simStatus} · {Math.round(vehicle.speedMph)} MPH) continues running cleanly in the background.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
        <ActionButton variant="primary" size="md" pill onClick={() => setActiveScreen(16)}>
          ENTER DRIVE READY › 16
        </ActionButton>
        <ActionButton variant="secondary" size="md" pill onClick={() => setActiveScreen(6)}>
          OPEN SERVICE STATUS › 06
        </ActionButton>
        <ActionButton variant="ghost" size="md" pill onClick={() => setActiveScreen(30)}>
          CONNECTED ECOSYSTEM › 30
        </ActionButton>
      </div>
    </Panel>
  );
};

/* =========================================================================
   SCREENS 21–25 — IDENTITY & ACCESS (Clickable Concepts — Non-Production)
   ========================================================================= */
export const IdentityAndAccessScreens: React.FC = () => {
  const { activeScreen, setActiveScreen } = useSimulation();
  const [biometricStep, setBiometricStep] = useState<'IDLE' | 'ENROLLED'>('IDLE');
  const [keyIssued, setKeyIssued] = useState(false);
  const [guestInvited, setGuestInvited] = useState(false);

  const flowSteps = [
    { num: 21, label: '21 Identity' },
    { num: 22, label: '22 Biometric Setup' },
    { num: 23, label: '23 Vehicle Access' },
    { num: 24, label: '24 Digital Key' },
    { num: 25, label: '25 Guest Access' },
  ];

  return (
    <div className="flex flex-col gap-3.5 h-full">
      <Panel
        as="div"
        variant="subtle"
        padding="none"
        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 shrink-0"
      >
        <div className="flex items-center gap-1.5 flex-wrap">
          {flowSteps.map((s) => (
            <ActionButton
              key={s.num}
              size="xs"
              active={activeScreen === s.num}
              onClick={() => setActiveScreen(s.num)}
            >
              {s.label}
            </ActionButton>
          ))}
        </div>
        <StatusLabel tone="caution">
          CLICKABLE CONCEPT ONLY · NO PRODUCTION KEYLESS / SECURITY CLAIMS
        </StatusLabel>
      </Panel>

      <div className="grid grid-cols-12 gap-4 flex-1 min-h-0">
        <div className="col-span-12 lg:col-span-7 flex flex-col">
          {activeScreen === 21 && (
            <Panel padding="lg" className="flex-1">
              <PanelHeader
                title="OWNER IDENTITY PROFILE"
                right={<StatusLabel tone="muted">CONCEPT FLOW</StatusLabel>}
              />
              <div className="space-y-2.5 text-xs">
                <SubCard className="flex items-center justify-between">
                  <div>
                    <div className="font-display font-bold text-alumni-text-strong">Primary Driver Profile</div>
                    <div className="text-alumni-text-muted mt-0.5">ALUMNI ID · Honda Prelude Virtual Owner</div>
                  </div>
                  <StatusLabel tone="cyan">CONCEPT ACTIVE</StatusLabel>
                </SubCard>
                <SubCard className="flex items-center justify-between">
                  <div>
                    <div className="font-display font-bold text-alumni-text-strong">Biometric Enrollment</div>
                    <div className="text-alumni-text-muted mt-0.5">Demonstrative step linked to Screen 22</div>
                  </div>
                  <ActionButton variant="primary" size="xs" onClick={() => setActiveScreen(22)}>
                    CONFIGURE › 22
                  </ActionButton>
                </SubCard>
              </div>
            </Panel>
          )}

          {activeScreen === 22 && (
            <Panel padding="lg" className="flex-1">
              <PanelHeader
                title="BIOMETRIC ENROLLMENT CONCEPT"
                right={<StatusLabel tone="muted">CONCEPT FLOW</StatusLabel>}
              />
              <SubCard className="p-4 text-center">
                <Fingerprint className="w-10 h-10 text-alumni-cyan mx-auto mb-2" />
                <div className="font-display text-sm font-bold text-alumni-text-strong">
                  {biometricStep === 'ENROLLED'
                    ? 'Demonstrative Biometric Token Recorded (Local UI Only)'
                    : 'Preview Biometric Verification Flow'}
                </div>
                <p className="text-xs text-alumni-text-secondary mt-1 max-w-md mx-auto">
                  No real biometric data is captured or stored. Click below to step through the UI concept toward Vehicle Access.
                </p>
                <div className="flex justify-center gap-2 mt-4">
                  <ActionButton
                    variant="primary"
                    size="sm"
                    onClick={() => setBiometricStep(biometricStep === 'IDLE' ? 'ENROLLED' : 'IDLE')}
                  >
                    {biometricStep === 'ENROLLED' ? 'RESET CONCEPT' : 'SIMULATE ENROLLMENT'}
                  </ActionButton>
                  <ActionButton variant="secondary" size="sm" onClick={() => setActiveScreen(23)}>
                    CONTINUE TO ACCESS › 23
                  </ActionButton>
                </div>
              </SubCard>
            </Panel>
          )}

          {activeScreen === 23 && (
            <Panel padding="lg" className="flex-1">
              <PanelHeader
                title="VEHICLE ACCESS CONTROL"
                right={<StatusLabel tone="muted">CONCEPT FLOW</StatusLabel>}
              />
              <div className="space-y-2.5 text-xs">
                <SubCard className="flex items-center justify-between">
                  <div>
                    <div className="font-display font-bold text-alumni-text-strong">
                      Virtual Door & Cabin Lock State
                    </div>
                    <div className="text-alumni-text-muted">
                      Demonstrative status — not connected to physical vehicle actuators
                    </div>
                  </div>
                  <StatusLabel tone="nominal">SIMULATED UNLOCKED</StatusLabel>
                </SubCard>
                <div className="flex gap-2 pt-2">
                  <ActionButton variant="primary" size="sm" onClick={() => setActiveScreen(24)}>
                    MANAGE DIGITAL KEY › 24
                  </ActionButton>
                  <ActionButton variant="secondary" size="sm" onClick={() => setActiveScreen(25)}>
                    GUEST ACCESS › 25
                  </ActionButton>
                </div>
              </div>
            </Panel>
          )}

          {activeScreen === 24 && (
            <Panel padding="lg" className="flex-1">
              <PanelHeader
                title="DIGITAL KEY PROVISIONING"
                right={<StatusLabel tone="muted">CONCEPT FLOW</StatusLabel>}
              />
              <SubCard className="p-4">
                <div className="flex items-center gap-2.5">
                  <KeyRound className="w-6 h-6 text-alumni-cyan" />
                  <div>
                    <div className="font-display text-sm font-bold text-alumni-text-strong">
                      Honda Prelude Virtual Key Concept
                    </div>
                    <div className="text-xs text-alumni-text-secondary">
                      Status: {keyIssued ? 'Concept Key Active in UI' : 'Ready to Preview'}
                    </div>
                  </div>
                </div>
                <ActionButton
                  variant="primary"
                  size="sm"
                  className="mt-4"
                  onClick={() => setKeyIssued((v) => !v)}
                >
                  {keyIssued ? 'REVOKE CONCEPT KEY' : 'ISSUE CONCEPT KEY'}
                </ActionButton>
              </SubCard>
            </Panel>
          )}

          {activeScreen === 25 && (
            <Panel padding="lg" className="flex-1">
              <PanelHeader
                title="GUEST ACCESS PASS"
                right={<StatusLabel tone="muted">CONCEPT FLOW</StatusLabel>}
              />
              <SubCard className="p-4">
                <div className="flex items-center gap-2.5">
                  <UserPlus className="w-6 h-6 text-alumni-cyan" />
                  <div>
                    <div className="font-display text-sm font-bold text-alumni-text-strong">
                      Temporary Guest Driver Concept
                    </div>
                    <div className="text-xs text-alumni-text-secondary">
                      {guestInvited
                        ? 'Concept guest invite queued (Speed limit & geofence preview only).'
                        : 'Configure time-boxed guest access concept for demonstration.'}
                    </div>
                  </div>
                </div>
                <ActionButton
                  variant="primary"
                  size="sm"
                  className="mt-4"
                  onClick={() => setGuestInvited((v) => !v)}
                >
                  {guestInvited ? 'CLEAR CONCEPT INVITE' : 'CREATE CONCEPT GUEST PASS'}
                </ActionButton>
              </SubCard>
            </Panel>
          )}
        </div>

        <Panel as="aside" padding="lg" className="col-span-12 lg:col-span-5 flex flex-col">
          <PanelHeader
            title="SECURITY SCOPE BOUNDARY"
            right={<StatusLabel tone="muted">MVP v0.4</StatusLabel>}
          />
          <div className="space-y-3 text-xs text-alumni-text-secondary">
            <SubCard className="flex items-start gap-2.5">
              <Shield className="w-4 h-4 text-alumni-caution shrink-0 mt-0.5" />
              <div>
                Screens 21–25 preserve the ALUMNI OS Identity & Access UX flow as interactive concepts. They do not implement production cryptographic keyless entry, UWB/BLE vehicle unlocking, or hardware enclave attestation.
              </div>
            </SubCard>
            <SubCard className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-alumni-cyan shrink-0 mt-0.5" />
              <div>
                Navigating through Identity & Access preserves the active 3D Honda Prelude driving simulation state without interruption.
              </div>
            </SubCard>
          </div>
        </Panel>
      </div>
    </div>
  );
};

/* =========================================================================
   SCREENS 06–10 & 26–29 — EXPLICIT DEMO PLACEHOLDERS PRESERVING LAYOUTS
   ========================================================================= */
const PLACEHOLDER_SPECS: Record<
  number,
  {
    leftTitle: string;
    rightTitle: string;
    rows: Array<{ label: string; value: string }>;
    note: string;
  }
> = {
  6: {
    leftTitle: 'SERVICE OVERVIEW',
    rightTitle: 'UPCOMING ITEMS',
    rows: [
      { label: 'Next Scheduled Maintenance', value: '[ PLACEHOLDER · 10,000 MI ]' },
      { label: 'Tire & Brake Inspection', value: '[ PLACEHOLDER · NOMINAL ]' },
      { label: 'Hybrid / EV High-Voltage Check', value: '[ PLACEHOLDER · OK ]' },
      { label: 'Recall & Campaign Sync', value: '[ PLACEHOLDER · NONE ]' },
    ],
    note: 'Ownership & Service screen 06 layout preserved with explicit demo placeholders until OEM service integration is built.',
  },
  7: {
    leftTitle: 'VEHICLE SUBSYSTEM SCAN',
    rightTitle: 'DIAGNOSTIC SUMMARY',
    rows: [
      { label: 'Powertrain & Traction', value: '[ PLACEHOLDER · NO FAULTS ]' },
      { label: 'Chassis & Braking', value: '[ PLACEHOLDER · NO FAULTS ]' },
      { label: 'Camera Array (Live Sim Count)', value: 'SEE SCREEN 17 (8 VIRTUAL CAMERAS)' },
      { label: 'Battery Thermal Health', value: '[ PLACEHOLDER · 98% ]' },
    ],
    note: 'Diagnostics screen 07 preserves ALUMNI OS structure. Live 8-camera & Safety Supervisor diagnostics operate on Screens 15 & 17.',
  },
  8: {
    leftTitle: 'RECORDED SERVICE LOG',
    rightTitle: 'VERIFICATION STATUS',
    rows: [
      { label: 'Pre-Delivery Inspection', value: '[ PLACEHOLDER · COMPLETED ]' },
      { label: 'Software Baseline Flash', value: '[ PLACEHOLDER · ALUMNI v0.4 ]' },
      { label: 'Cabin Filter & Fluids', value: '[ PLACEHOLDER · RECORDED ]' },
    ],
    note: 'Maintenance History screen 08 uses explicit demo placeholder records while preserving the exact navigation sequence.',
  },
  9: {
    leftTitle: 'AUTHORIZED HONDA DEALER NETWORK',
    rightTitle: 'PREFERRED SERVICE CENTER',
    rows: [
      { label: 'Primary Dealer Node', value: '[ PLACEHOLDER · BAY AREA HONDA ]' },
      { label: 'Service Bay Availability', value: '[ PLACEHOLDER · DEMO DATA ]' },
      { label: 'OEM Parts Synchronization', value: '[ PLACEHOLDER · FEDERATED ]' },
    ],
    note: 'Dealer Network screen 09 preserves OEM dealer relationships referenced in Screen 30 Connected Ecosystem.',
  },
  10: {
    leftTitle: 'APPOINTMENT SCHEDULER',
    rightTitle: 'BOOKING SUMMARY',
    rows: [
      { label: 'Selected Service Package', value: '[ PLACEHOLDER · STANDARD CHECK ]' },
      { label: 'Preferred Window', value: '[ PLACEHOLDER · NEXT AVAILABLE ]' },
      { label: 'Loaner / Mobility Handoff', value: '[ PLACEHOLDER · OPTIONAL ]' },
    ],
    note: 'Service Booking screen 10 retains its original ALUMNI OS wireframe flow and leads directly to Connected Vehicle (Screen 11).',
  },
  26: {
    leftTitle: 'EMERGENCY RECOVERY PROTOCOLS',
    rightTitle: 'TRUSTED CONTACTS',
    rows: [
      { label: 'Owner Recovery Channel', value: '[ PLACEHOLDER · VERIFIED ]' },
      { label: 'Theft Immobilization Hook', value: '[ PLACEHOLDER · DEFERRED ]' },
      { label: 'Emergency Roadside Bridge', value: '[ PLACEHOLDER · STANDBY ]' },
    ],
    note: 'Emergency Recovery screen 26 is retained as a demo placeholder until production OEM telematics integration.',
  },
  27: {
    leftTitle: 'SHARED DRIVERS DIRECTORY',
    rightTitle: 'ACTIVE SHARING RULES',
    rows: [
      { label: 'Primary Owner', value: '[ PLACEHOLDER · FULL ACCESS ]' },
      { label: 'Secondary Family Driver', value: '[ PLACEHOLDER · SCHEDULED ]' },
      { label: 'Valet / Service Profile', value: '[ PLACEHOLDER · RESTRICTED ]' },
    ],
    note: 'Driver Sharing screen 27 preserves the ALUMNI OS sharing architecture with explicit demo placeholder records.',
  },
  28: {
    leftTitle: 'ROLE-BASED PERMISSIONS MATRIX',
    rightTitle: 'POLICY ENFORCEMENT',
    rows: [
      { label: 'Drive & Navigation Scope', value: '[ PLACEHOLDER · OWNER / DRIVER ]' },
      { label: 'Privacy & Data Consent', value: '[ PLACEHOLDER · OWNER ONLY ]' },
      { label: 'Muse AI Adapter Config', value: '[ PLACEHOLDER · OWNER / ADMIN ]' },
    ],
    note: 'Permissions Matrix screen 28 preserves the role governance layout while active simulation continues uninterrupted.',
  },
  29: {
    leftTitle: 'FLEET OPERATIONS OVERVIEW',
    rightTitle: 'VEHICLE GROUP STATUS',
    rows: [
      { label: 'Active Demo Fleet Unit', value: 'HONDA PRELUDE (SIM-PRELUDE-01)' },
      { label: 'Fleet Dispatch Queue', value: '[ PLACEHOLDER · 0 PENDING ]' },
      { label: 'Aggregated Cost Governance', value: 'SEE SCREEN 13 ($10 MUSE CEILING)' },
    ],
    note: 'Fleet Management screen 29 preserves multi-vehicle layout and flows into Screen 30 Connected Ecosystem.',
  },
};

export const PlaceholderSupportingScreen: React.FC = () => {
  const { activeScreen, setActiveScreen } = useSimulation();
  const meta = getScreenMeta(activeScreen);
  const spec = PLACEHOLDER_SPECS[activeScreen] ?? PLACEHOLDER_SPECS[6];

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      <Panel padding="lg" className="col-span-12 lg:col-span-7 flex flex-col">
        <PanelHeader
          title={spec.leftTitle}
          right={<StatusLabel tone="muted">DEMO PLACEHOLDER</StatusLabel>}
        />
        <div className="space-y-2">
          {spec.rows.map((r) => (
            <SubCard
              key={r.label}
              className="flex items-center justify-between gap-3 py-2.5 px-3 text-xs"
            >
              <span className="text-alumni-text-secondary">{r.label}</span>
              <span className="font-mono-num text-alumni-cyan">{r.value}</span>
            </SubCard>
          ))}
        </div>
      </Panel>

      <Panel as="aside" padding="lg" className="col-span-12 lg:col-span-5 flex flex-col">
        <PanelHeader
          title={spec.rightTitle}
          right={<StatusLabel tone="muted">SCREEN {meta.code}</StatusLabel>}
        />
        <SubCard className="p-3.5 text-xs text-alumni-text-secondary leading-relaxed">
          <div className="flex items-center gap-2 font-display font-bold text-alumni-cyan mb-1.5">
            <Wrench className="w-4 h-4" />
            PRESERVED ALUMNI OS LAYOUT
          </div>
          {spec.note}
        </SubCard>
        <div className="mt-4 flex flex-wrap gap-2">
          <ActionButton variant="primary" size="sm" pill onClick={() => setActiveScreen(16)}>
            JUMP TO LIVE SIMULATION › 16
          </ActionButton>
          <ActionButton variant="secondary" size="sm" pill onClick={() => setActiveScreen(meta.nextScreen)}>
            NEXT › {String(meta.nextScreen).padStart(2, '0')}
          </ActionButton>
        </div>
      </Panel>
    </div>
  );
};
