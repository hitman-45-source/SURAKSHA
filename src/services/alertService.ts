import { API_BASE_URL, USE_MOCK } from '@/config/env';
import alertsMock from '@/mocks/alerts.json';
import type { Alert, AlertChannel, HazardType, RiskLevel } from '@/types';
import { apiClient } from './apiClient';
import { mockRequest } from './mockClient';

const SIMULATED_PUSH_POOL: Omit<Alert, 'id' | 'issuedAt' | 'validUntil'>[] = [
  {
    hazard: 'flood',
    severity: 'severe',
    title: 'CWC Flash Update: Kabini & Jiadhal Tributaries Rising Fast',
    message:
      'Water levels rising at 18 cm/hr. Authorities advise moving vulnerable citizens from riverbank habitations immediately.',
    localizedMessages: {
      en: 'River levels rising at 18 cm/hr. Evacuate riverbank habitations to designated high-plinth shelters.',
      hi: 'नदी का जलस्तर 18 सेमी/घंटा बढ़ रहा है। नदी किनारे की बस्तियों से तुरंत सुरक्षित शिविरों में जाएँ।',
      kn: 'ನದಿಯ ನೀರಿನ ಮಟ್ಟ ಗಂಟೆಗೆ 18 ಸೆಂ.ಮೀ ಏರುತ್ತಿದೆ. ನದಿ ದಡದ ನಿವಾಸಿಗಳು ತಕ್ಷಣ ಸುರಕ್ಷಿತ ಶಿಬಿರಗಳಿಗೆ ತೆರಳಿ.',
    },
    affectedZoneIds: ['Z-KER-01', 'Z-ASM-01', 'Z-ASM-02'],
    source: 'CWC',
    instructions: [
      'Gather emergency Go-Bag and move to nearest assigned shelter.',
      'Assist elderly and children first.',
    ],
    channels: ['app_push', 'sms', 'siren'],
  },
  {
    hazard: 'cyclone',
    severity: 'severe',
    title: 'IMD Doppler Bulletin: Squally Winds 130–150 km/h Near Puri Coast',
    message:
      'Outer rainbands hitting Puri & Chilika coast. Suspend all coastal road travel and remain inside cyclone shelters.',
    localizedMessages: {
      en: 'Outer cyclone bands hitting Puri & Chilika. Stay inside reinforced cyclone shelters.',
      hi: 'पुरी और चिल्का तट पर चक्रवात की तेज़ हवाएँ। पक्के चक्रवात आश्रयों के अंदर ही रहें।',
      kn: 'ಪುರಿ ಮತ್ತು ಚಿಲಿಕಾ ಕರಾವಳಿಗೆ ಚಂಡಮಾರುತ ಅಪ್ಪಳಿಸುತ್ತಿದೆ. ಸುರಕ್ಷಿತ ಆಶ್ರಯದೊಳಗೆ ಇರಿ.',
    },
    affectedZoneIds: ['Z-ODI-01', 'Z-ODI-03'],
    source: 'IMD',
    instructions: [
      'Stay away from glass windows and coastal power lines.',
      'Listen to All India Radio / SURAKSHA alerts for all-clear.',
    ],
    channels: ['app_push', 'sms', 'siren', 'radio'],
  },
  {
    hazard: 'landslide',
    severity: 'high',
    title: 'GSI Slope Inclinometer Alert: Kodagu & Joshimath Sectors',
    message:
      'Subsurface pore pressure crossed threshold in Bhagamandala and Joshimath sectors. Precautionary evacuation active.',
    localizedMessages: {
      en: 'Slope sensors triggered in Bhagamandala & Joshimath. Follow evacuation wardens to transit camps.',
      hi: 'भागमंडला और जोशीमठ में ढलान सेंसर सक्रिय। शिविरों में जाने के लिए वार्डन के निर्देशों का पालन करें।',
      kn: 'ಭಾಗಮಂಡಲ ಮತ್ತು ಜೋಶಿಮಠದಲ್ಲಿ ಭೂಕುಸಿತ ಸಂವೇದಕ ಎಚ್ಚರಿಕೆ ನೀಡಿದೆ. ಸುರಕ್ಷಿತ ಶಿಬಿರಗಳಿಗೆ ತೆರಳಿ.',
    },
    affectedZoneIds: ['Z-KAR-01', 'Z-UKH-01'],
    source: 'GSI',
    instructions: ['Avoid steep road cuts and evacuate before dusk.'],
    channels: ['app_push', 'sms'],
  },
];

export interface BroadcastAlertInput {
  hazard: HazardType;
  severity: RiskLevel;
  title: string;
  message: string;
  localizedMessages?: Partial<Record<'en' | 'hi' | 'kn', string>>;
  affectedZoneIds: string[];
  channels: AlertChannel[];
  instructions?: string[];
}

/**
 * Fetches currently active disaster alerts.
 * Backend endpoint: GET /api/alerts
 */
export async function getActiveAlerts(): Promise<Alert[]> {
  if (USE_MOCK) {
    return mockRequest(() => alertsMock as unknown as Alert[]);
  }
  return apiClient.get<Alert[]>('/api/alerts');
}

/**
 * Broadcasts a new alert (or returns the newly created alert record in mock mode).
 * Backend endpoint: POST /api/alerts
 */
export async function broadcastAlert(input: BroadcastAlertInput): Promise<Alert> {
  if (USE_MOCK) {
    return mockRequest(() => ({
      id: `ALT-${Date.now().toString().slice(-4)}`,
      hazard: input.hazard,
      severity: input.severity,
      title: input.title,
      message: input.message,
      localizedMessages: input.localizedMessages,
      affectedZoneIds: input.affectedZoneIds,
      issuedAt: new Date().toISOString(),
      validUntil: new Date(Date.now() + 12 * 3600000).toISOString(),
      source: 'Local',
      instructions:
        input.instructions && input.instructions.length > 0
          ? input.instructions
          : ['Follow district disaster control room directions and move to safe shelters.'],
      channels: input.channels,
    }));
  }

  return apiClient.post<Alert>('/api/alerts', input);
}

/**
 * Subscribes to live alert pushes.
 * Mock mode: pushes a simulated alert roughly every 60s.
 * Real backend: connects via WebSocket to WS /ws/alerts.
 */
export function subscribeAlerts(callback: (alert: Alert) => void, intervalMs = 60000): () => void {
  if (USE_MOCK) {
    let idx = 0;
    const timer = window.setInterval(() => {
      const tpl = SIMULATED_PUSH_POOL[idx % SIMULATED_PUSH_POOL.length];
      idx += 1;
      const now = Date.now();
      callback({
        ...tpl,
        id: `ALT-LIVE-${now.toString().slice(-5)}`,
        issuedAt: new Date(now).toISOString(),
        validUntil: new Date(now + 8 * 3600000).toISOString(),
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }

  const wsBase = API_BASE_URL.replace(/^http/, 'ws');
  const ws = new WebSocket(`${wsBase}/ws/alerts`);
  ws.onmessage = (event) => {
    try {
      const alert = JSON.parse(event.data) as Alert;
      callback(alert);
    } catch {
      // ignore malformed messages
    }
  };
  return () => ws.close();
}
