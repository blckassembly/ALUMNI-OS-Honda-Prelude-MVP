import React, { useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { SimulationProvider, useSimulation } from './context/SimulationContext';
import { AlumniShell } from './components/AlumniShell';
import {
  Screen16DriveReady,
  Screen17DrivingVisualization,
  Screen18Navigation,
  Screen19Parking,
  Screen20Cabin,
} from './screens/DrivingScreens';
import {
  Screen11ConnectedVehicle,
  Screen12Connectivity,
  Screen13PrivacyAndBudget,
  Screen14DataAccessLog,
  Screen15SecuritySoftware,
  Screen30ConnectedEcosystem,
} from './screens/ConnectedAndSystemScreens';
import {
  IdentityAndAccessScreens,
  PlaceholderSupportingScreen,
  PreservedScreen01To05,
} from './screens/SupportingScreens';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

const ScreenRouter: React.FC = () => {
  const { activeScreen, setActiveScreen, vehicle, setDriveMode } = useSimulation();
  const [parkingView, setParkingView] = useState<'360' | 'FRONT' | 'REAR' | 'LEFT' | 'RIGHT'>('360');

  const handleHeaderAction = (action: string) => {
    if (activeScreen === 19) {
      if (action === 'FRONT') {
        setParkingView('FRONT');
        return;
      }
      if (action === 'REAR') {
        setParkingView('REAR');
        return;
      }
      if (action === '360°') {
        setParkingView('360');
        return;
      }
    }
    if (activeScreen === 16 && action === 'DRIVE MODE') {
      const next =
        vehicle.driveMode === 'COMFORT'
          ? 'SPORT'
          : vehicle.driveMode === 'SPORT'
            ? 'ECO'
            : 'COMFORT';
      setDriveMode(next);
      return;
    }
    if (action === 'CLIMATE' || action === 'MEDIA' || action === 'AUDIO' || action === 'LIGHTING') {
      setActiveScreen(20);
      return;
    }
    if (action === 'ASSIST SETTINGS' || action === 'VERIFY MANIFEST' || action === 'MUSE ADAPTER') {
      setActiveScreen(15);
      return;
    }
    if (action === 'VIEW') {
      setActiveScreen(17);
      return;
    }
    if (action === 'SEARCH' || action === 'ROUTE OPTIONS' || action === 'SAVED') {
      setActiveScreen(18);
      return;
    }
    if (action === 'DRIVE READY') {
      setActiveScreen(16);
      return;
    }
    if (action === 'MUSE BUDGET' || action === 'CONSENT') {
      setActiveScreen(13);
      return;
    }
    if (action === 'ACCESS LOG' || action === 'MODEL TRACE' || action === 'EVENTS' || action === 'AUDIT') {
      setActiveScreen(14);
      return;
    }
    if (action === 'OFFLINE MODE' || action === 'GATEWAY') {
      setActiveScreen(12);
      return;
    }
    if (action === 'DIAGNOSTICS') {
      setActiveScreen(7);
      return;
    }
    if (action === 'DEALER' || action === 'DEALERS') {
      setActiveScreen(9);
      return;
    }
    if (action === 'HISTORY') {
      setActiveScreen(8);
      return;
    }
    if (action === 'SCHEDULE') {
      setActiveScreen(10);
      return;
    }
  };

  const activeHeaderAction =
    activeScreen === 19
      ? parkingView === '360'
        ? '360°'
        : parkingView === 'FRONT'
          ? 'FRONT'
          : parkingView === 'REAR'
            ? 'REAR'
            : undefined
      : undefined;

  let content: React.ReactNode;
  if (activeScreen >= 1 && activeScreen <= 5) {
    content = <PreservedScreen01To05 />;
  } else if (activeScreen === 11) {
    content = <Screen11ConnectedVehicle />;
  } else if (activeScreen === 12) {
    content = <Screen12Connectivity />;
  } else if (activeScreen === 13) {
    content = <Screen13PrivacyAndBudget />;
  } else if (activeScreen === 14) {
    content = <Screen14DataAccessLog />;
  } else if (activeScreen === 15) {
    content = <Screen15SecuritySoftware />;
  } else if (activeScreen === 16) {
    content = <Screen16DriveReady />;
  } else if (activeScreen === 17) {
    content = <Screen17DrivingVisualization />;
  } else if (activeScreen === 18) {
    content = <Screen18Navigation />;
  } else if (activeScreen === 19) {
    content = <Screen19Parking parkingView={parkingView} setParkingView={setParkingView} />;
  } else if (activeScreen === 20) {
    content = <Screen20Cabin />;
  } else if (activeScreen >= 21 && activeScreen <= 25) {
    content = <IdentityAndAccessScreens />;
  } else if (activeScreen === 30) {
    content = <Screen30ConnectedEcosystem />;
  } else {
    content = <PlaceholderSupportingScreen />;
  }

  return (
    <AlumniShell onHeaderAction={handleHeaderAction} activeHeaderAction={activeHeaderAction}>
      {content}
    </AlumniShell>
  );
};

export default function App() {
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      language="en"
      region="US"
      libraries={['marker', 'routes', 'geometry']}
    >
      <div className="h-screen w-screen flex flex-col overflow-hidden bg-alumni-canvas">
        {gmpQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm shrink-0">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}
        <div className="flex-1 min-h-0 overflow-hidden">
          <SimulationProvider>
            <ScreenRouter />
          </SimulationProvider>
        </div>
      </div>
    </APIProvider>
  );
}

