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

function SectionCard({
  title,
  tag,
  children,
}: {
  title: string;
  tag?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="alumni-panel p-4 flex flex-col justify-between min-h-0">
      <div>
        <div className="flex items-center justify-between gap-2 pb-2 mb-3 border-b border-[#00F0FF]/20">
          <div>
            <h2 className="font-display text-xs font-bold tracking-[0.14em] text-[#00F0FF] uppercase">
              {title}
            </h2>
            <div className="w-8 h-[2px] bg-[#00F0FF] mt-1" />
          </div>
          {tag && <span className="font-mono-num text-[10px] text-[#58B0BC]">{tag}</span>}
        </div>
        {children}
      </div>
    </section>
  );
}

/* =========================================================================
   SCREENS 01–05 — PRESERVED NAVIGATION DESTINATIONS (DO NOT INVENT LAYOUTS)
   ========================================================================= */
export const PreservedScreen01To05: React.FC = () => {
  const { activeScreen, setActiveScreen, vehicle, scenarioDef, simStatus } = useSimulation();
  const code = String(activeScreen).padStart(2, '0');

  return (
    <div className="alumni-panel p-6 h-full flex flex-col items-center justify-center text-center">
      <div className="font-mono-num text-xs tracking-[0.2em] text-[#55AAB6] mb-2">
        PRESERVED NAVIGATION DESTINATION · SCREEN {code}
      </div>
      <h2 className="font-display text-2xl font-bold text-[#00F0FF] max-w-xl">
        Screens 01–05 Reserved Outside Reference PDF (06–30)
      </h2>
      <p className="text-sm text-[#89DCE6] max-w-xl mt-2.5 leading-relaxed">
        Per ALUMNI OS MVP PRD v0.4 Section A, navigation destinations for Screens 01–05 are preserved without inventing unreferenced layouts. Your active Honda Prelude simulation ({scenarioDef.code} · {simStatus} · {Math.round(vehicle.speedMph)} MPH) continues running cleanly in the background.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
        <button
          onClick={() => setActiveScreen(16)}
          className="px-5 py-2 rounded-full bg-[#00F0FF] hover:bg-[#5CF6FF] text-[#031015] font-display text-xs font-bold tracking-wider cursor-pointer"
        >
          ENTER DRIVE READY › 16
        </button>
        <button
          onClick={() => setActiveScreen(6)}
          className="px-5 py-2 rounded-full border border-[#00F0FF]/45 text-[#9BE8F0] hover:border-[#00F0FF] font-display text-xs font-bold tracking-wider cursor-pointer"
        >
          OPEN SERVICE STATUS › 06
        </button>
        <button
          onClick={() => setActiveScreen(30)}
          className="px-5 py-2 rounded-full border border-[#00F0FF]/30 text-[#7AD5E0] hover:border-[#00F0FF] font-display text-xs font-bold tracking-wider cursor-pointer"
        >
          CONNECTED ECOSYSTEM › 30
        </button>
      </div>
    </div>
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
      {/* Clickable Concept Flow Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 alumni-panel-subtle px-3.5 py-2 shrink-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          {flowSteps.map((s) => (
            <button
              key={s.num}
              onClick={() => setActiveScreen(s.num)}
              className={`px-3 py-1 rounded text-[11px] font-display font-bold border cursor-pointer ${
                activeScreen === s.num
                  ? 'bg-[#00F0FF] text-[#031015] border-[#00F0FF]'
                  : 'border-[#00F0FF]/25 text-[#7FD7E2] hover:border-[#00F0FF]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <span className="font-mono-num text-[10px] text-[#F59E0B]">
          CLICKABLE CONCEPT ONLY · NO PRODUCTION KEYLESS / SECURITY CLAIMS
        </span>
      </div>

      <div className="grid grid-cols-12 gap-4 flex-1 min-h-0">
        <div className="col-span-12 lg:col-span-7 flex flex-col">
          {activeScreen === 21 && (
            <SectionCard title="OWNER IDENTITY PROFILE" tag="CONCEPT FLOW">
              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-lg bg-[#06141C] border border-[#00F0FF]/22 flex items-center justify-between">
                  <div>
                    <div className="font-display font-bold text-[#E6FEFF]">Primary Driver Profile</div>
                    <div className="text-[#69C0CC] mt-0.5">ALUMNI ID · Honda Prelude Virtual Owner</div>
                  </div>
                  <span className="font-mono-num text-[#00F0FF]">CONCEPT ACTIVE</span>
                </div>
                <div className="p-3 rounded-lg bg-[#06141C] border border-[#00F0FF]/22 flex items-center justify-between">
                  <div>
                    <div className="font-display font-bold text-[#E6FEFF]">Biometric Enrollment</div>
                    <div className="text-[#69C0CC] mt-0.5">Demonstrative step linked to Screen 22</div>
                  </div>
                  <button
                    onClick={() => setActiveScreen(22)}
                    className="px-3 py-1 rounded bg-[#00F0FF] text-[#031015] font-display text-[11px] font-bold cursor-pointer"
                  >
                    CONFIGURE › 22
                  </button>
                </div>
              </div>
            </SectionCard>
          )}

          {activeScreen === 22 && (
            <SectionCard title="BIOMETRIC ENROLLMENT CONCEPT" tag="CONCEPT FLOW">
              <div className="p-4 rounded-lg bg-[#06141C] border border-[#00F0FF]/25 text-center">
                <Fingerprint className="w-10 h-10 text-[#00F0FF] mx-auto mb-2" />
                <div className="font-display text-sm font-bold text-[#E6FEFF]">
                  {biometricStep === 'ENROLLED'
                    ? 'Demonstrative Biometric Token Recorded (Local UI Only)'
                    : 'Preview Biometric Verification Flow'}
                </div>
                <p className="text-xs text-[#79D0DC] mt-1 max-w-md mx-auto">
                  No real biometric data is captured or stored. Click below to step through the UI concept toward Vehicle Access.
                </p>
                <div className="flex justify-center gap-2 mt-4">
                  <button
                    onClick={() => setBiometricStep(biometricStep === 'IDLE' ? 'ENROLLED' : 'IDLE')}
                    className="px-4 py-1.5 rounded bg-[#00F0FF] text-[#031015] font-display text-xs font-bold cursor-pointer"
                  >
                    {biometricStep === 'ENROLLED' ? 'RESET CONCEPT' : 'SIMULATE ENROLLMENT'}
                  </button>
                  <button
                    onClick={() => setActiveScreen(23)}
                    className="px-4 py-1.5 rounded border border-[#00F0FF]/45 text-[#9BE8F0] font-display text-xs font-bold cursor-pointer"
                  >
                    CONTINUE TO ACCESS › 23
                  </button>
                </div>
              </div>
            </SectionCard>
          )}

          {activeScreen === 23 && (
            <SectionCard title="VEHICLE ACCESS CONTROL" tag="CONCEPT FLOW">
              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-lg bg-[#06141C] border border-[#00F0FF]/22 flex items-center justify-between">
                  <div>
                    <div className="font-display font-bold text-[#E6FEFF]">Virtual Door & Cabin Lock State</div>
                    <div className="text-[#69C0CC]">Demonstrative status — not connected to physical vehicle actuators</div>
                  </div>
                  <span className="font-mono-num text-[#34D399]">SIMULATED UNLOCKED</span>
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => setActiveScreen(24)}
                    className="px-4 py-1.5 rounded bg-[#00F0FF] text-[#031015] font-display text-xs font-bold cursor-pointer"
                  >
                    MANAGE DIGITAL KEY › 24
                  </button>
                  <button
                    onClick={() => setActiveScreen(25)}
                    className="px-4 py-1.5 rounded border border-[#00F0FF]/40 text-[#9BE8F0] font-display text-xs font-bold cursor-pointer"
                  >
                    GUEST ACCESS › 25
                  </button>
                </div>
              </div>
            </SectionCard>
          )}

          {activeScreen === 24 && (
            <SectionCard title="DIGITAL KEY PROVISIONING" tag="CONCEPT FLOW">
              <div className="p-4 rounded-lg bg-[#06141C] border border-[#00F0FF]/25">
                <div className="flex items-center gap-2.5">
                  <KeyRound className="w-6 h-6 text-[#00F0FF]" />
                  <div>
                    <div className="font-display text-sm font-bold text-[#E6FEFF]">
                      Honda Prelude Virtual Key Concept
                    </div>
                    <div className="text-xs text-[#79D0DC]">
                      Status: {keyIssued ? 'Concept Key Active in UI' : 'Ready to Preview'}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setKeyIssued((v) => !v)}
                  className="mt-4 px-4 py-1.5 rounded bg-[#00F0FF] text-[#031015] font-display text-xs font-bold cursor-pointer"
                >
                  {keyIssued ? 'REVOKE CONCEPT KEY' : 'ISSUE CONCEPT KEY'}
                </button>
              </div>
            </SectionCard>
          )}

          {activeScreen === 25 && (
            <SectionCard title="GUEST ACCESS PASS" tag="CONCEPT FLOW">
              <div className="p-4 rounded-lg bg-[#06141C] border border-[#00F0FF]/25">
                <div className="flex items-center gap-2.5">
                  <UserPlus className="w-6 h-6 text-[#00F0FF]" />
                  <div>
                    <div className="font-display text-sm font-bold text-[#E6FEFF]">
                      Temporary Guest Driver Concept
                    </div>
                    <div className="text-xs text-[#79D0DC]">
                      {guestInvited
                        ? 'Concept guest invite queued (Speed limit & geofence preview only).'
                        : 'Configure time-boxed guest access concept for demonstration.'}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setGuestInvited((v) => !v)}
                  className="mt-4 px-4 py-1.5 rounded bg-[#00F0FF] text-[#031015] font-display text-xs font-bold cursor-pointer"
                >
                  {guestInvited ? 'CLEAR CONCEPT INVITE' : 'CREATE CONCEPT GUEST PASS'}
                </button>
              </div>
            </SectionCard>
          )}
        </div>

        <div className="col-span-12 lg:col-span-5 flex flex-col">
          <SectionCard title="SECURITY SCOPE BOUNDARY" tag="MVP v0.4">
            <div className="space-y-3 text-xs text-[#8ADCE6]">
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#06141C] border border-[#00F0FF]/20">
                <Shield className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                <div>
                  Screens 21–25 preserve the ALUMNI OS Identity & Access UX flow as interactive concepts. They do not implement production cryptographic keyless entry, UWB/BLE vehicle unlocking, or hardware enclave attestation.
                </div>
              </div>
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#06141C] border border-[#00F0FF]/20">
                <CheckCircle2 className="w-4 h-4 text-[#00F0FF] shrink-0 mt-0.5" />
                <div>
                  Navigating through Identity & Access preserves the active 3D Honda Prelude driving simulation state without interruption.
                </div>
              </div>
            </div>
          </SectionCard>
        </div>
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
      <div className="col-span-12 lg:col-span-7 flex flex-col">
        <SectionCard title={spec.leftTitle} tag="DEMO PLACEHOLDER">
          <div className="space-y-2">
            {spec.rows.map((r) => (
              <div
                key={r.label}
                className="flex items-center justify-between gap-3 py-2.5 px-3 rounded-lg bg-[#06141C] border border-[#00F0FF]/18 text-xs"
              >
                <span className="text-[#78CED9]">{r.label}</span>
                <span className="font-mono-num text-[#00F0FF]">{r.value}</span>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      <div className="col-span-12 lg:col-span-5 flex flex-col">
        <SectionCard title={spec.rightTitle} tag={`SCREEN ${meta.code}`}>
          <div className="p-3.5 rounded-lg bg-[#06141C] border border-[#00F0FF]/22 text-xs text-[#8ADCE6] leading-relaxed">
            <div className="flex items-center gap-2 font-display font-bold text-[#00F0FF] mb-1.5">
              <Wrench className="w-4 h-4" />
              PRESERVED ALUMNI OS LAYOUT
            </div>
            {spec.note}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              onClick={() => setActiveScreen(16)}
              className="px-4 py-1.5 rounded-full bg-[#00F0FF] text-[#031015] font-display text-xs font-bold cursor-pointer"
            >
              JUMP TO LIVE SIMULATION › 16
            </button>
            <button
              onClick={() => setActiveScreen(meta.nextScreen)}
              className="px-4 py-1.5 rounded-full border border-[#00F0FF]/40 text-[#9BE8F0] font-display text-xs font-bold cursor-pointer"
            >
              NEXT › {String(meta.nextScreen).padStart(2, '0')}
            </button>
          </div>
        </SectionCard>
      </div>
    </div>
  );
};
