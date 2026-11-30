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
} from 'lucide-react';
import { downloadReceiptElementAsPdf } from '@/lib/pdf';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
    <div className="space-y-md">
      {/* Printable / Capturable Receipt Surface */}
      <div ref={receiptRef}>
        <Card variant="elevated" className="space-y-lg bg-surface">
          {/* Receipt Header */}
          <div className="flex items-center justify-between border-b border-hairline pb-md">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-md bg-primary flex items-center justify-center text-white">
                <QrCode className="h-4 w-4" />
              </div>
              <div>
                <p className="text-body-sm font-semibold text-ink">
                  {data.businessName}
                </p>
                <p className="text-caption text-ink-muted">
                  {isCompleted
                    ? t('customer.receipt.completedTitle')
                    : t('customer.receipt.title')}
                </p>
              </div>
            </div>

            <Badge variant={isCompleted ? 'completed' : 'active'}>
              {t(`common.status.${data.status}`)}
            </Badge>
          </div>

          {/* 6-Digit Parking Code Hero Block */}
          <div className="p-lg rounded-lg bg-canvas-soft border border-hairline text-center space-y-2">
            <p className="text-eyebrow uppercase text-ink-muted tracking-wider">
              {isCompleted
                ? t('customer.receipt.originalCodeLabel')
                : t('customer.receipt.parkingCodeLabel')}
            </p>
            <div className="text-heading-1 sm:text-display-2 font-mono tracking-[0.22em] text-ink select-all">
              {data.parkingCode}
            </div>
          </div>

          {/* Session Metadata Rows (Page 5 Active vs Page 6 Completed) */}
          <div className="divide-y divide-hairline text-body-sm">
            <div className="py-2.5 flex items-center justify-between gap-2">
              <span className="text-ink-muted">
                {t('customer.receipt.businessLabel')}
              </span>
              <span className="font-medium text-ink text-right">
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
              <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                {data.vehicleType === 'motorcycle' ? (
                  <Bike className="h-4 w-4 text-accent-teal" />
                ) : (
                  <Car className="h-4 w-4 text-primary" />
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
              <span className="font-medium text-ink">{entryTimeFormatted}</span>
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
                  <span className="font-medium text-ink">{exitTimeFormatted}</span>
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
                  <span className="font-semibold text-ink">{feeDisplay}</span>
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
            <div className="p-sm rounded-xs bg-[#eaf8ed] border border-[#c3ebd0] flex items-start gap-2 text-caption text-[#117a27]">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{t('customer.receipt.completedThankYou')}</span>
            </div>
          ) : (
            <div className="p-sm rounded-xs bg-canvas-soft border border-hairline flex items-start gap-2 text-caption text-ink-secondary">
              <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <span>{t('customer.receipt.checkoutInstruction')}</span>
            </div>
          )}
        </Card>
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
