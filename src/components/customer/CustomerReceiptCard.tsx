import { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Copy,
  Check,
  Download,
  QrCode,
  Bike,
  Car,
  ShieldCheck,
  CheckCircle2,
  MapPin,
} from 'lucide-react';
import { downloadReceiptElementAsPdf } from '@/lib/pdf';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { VehicleType } from '@/types';

export interface ReceiptDisplayData {
  parkingCode: string;
  businessName: string;
  locationName: string;
  locationAddress?: string;
  vehicleType: VehicleType;
  entryTime: string;
  exitTime?: string | null;
  status: string;
  calculatedFee?: number | null;
  currency?: string;
  paymentStatus?: string;
  paymentMethod?: string | null;
}

export function CustomerReceiptCard({ data }: { data: ReceiptDisplayData }) {
  const { t } = useTranslation();
  const receiptRef = useRef<HTMLDivElement>(null);

  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const isCompleted = data.status === 'completed';

  const entryDateObj = new Date(data.entryTime);
  const entryDateFormatted = entryDateObj.toLocaleDateString();
  const entryTimeFormatted = entryDateObj.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const exitDateObj = data.exitTime ? new Date(data.exitTime) : null;
  const exitDateFormatted = exitDateObj ? exitDateObj.toLocaleDateString() : '—';
  const exitTimeFormatted = exitDateObj
    ? exitDateObj.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

  const durationMinutes = exitDateObj
    ? Math.max(
        Math.ceil((exitDateObj.getTime() - entryDateObj.getTime()) / 60000),
        1
      )
    : null;

  const formatDuration = (mins: number) => {
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    if (hrs <= 0) return `${mins} ${t('checkoutPage.sessionDetails.minutesUnit')}`;
    return `${hrs}h ${rem}m`;
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(data.parkingCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadPdf = async () => {
    if (!receiptRef.current || downloading) return;
    setDownloading(true);
    try {
      await downloadReceiptElementAsPdf(
        receiptRef.current,
        `parking-receipt-${data.parkingCode}${isCompleted ? '-completed' : ''}.pdf`
      );
    } finally {
      setDownloading(false);
    }
  };

  const currencyLabel = data.currency || 'USD';
  const feeDisplay =
    data.calculatedFee === null || data.calculatedFee === undefined || data.calculatedFee <= 0
      ? t('common.status.free')
      : `${data.calculatedFee.toFixed(2)} ${currencyLabel}`;

  return (
    <div className="space-y-md animate-fade-up">
      {/* Printable / Capturable Boarding-Pass Style Digital Ticket */}
      <div ref={receiptRef} className="rounded-xl overflow-hidden bg-surface border border-hairline shadow-elevated">
        {/* Top Polarity-Flipped Header Band */}
        <div
          className={`px-lg py-md flex items-center justify-between gap-3 ${
            isCompleted ? 'bg-notion-ink text-white' : 'bg-notion-hero text-white'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center text-white shrink-0">
              <QrCode className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-body-sm font-bold text-white truncate">
                {data.businessName}
              </p>
              <p className="text-[12px] text-white/80 truncate">
                {isCompleted
                  ? t('customer.receipt.completedTitle')
                  : t('customer.receipt.title')}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 text-eyebrow rounded-full px-3 py-1 border shrink-0 ${
              isCompleted
                ? 'bg-white/15 text-white border-white/20'
                : 'bg-[#1aae39]/25 text-white border-[#1aae39]/50'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isCompleted ? 'bg-white/70' : 'bg-[#4ade80] animate-pulse'
              }`}
            />
            {t(`common.status.${data.status}`)}
          </span>
        </div>

        {/* 6-Digit Parking Code Hero Stub */}
        <div className="px-md sm:px-lg py-lg sm:py-xl bg-canvas-soft/60 text-center space-y-2 relative">
          <p className="text-eyebrow uppercase text-ink-muted tracking-[0.12em]">
            {isCompleted
              ? t('customer.receipt.originalCodeLabel')
              : t('customer.receipt.parkingCodeLabel')}
          </p>
          <div className="text-[38px] sm:text-[52px] font-bold font-mono tracking-[0.18em] sm:tracking-[0.22em] text-primary leading-none select-all">
            {data.parkingCode}
          </div>
          <p className="text-caption text-ink-muted inline-flex items-center justify-center gap-1.5 pt-1">
            <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="truncate max-w-[260px]">{data.locationName}</span>
          </p>
        </div>

        {/* Ticket Perforation Tear Line with Scalloped Notches */}
        <div className="relative flex items-center">
          <div className="h-5 w-5 rounded-full bg-canvas-soft border-r border-hairline -ml-2.5 shrink-0" />
          <div className="flex-1 border-t-2 border-dashed border-hairline mx-1" />
          <div className="h-5 w-5 rounded-full bg-canvas-soft border-l border-hairline -mr-2.5 shrink-0" />
        </div>

        {/* Session Metadata Rows (Page 5 Active vs Page 6 Completed) */}
        <div className="px-lg py-md space-y-md bg-surface">
          <div className="divide-y divide-hairline text-body-sm">
            <div className="py-2.5 flex items-center justify-between gap-2">
              <span className="text-ink-muted">
                {t('customer.receipt.businessLabel')}
              </span>
              <span className="font-semibold text-ink text-right">
                {data.businessName}
              </span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-2">
              <span className="text-ink-muted">
                {t('customer.receipt.locationLabel')}
              </span>
              <span className="font-medium text-ink text-right">
                {data.locationName}
              </span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-2">
              <span className="text-ink-muted">
                {t('customer.receipt.vehicleLabel')}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-caption font-semibold ${
                  data.vehicleType === 'motorcycle' ? 'sticker-teal' : 'sticker-blue'
                }`}
              >
                {data.vehicleType === 'motorcycle' ? (
                  <Bike className="h-3.5 w-3.5" />
                ) : (
                  <Car className="h-3.5 w-3.5" />
                )}
                {t(`common.vehicles.${data.vehicleType}`)}
              </span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-2">
              <span className="text-ink-muted">
                {t('customer.receipt.entryDateLabel')}
              </span>
              <span className="font-medium text-ink">{entryDateFormatted}</span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-2">
              <span className="text-ink-muted">
                {t('customer.receipt.entryTimeLabel')}
              </span>
              <span className="font-semibold text-ink font-mono">{entryTimeFormatted}</span>
            </div>

            {/* Completed Receipt Additional Fields (Section 6.1 Page 6) */}
            {isCompleted && (
              <>
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-ink-muted">
                    {t('customer.receipt.exitDateLabel')}
                  </span>
                  <span className="font-medium text-ink">{exitDateFormatted}</span>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-ink-muted">
                    {t('customer.receipt.exitTimeLabel')}
                  </span>
                  <span className="font-semibold text-ink font-mono">{exitTimeFormatted}</span>
                </div>

                {durationMinutes !== null && (
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-ink-muted">
                      {t('customer.receipt.durationLabel')}
                    </span>
                    <span className="font-medium text-ink">
                      {formatDuration(durationMinutes)}
                    </span>
                  </div>
                )}

                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-ink-muted">
                    {t('customer.receipt.parkingFeeLabel')}
                  </span>
                  <span className="text-title font-bold text-ink">{feeDisplay}</span>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-ink-muted">
                    {t('customer.receipt.paymentStatusLabel')}
                  </span>
                  <Badge variant="active">
                    {t(
                      `common.status.${
                        data.paymentStatus === 'paid' ? 'paid' : 'waived'
                      }`
                    )}
                    {data.paymentMethod
                      ? ` • ${t(`common.paymentMethods.${data.paymentMethod}`)}`
                      : ''}
                  </Badge>
                </div>
              </>
            )}

            <div className="py-2.5 flex items-center justify-between gap-2">
              <span className="text-ink-muted">
                {t('customer.receipt.statusLabel')}
              </span>
              <Badge variant={isCompleted ? 'completed' : 'active'}>
                {t(`common.status.${data.status}`)}
              </Badge>
            </div>
          </div>

          {/* Footer Verification Notice */}
          {isCompleted ? (
            <div className="p-sm rounded-md bg-[#eaf8ed] border border-[#c3ebd0] flex items-start gap-2 text-caption text-[#117a27]">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{t('customer.receipt.completedThankYou')}</span>
            </div>
          ) : (
            <div className="p-sm rounded-md bg-canvas-soft border border-hairline flex items-start gap-2 text-caption text-ink-secondary">
              <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <span>{t('customer.receipt.checkoutInstruction')}</span>
            </div>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={handleCopyCode}
          className="w-full"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4" />
              {t('common.copied')}
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" />
              {t('customer.receipt.copyCodeBtn')}
            </>
          )}
        </Button>

        <Button
          type="button"
          variant="secondary"
          size="lg"
          onClick={handleDownloadPdf}
          disabled={downloading}
          className="w-full"
        >
          <Download className="h-4 w-4" />
          {downloading
            ? t('customer.receipt.downloadingPdf')
            : t('customer.receipt.downloadPdfBtn')}
        </Button>
      </div>
    </div>
  );
}
