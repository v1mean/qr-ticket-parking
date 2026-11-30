import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { QrCode, RefreshCw, AlertTriangle } from 'lucide-react';
import {
  customerService,
  type CustomerRequestStatusResponse,
} from '@/services/customerService';
import { CustomerReceiptCard } from '@/components/customer/CustomerReceiptCard';
import { Card } from '@/components/ui/card';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';

export function StandaloneReceiptPage() {
  const { receiptToken = '' } = useParams<{ receiptToken: string }>();
  const { t } = useTranslation();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<CustomerRequestStatusResponse | null>(null);

  const loadReceipt = useCallback(async () => {
    try {
      const res = await customerService.getCustomerRequestStatus(receiptToken);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [receiptToken]);

  useEffect(() => {
    loadReceipt();
    const timer = setInterval(loadReceipt, 3000);
    const onStorage = () => loadReceipt();
    window.addEventListener('storage', onStorage);
    return () => {
      clearInterval(timer);
      window.removeEventListener('storage', onStorage);
    };
  }, [loadReceipt]);

  return (
    <div className="min-h-screen bg-canvas-soft text-ink flex flex-col">
      <header className="sticky top-0 z-30 bg-canvas border-b border-hairline px-md py-sm">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-md bg-primary flex items-center justify-center text-white">
              <QrCode className="h-4 w-4" />
            </div>
            <span className="text-body-md font-semibold text-ink">
              {data?.business_name || t('app.name')}
            </span>
          </div>
          <LanguageSwitcher />
        </div>
      </header>

      <main className="flex-1 w-full max-w-lg mx-auto p-md py-lg">
        {loading ? (
          <Card variant="elevated" className="text-center py-xxl space-y-sm">
            <RefreshCw className="h-6 w-6 text-primary animate-spin mx-auto" />
            <p className="text-body-sm text-ink-muted">{t('common.loading')}</p>
          </Card>
        ) : !data?.found || !data.session ? (
          <Card variant="elevated" className="text-center py-xl space-y-sm">
            <AlertTriangle className="h-6 w-6 text-[#b3261e] mx-auto" />
            <p className="text-body-md font-medium text-ink">Receipt not found</p>
          </Card>
        ) : (
          <CustomerReceiptCard
            data={{
              parkingCode: data.session.parking_code,
              businessName: data.business_name || '',
              locationName: data.location_name || '',
              locationAddress: data.location_address,
              vehicleType: data.vehicle_type || 'motorcycle',
              entryTime: data.session.entry_time,
              exitTime: data.session.exit_time,
              status: data.session.status,
              calculatedFee: data.session.calculated_fee,
              currency: data.session.pricing_snapshot?.currency,
              paymentStatus: data.session.payment_status,
              paymentMethod: data.session.payment_method,
            }}
          />
        )}
      </main>
    </div>
  );
}

