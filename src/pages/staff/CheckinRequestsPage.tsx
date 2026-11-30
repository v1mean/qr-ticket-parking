import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  BellRing,
  CheckCircle2,
  XCircle,
  Bike,
  Car,
  Navigation,
  Clock,
  ExternalLink,
  Plus,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { staffCheckinService } from '@/services/staffCheckinService';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { ParkingRequest, ParkingSession, VehicleType } from '@/types';

export function CheckinRequestsPage() {
  const { t } = useTranslation();
  const { business, isPreviewMode } = useAuth();

  const [requests, setRequests] = useState<
    (ParkingRequest & { location_name?: string })[]
  >([]);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [lastApprovedSession, setLastApprovedSession] =
    useState<ParkingSession | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPendingRequests = useCallback(async () => {
    if (!business) return;
    try {
      const list = await staffCheckinService.getPendingRequests(business.id);
      setRequests(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load queue');
    }
  }, [business]);

  useEffect(() => {
    loadPendingRequests();

    if (!isSupabaseConfigured) {
      const onStorage = () => loadPendingRequests();
      window.addEventListener('storage', onStorage);
      const timer = setInterval(loadPendingRequests, 2500);
      return () => {
        window.removeEventListener('storage', onStorage);
        clearInterval(timer);
      };
    }

    if (!business) return;
    // Supabase Realtime subscription with automatic refresh on reconnect
    const channel = supabase
      .channel(`pending-requests-${business.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'parking_requests',
          filter: `business_id=eq.${business.id}`,
        },
        () => {
          loadPendingRequests();
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          loadPendingRequests();
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [business, loadPendingRequests]);

  const handleApprove = async (requestId: string) => {
    if (processingId) return; // Prevent duplicate approval clicks
    setProcessingId(requestId);
    setError(null);
    try {
      const session = await staffCheckinService.approveParkingRequest(requestId);
      setLastApprovedSession(session);
      await loadPendingRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve request');
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (requestId: string) => {
    if (processingId) return;
    const reason = window.prompt(t('requestsQueue.rejectPrompt')) ?? undefined;
    setProcessingId(requestId);
    setError(null);
    try {
      await staffCheckinService.rejectParkingRequest(requestId, reason);
      await loadPendingRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reject request');
    } finally {
      setProcessingId(null);
    }
  };

  const handleSimulateRequest = async (vehicleType: VehicleType) => {
    if (!business) return;
    setError(null);
    try {
      await staffCheckinService.simulateIncomingRequest(business.id, vehicleType);
      await loadPendingRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed');
    }
  };

  return (
    <div className="space-y-xl">
      {/* Header + Realtime Indicator & Simulator */}
      <div className="flex flex-wrap items-start justify-between gap-md">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-heading-2 text-ink">{t('requestsQueue.title')}</h1>
            <Badge variant="active">
              <span className="h-2 w-2 rounded-full bg-accent-green animate-ping" />
              {t('requestsQueue.realtimeActiveBadge')}
            </Badge>
          </div>
          <p className="text-body-sm text-ink-muted">
            {t('requestsQueue.subtitle')}
          </p>
        </div>

        {/* Local Preview Mode Simulator Buttons */}
        {isPreviewMode && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="utility"
              size="sm"
              onClick={() => handleSimulateRequest('motorcycle')}
            >
              <Plus className="h-3.5 w-3.5 text-accent-teal" />
              {t('requestsQueue.simulateMotoBtn')}
            </Button>
            <Button
              type="button"
              variant="utility"
              size="sm"
              onClick={() => handleSimulateRequest('car')}
            >
              <Plus className="h-3.5 w-3.5 text-primary" />
              {t('requestsQueue.simulateCarBtn')}
            </Button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-sm rounded-xs bg-[#fdeceb] border border-[#f9c6c3] text-caption text-[#b3261e]">
          {error}
        </div>
      )}

      {/* Newly Approved Session Confirmation Banner */}
      {lastApprovedSession && (
        <Card
          variant="elevated"
          className="bg-[#eaf8ed] border-[#c3ebd0] flex flex-wrap items-center justify-between gap-md"
        >
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-[#117a27] shrink-0" />
            <div>
              <p className="text-body-sm font-semibold text-[#117a27]">
                {t('requestsQueue.issuedBannerTitle')} —{' '}
                {t(`common.vehicles.${lastApprovedSession.vehicle_type}`)}
              </p>
              <p className="text-caption text-[#117a27]">
                {t('requestsQueue.issuedBannerCode')}{' '}
                <span className="font-mono font-bold text-body-md tracking-wider">
                  {lastApprovedSession.parking_code}
                </span>
              </p>
            </div>
          </div>

          <Link
            to={`/receipt/${lastApprovedSession.receipt_token}`}
            target="_blank"
            rel="noreferrer"
          >
            <Button type="button" variant="utility" size="sm">
              <ExternalLink className="h-3.5 w-3.5" />
              {t('requestsQueue.openCustomerReceiptBtn')}
            </Button>
          </Link>
        </Card>
      )}

      {/* Pending Request Queue List */}
      {requests.length === 0 ? (
        <Card variant="soft" className="text-center max-w-xl mx-auto py-xxl space-y-sm shadow-soft">
          <div className="mx-auto h-12 w-12 rounded-xl sticker-blue flex items-center justify-center">
            <BellRing className="h-6 w-6" />
          </div>
          <h2 className="text-heading-3 text-ink">
            {t('requestsQueue.emptyTitle')}
          </h2>
          <p className="text-body-sm text-ink-secondary">
            {t('requestsQueue.emptyDesc')}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-lg">
          {requests.map((req) => {
            const isProcessing = processingId === req.id;
            return (
              <Card
                key={req.id}
                variant="interactive"
                className="space-y-md border-l-4 border-l-accent-orange"
              >
                {/* Top Row: Vehicle Badge & Request ID */}
                <div className="flex items-center justify-between border-b border-hairline pb-sm">
                  <div className="flex items-center gap-3">
                    <div
                      className={`h-11 w-11 rounded-lg flex items-center justify-center ${
                        req.vehicle_type === 'motorcycle'
                          ? 'sticker-teal'
                          : 'sticker-blue'
                      }`}
                    >
                      {req.vehicle_type === 'motorcycle' ? (
                        <Bike className="h-5 w-5" />
                      ) : (
                        <Car className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <p className="text-title text-ink">
                        {t(`common.vehicles.${req.vehicle_type}`)}
                      </p>
                      <p className="text-caption font-mono text-ink-faint">
                        {t('requestsQueue.requestId')}: #{req.id.slice(0, 8).toUpperCase()}
                      </p>
                    </div>
                  </div>
                  <Badge variant="pending">{t('common.status.pending')}</Badge>
                </div>

                {/* Request Metadata: Location, Time, GPS Result & Accuracy */}
                <div className="space-y-2 text-body-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-ink-muted">Location</span>
                    <span className="font-medium text-ink">
                      {req.location_name}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-ink-muted flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      Requested
                    </span>
                    <span className="text-ink">
                      {new Date(req.requested_at).toLocaleTimeString()}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <Badge variant="active">
                      <Navigation className="h-3 w-3" />
                      {t('requestsQueue.gpsVerifiedBadge', {
                        distance: req.calculated_distance_meters,
                      })}
                    </Badge>
                    <span className="text-caption text-ink-muted">
                      {t('requestsQueue.gpsAccuracyLabel', {
                        accuracy: req.location_accuracy_meters,
                      })}
                    </span>
                  </div>
                </div>

                {/* Approve / Reject Actions — Large One-Handed Mobile Touch Targets */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-xs">
                  <Button
                    type="button"
                    variant="primary"
                    disabled={isProcessing}
                    onClick={() => handleApprove(req.id)}
                    className="min-h-[48px] w-full"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {isProcessing
                      ? t('requestsQueue.approving')
                      : t('requestsQueue.approveBtn')}
                  </Button>

                  <Button
                    type="button"
                    variant="utility"
                    disabled={isProcessing}
                    onClick={() => handleReject(req.id)}
                    className="min-h-[48px] w-full"
                  >
                    <XCircle className="h-4 w-4 text-[#b3261e]" />
                    {t('requestsQueue.rejectBtn')}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

