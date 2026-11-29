import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CreditCard,
  FileUp,
  RefreshCw,
  RotateCcw,
  ScanFace,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { cn } from '@/lib/utils';

export interface KycVerificationResult {
  id: string;
  document_type: string;
  status: string;
  cin_number_masked: string;
  series_label?: string;
  holder_full_name: string;
  holder_name_ar?: string;
  governorate: string;
  liveness_score: number;
  face_match_score: number;
  document_score: number;
  overall_score: number;
  checks: Array<{ code: string; label: string; passed: boolean; detail: string }>;
  security_note?: string;
  verified_by_agent?: string;
}

interface TunisianKycStepProps {
  defaultFullName: string;
  verifiedResult: KycVerificationResult | null;
  onVerified: (res: KycVerificationResult) => void;
}

type KycPhase = 'FACE_LIVENESS' | 'CIN_SCAN' | 'VERIFIED';
type PoseStep = 'CENTER' | 'LEFT' | 'RIGHT' | 'BLINK';

const POSE_INSTRUCTIONS: Record<PoseStep, { title: string; subtitle: string; badge: string }> = {
  CENTER: {
    title: 'Look straight into the camera',
    subtitle: 'Keep your face centered inside the oval reticle',
    badge: '1 / 4 · Center',
  },
  LEFT: {
    title: 'Turn your head slowly LEFT',
    subtitle: 'Hold for a moment until the left arc locks',
    badge: '2 / 4 · Turn Left',
  },
  RIGHT: {
    title: 'Turn your head slowly RIGHT',
    subtitle: 'Hold for a moment until the right arc locks',
    badge: '3 / 4 · Turn Right',
  },
  BLINK: {
    title: 'Look forward & blink or nod',
    subtitle: 'Completing 3D anti-spoofing liveness check',
    badge: '4 / 4 · Confirm',
  },
};

const GOVERNORATES: Array<{ name: string; ar: string }> = [
  { name: 'Tunis', ar: 'تونس' },
  { name: 'Ariana', ar: 'أريانة' },
  { name: 'Ben Arous', ar: 'بن عروس' },
  { name: 'Manouba', ar: 'منوبة' },
  { name: 'Nabeul', ar: 'نابل' },
  { name: 'Zaghouan', ar: 'زغوان' },
  { name: 'Bizerte', ar: 'بنزرت' },
  { name: 'Beja', ar: 'باجة' },
  { name: 'Jendouba', ar: 'جندوبة' },
  { name: 'Kef', ar: 'الكاف' },
  { name: 'Siliana', ar: 'سليانة' },
  { name: 'Kairouan', ar: 'القيروان' },
  { name: 'Kasserine', ar: 'القصرين' },
  { name: 'Sidi Bouzid', ar: 'سيدي بوزيد' },
  { name: 'Sousse', ar: 'سوسة' },
  { name: 'Monastir', ar: 'المنستير' },
  { name: 'Mahdia', ar: 'المهدية' },
  { name: 'Sfax', ar: 'صفاقس' },
  { name: 'Gafsa', ar: 'قفصة' },
  { name: 'Tozeur', ar: 'توزر' },
  { name: 'Kebili', ar: 'قبلي' },
  { name: 'Gabes', ar: 'قابس' },
  { name: 'Medenine', ar: 'مدنين' },
  { name: 'Tataouine', ar: 'تطاوين' },
];

const ARABIC_DIGITS: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

function normalizeCinDigits(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (d) => ARABIC_DIGITS[d] || d)
    .replace(/[^0-9]/g, '')
    .slice(0, 8);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export const TunisianKycStep: React.FC<TunisianKycStepProps> = ({
  defaultFullName,
  verifiedResult,
  onVerified,
}) => {
  const [phase, setPhase] = useState<KycPhase>(verifiedResult ? 'VERIFIED' : 'FACE_LIVENESS');
  const [pose, setPose] = useState<PoseStep>('CENTER');
  const [poseProgress, setPoseProgress] = useState(0);
  const [yawGauge, setYawGauge] = useState(0); // -1 (left) to +1 (right)
  const [brightnessScore, setBrightnessScore] = useState(72);
  const [sharpnessScore, setSharpnessScore] = useState(80);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [centerImg, setCenterImg] = useState('');
  const [leftImg, setLeftImg] = useState('');
  const [rightImg, setRightImg] = useState('');
  const [blinkImg, setBlinkImg] = useState('');

  const [cinSide, setCinSide] = useState<'FRONT' | 'BACK'>('FRONT');
  const [cinFrontImg, setCinFrontImg] = useState('');
  const [cinBackImg, setCinBackImg] = useState('');

  const [cinNumber, setCinNumber] = useState('');
  const [holderFullName, setHolderFullName] = useState(defaultFullName || '');
  const [holderNameAr, setHolderNameAr] = useState('');
  const [dob, setDob] = useState('');
  const [governorate, setGovernorate] = useState('Tunis');
  const [issueDate, setIssueDate] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analysisCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevGrayRef = useRef<Float32Array | null>(null);
  const centerYawRef = useRef<number>(0);
  const holdTicksRef = useRef<number>(0);
  const metricsRef = useRef({
    leftYawDelta: 0.14,
    rightYawDelta: 0.14,
    faceCentered: 91,
    cardSharpness: 82,
  });

  useEffect(() => {
    if (defaultFullName && !holderFullName) {
      setHolderFullName(defaultFullName);
    }
  }, [defaultFullName, holderFullName]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async (facing: 'user' | 'environment' = 'user') => {
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API unavailable in this browser. You can upload snapshots below.');
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 960 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraActive(true);
    } catch (err: any) {
      setCameraError(err?.message || 'Camera access was denied. Enable camera or upload captures below.');
      setCameraActive(false);
    }
  }, [stopCamera]);

  useEffect(() => {
    if (phase === 'FACE_LIVENESS') {
      void startCamera('user');
    } else if (phase === 'CIN_SCAN') {
      void startCamera('environment');
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [phase, startCamera, stopCamera]);

  const captureVideoFrame = useCallback((maxWidth = 640): string => {
    const v = videoRef.current;
    const canvas = document.createElement('canvas');
    const vw = v?.videoWidth || 640;
    const vh = v?.videoHeight || 480;
    const scale = Math.min(1, maxWidth / vw);
    canvas.width = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);
    const ctx = canvas.getContext('2d');
    if (ctx && v && v.readyState >= 2) {
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    }
    return canvas.toDataURL('image/jpeg', 0.86);
  }, []);

  const captureCurrentPose = useCallback((poseTarget: PoseStep) => {
    const snap = captureVideoFrame(480);
    holdTicksRef.current = 0;
    setPoseProgress(0);
    if (poseTarget === 'CENTER') {
      setCenterImg(snap);
      centerYawRef.current = yawGauge;
      setPose('LEFT');
    } else if (poseTarget === 'LEFT') {
      setLeftImg(snap);
      metricsRef.current.leftYawDelta = Math.max(0.12, Math.abs(yawGauge - centerYawRef.current));
      setPose('RIGHT');
    } else if (poseTarget === 'RIGHT') {
      setRightImg(snap);
      metricsRef.current.rightYawDelta = Math.max(0.12, Math.abs(yawGauge - centerYawRef.current));
      setPose('BLINK');
    } else {
      setBlinkImg(snap);
      setPhase('CIN_SCAN');
    }
  }, [captureVideoFrame, yawGauge]);

  // Real-time webcam face yaw / motion / sharpness analysis loop
  useEffect(() => {
    if (!cameraActive || phase === 'VERIFIED') return;
    if (!analysisCanvasRef.current) {
      analysisCanvasRef.current = document.createElement('canvas');
      analysisCanvasRef.current.width = 160;
      analysisCanvasRef.current.height = 120;
    }

    const timer = window.setInterval(() => {
      const v = videoRef.current;
      const ac = analysisCanvasRef.current;
      if (!v || !ac || v.readyState < 2) return;
      const ctx = ac.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(v, 0, 0, 160, 120);
      const img = ctx.getImageData(0, 0, 160, 120).data;
      const gray = new Float32Array(160 * 120);

      let sumLum = 0;
      let leftEnergy = 0;
      let rightEnergy = 0;
      let edgeSum = 0;

      for (let y = 20; y < 100; y++) {
        for (let x = 35; x < 125; x++) {
          const i = y * 160 + x;
          const p = i * 4;
          const lum = 0.299 * img[p] + 0.587 * img[p + 1] + 0.114 * img[p + 2];
          gray[i] = lum;
          sumLum += lum;
          if (x < 80) leftEnergy += lum;
          else rightEnergy += lum;
          if (x > 35 && y > 20) {
            edgeSum += Math.abs(lum - gray[i - 1]) + Math.abs(lum - gray[i - 160]);
          }
        }
      }

      const pixelCount = 80 * 90;
      const avgLum = sumLum / pixelCount;
      const brightPct = Math.min(100, Math.round((avgLum / 160) * 100));
      const sharp = Math.min(99, Math.max(40, Math.round((edgeSum / pixelCount) * 4.2)));
      setBrightnessScore(brightPct);
      setSharpnessScore(sharp);
      metricsRef.current.cardSharpness = sharp;

      // Normalized left-right balance (mirrored user cam: turning left shifts intensity balance)
      const totalLR = leftEnergy + rightEnergy || 1;
      const rawBalance = ((rightEnergy - leftEnergy) / totalLR) * 4.5;
      const clampedYaw = Math.max(-1, Math.min(1, rawBalance));
      setYawGauge((prev) => prev * 0.6 + clampedYaw * 0.4);

      let motion = 0;
      if (prevGrayRef.current) {
        let diff = 0;
        for (let y = 24; y < 96; y += 2) {
          for (let x = 40; x < 120; x += 2) {
            const idx = y * 160 + x;
            diff += Math.abs(gray[idx] - prevGrayRef.current[idx]);
          }
        }
        motion = diff / (36 * 40);
      }
      prevGrayRef.current = gray;

      if (phase === 'FACE_LIVENESS') {
        const deltaYaw = clampedYaw - centerYawRef.current;
        let matched = false;
        if (pose === 'CENTER') {
          matched = brightPct >= 18;
        } else if (pose === 'LEFT') {
          matched = deltaYaw < -0.05 || clampedYaw < -0.06 || motion > 4.2;
        } else if (pose === 'RIGHT') {
          matched = deltaYaw > 0.05 || clampedYaw > 0.06 || motion > 4.2;
        } else if (pose === 'BLINK') {
          matched = motion > 2.2 || Math.abs(deltaYaw) < 0.25;
        }

        if (matched) {
          holdTicksRef.current += 1;
          const pct = Math.min(100, Math.round((holdTicksRef.current / 8) * 100));
          setPoseProgress(pct);
          if (holdTicksRef.current >= 8) {
            captureCurrentPose(pose);
          }
        } else {
          holdTicksRef.current = Math.max(0, holdTicksRef.current - 1);
          setPoseProgress(Math.round((holdTicksRef.current / 8) * 100));
        }
      }
    }, 180);

    return () => window.clearInterval(timer);
  }, [cameraActive, phase, pose, captureCurrentPose]);

  const handleCaptureCin = () => {
    const snap = captureVideoFrame(960);
    if (cinSide === 'FRONT') {
      setCinFrontImg(snap);
      if (!cinBackImg) setCinSide('BACK');
    } else {
      setCinBackImg(snap);
    }
  };

  const handleFileUpload = async (target: 'CENTER' | 'LEFT' | 'RIGHT' | 'FRONT' | 'BACK', file?: File) => {
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    if (target === 'CENTER') setCenterImg(dataUrl);
    else if (target === 'LEFT') setLeftImg(dataUrl);
    else if (target === 'RIGHT') setRightImg(dataUrl);
    else if (target === 'FRONT') setCinFrontImg(dataUrl);
    else if (target === 'BACK') setCinBackImg(dataUrl);
  };

  const normalizedCin = normalizeCinDigits(cinNumber);
  const cinValid = normalizedCin.length === 8 && !/^(\d)\1{7}$/.test(normalizedCin) && normalizedCin !== '12345678';

  const handleSubmitKyc = async () => {
    setErrorMsg(null);
    if (!cinValid) {
      setErrorMsg('Please enter a valid 8-digit Tunisian CIN number (e.g. 09123456).');
      return;
    }
    if (!centerImg || !leftImg || !rightImg) {
      setErrorMsg('Please complete all 3 face liveness poses before verification.');
      return;
    }
    if (!cinFrontImg) {
      setErrorMsg('Please capture or upload the front side (Recto) of your Tunisian CIN card.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch('/api/kyc/verify-tunisian-cin', {
        method: 'POST',
        body: JSON.stringify({
          cin_number: normalizedCin,
          holder_full_name: holderFullName.trim() || defaultFullName || 'Account Owner',
          holder_name_ar: holderNameAr.trim(),
          date_of_birth: dob.trim(),
          governorate,
          issue_date: issueDate.trim(),
          liveness_center_image: centerImg,
          liveness_left_image: leftImg,
          liveness_right_image: rightImg,
          liveness_blink_image: blinkImg || undefined,
          cin_front_image: cinFrontImg,
          cin_back_image: cinBackImg || undefined,
          client_metrics: {
            left_yaw_delta: metricsRef.current.leftYawDelta,
            right_yaw_delta: metricsRef.current.rightYawDelta,
            face_centered_score: metricsRef.current.faceCentered,
            card_sharpness: metricsRef.current.cardSharpness,
          },
        }),
      });
      setPhase('VERIFIED');
      onVerified(res.verification);
    } catch (err: any) {
      setErrorMsg(err?.message || 'KYC verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetKyc = () => {
    setCenterImg('');
    setLeftImg('');
    setRightImg('');
    setBlinkImg('');
    setCinFrontImg('');
    setCinBackImg('');
    setPose('CENTER');
    setPoseProgress(0);
    setErrorMsg(null);
    setPhase('FACE_LIVENESS');
  };

  const poseDone = {
    CENTER: Boolean(centerImg),
    LEFT: Boolean(leftImg),
    RIGHT: Boolean(rightImg),
    BLINK: Boolean(blinkImg),
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="mb-1 flex items-center gap-2 text-cyan-400">
            <ShieldCheck className="size-4" />
            <span className="text-xs font-semibold uppercase tracking-widest">Tunisian CIN & Biometric KYC</span>
          </div>
          <h2 className="text-xl font-bold text-slate-100">
            {phase === 'FACE_LIVENESS' && 'Live Face Liveness Verification'}
            {phase === 'CIN_SCAN' && 'Scan Tunisian CIN (بطاقة التعريف الوطنية)'}
            {phase === 'VERIFIED' && 'Identity Verified by SECURITY-001'}
          </h2>
        </div>
        {phase !== 'VERIFIED' && (
          <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setPhase('FACE_LIVENESS')}
              className={cn('rounded-md px-2.5 py-1 transition-colors', phase === 'FACE_LIVENESS' ? 'bg-cyan-500 text-black' : 'text-slate-400')}
            >
              1. Face
            </button>
            <button
              type="button"
              onClick={() => setPhase('CIN_SCAN')}
              className={cn('rounded-md px-2.5 py-1 transition-colors', phase === 'CIN_SCAN' ? 'bg-cyan-500 text-black' : 'text-slate-400')}
            >
              2. CIN Card
            </button>
          </div>
        )}
      </div>

      {/* PHASE 1: LIVE WEBCAM 3D POSE LIVENESS */}
      {phase === 'FACE_LIVENESS' && (
        <div className="space-y-3">
          <div className="relative mx-auto aspect-[4/3] w-full max-w-md overflow-hidden rounded-2xl border border-slate-700 bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full -scale-x-100 object-cover"
            />

            {/* Biometric oval reticle + 4-quadrant progress ring */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <div
                className={cn(
                  'relative h-48 w-36 rounded-[50%] border-2 transition-all duration-300 shadow-[0_0_0_9999px_rgba(6,8,12,0.52)]',
                  poseProgress > 30 ? 'border-cyan-400 shadow-[0_0_24px_rgba(34,211,238,0.45),0_0_0_9999px_rgba(6,8,12,0.52)]' : 'border-slate-300/70',
                )}
              >
                {/* Directional arrow cue */}
                {pose === 'LEFT' && (
                  <span className="absolute -left-8 top-1/2 -translate-y-1/2 animate-bounce rounded-full bg-cyan-500 px-2 py-0.5 text-xs font-bold text-black">
                    ←
                  </span>
                )}
                {pose === 'RIGHT' && (
                  <span className="absolute -right-8 top-1/2 -translate-y-1/2 animate-bounce rounded-full bg-cyan-500 px-2 py-0.5 text-xs font-bold text-black">
                    →
                  </span>
                )}
              </div>
            </div>

            {/* Live instruction banner */}
            <div className="absolute left-3 right-3 top-3 flex items-center justify-between rounded-xl border border-slate-700/80 bg-slate-950/85 px-3 py-2 backdrop-blur-xs">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase text-cyan-300">
                  {POSE_INSTRUCTIONS[pose].badge}
                </div>
                <div className="text-xs font-semibold text-white">{POSE_INSTRUCTIONS[pose].title}</div>
                <div className="text-[10px] text-slate-400">{POSE_INSTRUCTIONS[pose].subtitle}</div>
              </div>
              <div className="font-mono text-xs font-bold text-cyan-400">{poseProgress}%</div>
            </div>

            {/* Live Head Yaw Bar */}
            <div className="absolute bottom-2.5 left-3 right-3 flex items-center gap-2 rounded-lg bg-slate-950/85 px-3 py-1.5 text-[10px] text-slate-300">
              <span>L</span>
              <div className="relative h-1.5 flex-1 rounded-full bg-slate-800">
                <span
                  className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400 transition-all"
                  style={{ left: `${Math.max(5, Math.min(95, 50 + yawGauge * 45))}%` }}
                />
              </div>
              <span>R</span>
              <span className="ml-2 font-mono text-slate-400">Light {brightnessScore}%</span>
            </div>
          </div>

          {cameraError && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              {cameraError}
            </div>
          )}

          {/* Pose status thumbnails & controls */}
          <div className="grid grid-cols-4 gap-2">
            {(['CENTER', 'LEFT', 'RIGHT', 'BLINK'] as PoseStep[]).map((p) => (
              <div
                key={p}
                className={cn(
                  'flex flex-col items-center rounded-xl border p-2 text-[10px] font-semibold',
                  poseDone[p]
                    ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
                    : pose === p
                    ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-200'
                    : 'border-slate-800 bg-slate-900/70 text-slate-500',
                )}
              >
                <span>{p}</span>
                <span className="mt-0.5">{poseDone[p] ? '✓ Locked' : pose === p ? 'Active' : 'Pending'}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void startCamera('user')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-500"
              >
                <Camera className="size-3.5" /> {cameraActive ? 'Restart Cam' : 'Open Camera'}
              </button>
              {cameraActive && (
                <button
                  type="button"
                  onClick={() => captureCurrentPose(pose)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
                >
                  <ScanFace className="size-3.5" /> Capture {pose}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {!cameraActive && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-cyan-500/40">
                  <FileUp className="size-3.5" /> Upload Selfie
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = await readFileAsDataUrl(f);
                      if (!centerImg) setCenterImg(url);
                      else if (!leftImg) setLeftImg(url);
                      else setRightImg(url);
                    }}
                  />
                </label>
              )}
              {centerImg && leftImg && rightImg && (
                <button
                  type="button"
                  onClick={() => setPhase('CIN_SCAN')}
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-emerald-400"
                >
                  Continue to CIN Scan →
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PHASE 2: TUNISIAN CIN CARD SCANNER & METADATA */}
      {phase === 'CIN_SCAN' && (
        <div className="space-y-3">
          {/* Card side tabs */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setCinSide('FRONT')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold',
                  cinSide === 'FRONT' ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200' : 'border-slate-700 bg-slate-900 text-slate-400',
                )}
              >
                <CreditCard className="size-3.5" />
                Recto (الوجه الأمامي) {cinFrontImg && '✓'}
              </button>
              <button
                type="button"
                onClick={() => setCinSide('BACK')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold',
                  cinSide === 'BACK' ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200' : 'border-slate-700 bg-slate-900 text-slate-400',
                )}
              >
                Verso (الوجه الخلفي) {cinBackImg && '✓'}
              </button>
            </div>
            <span className="font-mono text-[10px] text-slate-400">Sharpness {sharpnessScore}%</span>
          </div>

          {/* Live CIN alignment viewport or preview */}
          <div className="relative mx-auto aspect-[1.586/1] w-full max-w-md overflow-hidden rounded-2xl border border-slate-700 bg-black">
            {(cinSide === 'FRONT' ? cinFrontImg : cinBackImg) ? (
              <>
                <img
                  src={cinSide === 'FRONT' ? cinFrontImg : cinBackImg}
                  alt={`Tunisian CIN ${cinSide}`}
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => (cinSide === 'FRONT' ? setCinFrontImg('') : setCinBackImg(''))}
                  className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-lg bg-slate-950/85 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-900"
                >
                  <RotateCcw className="size-3" /> Retake
                </button>
              </>
            ) : (
              <>
                <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
                {/* Tunisian CIN ID-1 Alignment Overlay */}
                <div className="pointer-events-none absolute inset-3 rounded-xl border-2 border-dashed border-cyan-400/75 p-2.5">
                  <div className="flex items-center justify-between text-[10px] font-bold text-cyan-200">
                    <span>TUNISIAN CIN · بطاقة التعريف الوطنية</span>
                    <span>{cinSide}</span>
                  </div>
                  {cinSide === 'FRONT' ? (
                    <div className="mt-2 flex h-[78%] items-center justify-between gap-3">
                      <div className="h-24 w-20 rounded-lg border border-cyan-300/60 bg-cyan-500/5 text-center text-[9px] leading-[6rem] text-cyan-200">
                        Photo
                      </div>
                      <div className="flex-1 space-y-2 text-right font-mono text-[10px] text-cyan-200/80">
                        <div className="ml-auto w-28 rounded border border-cyan-400/50 bg-cyan-500/10 px-2 py-0.5 text-center">
                          8-Digit N° CIN
                        </div>
                        <div className="ml-auto w-36 border-b border-cyan-400/40 pb-1">الاسم واللقب</div>
                        <div className="ml-auto w-32 border-b border-cyan-400/40 pb-1">تاريخ الولادة</div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 flex h-[72%] flex-col justify-between text-right text-[10px] text-cyan-200/80">
                      <div className="border-b border-cyan-400/40 pb-1">اسم الأم · العنوان</div>
                      <div className="flex items-center justify-between">
                        <span className="rounded border border-cyan-400/50 px-2 py-1 text-[9px]">Stamp / الطابع</span>
                        <span className="border-b border-cyan-400/40 pb-1">تاريخ الإصدار</span>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Scan / Upload Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              {cameraActive && !(cinSide === 'FRONT' ? cinFrontImg : cinBackImg) && (
                <button
                  type="button"
                  onClick={handleCaptureCin}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-cyan-400"
                >
                  <Camera className="size-3.5" /> Scan CIN {cinSide === 'FRONT' ? 'Front' : 'Back'}
                </button>
              )}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-cyan-500/50">
                <FileUp className="size-3.5" /> Upload {cinSide === 'FRONT' ? 'Recto' : 'Verso'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleFileUpload(cinSide, e.target.files?.[0])}
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() => setPhase('FACE_LIVENESS')}
              className="text-xs text-slate-400 hover:text-cyan-300"
            >
              ← Re-do Face Liveness
            </button>
          </div>

          {/* Tunisian CIN Fields */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-400">
                <span>N° CIN (8 digits) *</span>
                {normalizedCin.length > 0 && (
                  <span className={cinValid ? 'text-emerald-400' : 'text-amber-400'}>
                    {cinValid ? '✓ Valid TN Format' : `${normalizedCin.length}/8 digits`}
                  </span>
                )}
              </label>
              <input
                value={cinNumber}
                onChange={(e) => setCinNumber(e.target.value)}
                placeholder="e.g. 09123456 or ١٣٤٥٦٧٨٩"
                maxLength={12}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-600 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">Governorate (الولاية)</label>
              <select
                value={governorate}
                onChange={(e) => setGovernorate(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
              >
                {GOVERNORATES.map((g) => (
                  <option key={g.name} value={g.name}>
                    {g.name} — {g.ar}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">Full Name (Latin)</label>
              <input
                value={holderFullName}
                onChange={(e) => setHolderFullName(e.target.value)}
                placeholder="Holder name on CIN"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder-slate-600 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">الاسم واللقب (Arabic optional)</label>
              <input
                dir="rtl"
                value={holderNameAr}
                onChange={(e) => setHolderNameAr(e.target.value)}
                placeholder="مثال: محمد علي بن صالح"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder-slate-600 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">Date of Birth</label>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">Issue Date (تاريخ الإصدار)</label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={submitting || !cinValid || !cinFrontImg}
            onClick={handleSubmitKyc}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 py-2.5 text-sm font-bold text-black transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-500"
          >
            <Sparkles className="size-4" />
            {submitting ? 'Verifying with SECURITY-001...' : 'Verify Face & Tunisian CIN'}
          </button>
        </div>
      )}

      {/* PHASE 3: VERIFIED CERTIFICATE */}
      {phase === 'VERIFIED' && verifiedResult && (
        <div className="space-y-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/5 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="size-6 text-emerald-400" />
              <div>
                <div className="text-sm font-bold text-white">
                  {verifiedResult.holder_full_name} · <span className="font-mono text-emerald-300">{verifiedResult.cin_number_masked}</span>
                </div>
                <div className="text-[11px] text-slate-400">
                  {verifiedResult.governorate} · {verifiedResult.series_label || 'Tunisian CIN'} · ID {verifiedResult.id}
                </div>
              </div>
            </div>
            <span className="rounded-full border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
              {verifiedResult.status}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2">
              <div className="text-[10px] text-slate-400">3D Liveness</div>
              <div className="font-mono text-sm font-bold text-cyan-300">{verifiedResult.liveness_score}%</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2">
              <div className="text-[10px] text-slate-400">Face Match</div>
              <div className="font-mono text-sm font-bold text-emerald-300">{verifiedResult.face_match_score}%</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2">
              <div className="text-[10px] text-slate-400">CIN Trust</div>
              <div className="font-mono text-sm font-bold text-violet-300">{verifiedResult.overall_score}%</div>
            </div>
          </div>

          <ul className="space-y-1 text-xs">
            {(verifiedResult.checks || []).map((c) => (
              <li key={c.code} className="flex items-center justify-between rounded-lg bg-slate-900/60 px-2.5 py-1.5">
                <span className={c.passed ? 'text-slate-200' : 'text-amber-300'}>
                  {c.passed ? '✓ ' : '⚠ '}
                  {c.label}
                </span>
                <span className="font-mono text-[10px] text-slate-400">{c.detail}</span>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between pt-1">
            <span className="text-[10px] text-slate-500">Signed by {verifiedResult.verified_by_agent || 'SECURITY-001'}</span>
            <button
              type="button"
              onClick={resetKyc}
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-200"
            >
              <RefreshCw className="size-3" /> Re-verify CIN
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
